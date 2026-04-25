"""
job_scorer.py — Standalone Job Scorer
--------------------------------------
Scrapes LinkedIn jobs via Apify, then scores each listing against
your CV (my_profile.json) using GPT-4o with detailed reasons.

Usage:
    python job_scorer.py --title "Data Analyst" --location "London" --limit 10
    python job_scorer.py --title "Software Engineer" --location "UK" --limit 5 --save

Options:
    --title     Job title to search for            (default: Software Engineer)
    --location  Location                           (default: United Kingdom)
    --limit     Max jobs to fetch and score        (default: 10)
    --save      Save results as JSON to results/   (flag)
    --profile   Path to profile JSON               (default: my_profile.json)
    --min-score Only show jobs at or above this score (default: 0)
"""

import argparse
import asyncio
import json
import os
import re
import sys
import urllib.parse
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

# ── Validate env ──────────────────────────────────────────────────────────────

OPENAI_API_KEY  = os.getenv("OPENAI_API_KEY", "").strip()
APIFY_API_TOKEN = os.getenv("APIFY_API_TOKEN", "").strip()

if not OPENAI_API_KEY:
    sys.exit("ERROR: OPENAI_API_KEY not set in .env")
if not APIFY_API_TOKEN:
    sys.exit("ERROR: APIFY_API_TOKEN not set in .env")

# ── Imports (after env check) ─────────────────────────────────────────────────

from apify_client import ApifyClientAsync
from openai import AsyncOpenAI

OPENAI_MODEL = "gpt-4o"  # full model — richer reasoning for CV matching


# ── Apify scraping ────────────────────────────────────────────────────────────

def _build_linkedin_url(title: str, location: str) -> str:
    params = {
        "keywords": title.strip() or "jobs",
        "location": location.strip() or "United Kingdom",
    }
    return "https://www.linkedin.com/jobs/search/?" + urllib.parse.urlencode(params)


def _normalise(raw: dict) -> dict:
    return {
        "title":       raw.get("title")        or raw.get("jobTitle")        or "Untitled",
        "company":     raw.get("companyName")   or raw.get("company")         or "Unknown",
        "location":    raw.get("location")      or "",
        "salary":      raw.get("salary")        or raw.get("salaryRange")     or "",
        "url":         raw.get("link")          or raw.get("jobUrl")          or raw.get("url") or "",
        "description": (raw.get("description") or raw.get("descriptionHtml") or "")[:3000],
        "posted":      raw.get("postedAt")      or raw.get("postedDate")      or "",
        "type":        raw.get("employmentType") or "",
        "level":       raw.get("experienceLevel") or "",
    }


async def scrape_jobs(title: str, location: str, limit: int) -> list[dict]:
    """Scrape LinkedIn jobs from Apify and return normalised list."""
    client = ApifyClientAsync(APIFY_API_TOKEN)
    search_url = _build_linkedin_url(title, location)

    print(f"\n[Apify] Starting scrape → {search_url}")
    run = await client.actor("curious_coder/linkedin-jobs-scraper").start(
        run_input={
            "urls":     [search_url],
            "maxItems": limit,
            "proxy":    {"useApifyProxy": True},
        }
    )
    run_id     = run["id"]
    dataset_id = run["defaultDatasetId"]

    seen: set = set()
    jobs: list[dict] = []
    deadline = asyncio.get_event_loop().time() + 35  # 35 s hard cap

    try:
        while asyncio.get_event_loop().time() < deadline:
            items = [i async for i in client.dataset(dataset_id).iterate_items()]
            for item in items:
                uid = item.get("id") or item.get("url") or str(item)
                if uid not in seen:
                    seen.add(uid)
                    jobs.append(_normalise(item))
                    print(f"  [{len(jobs):02d}] {jobs[-1]['title']} @ {jobs[-1]['company']}")
            if len(jobs) >= limit:
                break
            await asyncio.sleep(2)
    finally:
        try:
            await client.run(run_id).abort()
        except Exception:
            pass

    print(f"[Apify] Collected {len(jobs)} jobs.\n")
    return jobs[:limit]


# ── CV / profile loading ──────────────────────────────────────────────────────

def load_profile(path: str) -> dict:
    p = Path(path)
    if not p.exists():
        sys.exit(f"ERROR: Profile not found at {path}")
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        sys.exit(f"ERROR: Could not parse profile JSON — {e}")


# ── GPT-4o scoring ────────────────────────────────────────────────────────────

_SCORE_SYSTEM = """\
You are a senior career coach and recruiter. Your job is to evaluate how well a job listing
matches a candidate's CV/profile. Be honest, specific, and actionable.
"""

_SCORE_PROMPT = """\
## CANDIDATE CV / PROFILE
{profile}

## JOB LISTING
Title:    {title}
Company:  {company}
Location: {location}
Level:    {level}
Type:     {type}
Salary:   {salary}
Posted:   {posted}

## JOB DESCRIPTION
{description}

## YOUR TASK
Analyse how well this job matches the candidate's CV. Return ONLY a valid JSON object with
these exact keys (no markdown fences, no extra text):

{{
  "score": <float 0–10, one decimal>,
  "verdict": "<one-line overall verdict>",
  "cv_strengths": [
    "<specific CV skill or experience that directly matches this job>",
    "<another match>",
    "<another match>"
  ],
  "cv_gaps": [
    "<skill or requirement in the JD that the CV is missing or weak on>",
    "<another gap, or write 'None' if no significant gaps>"
  ],
  "fit_summary": "<2–3 sentences explaining the score — be specific about what matches and what doesn't>",
  "recommendation": "<one concrete action the candidate should take before applying>",
  "ats_keywords": ["<keyword1>", "<keyword2>", "<keyword3>", "<keyword4>", "<keyword5>"]
}}
"""


async def score_job(client: AsyncOpenAI, job: dict, profile_text: str, idx: int, total: int) -> dict:
    """Score a single job against the profile using GPT-4o."""
    prompt = _SCORE_PROMPT.format(
        profile=profile_text,
        title=job["title"],
        company=job["company"],
        location=job["location"],
        level=job["level"],
        type=job["type"],
        salary=job["salary"] or "Not specified",
        posted=job["posted"] or "Unknown",
        description=job["description"] or "No description available.",
    )

    try:
        resp = await client.chat.completions.create(
            model=OPENAI_MODEL,
            max_tokens=600,
            temperature=0.2,
            messages=[
                {"role": "system", "content": _SCORE_SYSTEM},
                {"role": "user",   "content": prompt},
            ],
        )
        raw = resp.choices[0].message.content.strip()
        # Strip markdown fences if model wraps in them
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        data = json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", raw if "raw" in dir() else "", re.DOTALL)
        data = json.loads(m.group()) if m else {}
    except Exception as exc:
        print(f"  [!] GPT-4o error for job {idx}: {exc}")
        data = {}

    scored = dict(job)
    scored["score"]          = float(data.get("score", 0))
    scored["verdict"]        = data.get("verdict", "")
    scored["cv_strengths"]   = data.get("cv_strengths", [])
    scored["cv_gaps"]        = data.get("cv_gaps", [])
    scored["fit_summary"]    = data.get("fit_summary", "")
    scored["recommendation"] = data.get("recommendation", "")
    scored["ats_keywords"]   = data.get("ats_keywords", [])
    print(f"  [{idx:02d}/{total}] Score {scored['score']:4.1f}/10 — {job['title']} @ {job['company']}")
    return scored


async def score_all(jobs: list[dict], profile: dict) -> list[dict]:
    """Score all jobs concurrently with GPT-4o."""
    client = AsyncOpenAI(api_key=OPENAI_API_KEY)
    profile_text = json.dumps(profile, indent=2, ensure_ascii=False)

    print(f"[GPT-4o] Scoring {len(jobs)} jobs against your CV …\n")
    tasks = [
        score_job(client, job, profile_text, i + 1, len(jobs))
        for i, job in enumerate(jobs)
    ]
    results = await asyncio.gather(*tasks)
    return sorted(results, key=lambda x: x["score"], reverse=True)


# ── Output formatting ─────────────────────────────────────────────────────────

_SCORE_COLOURS = {
    (8, 11): "\033[92m",   # green  — great fit
    (6, 8):  "\033[93m",   # yellow — decent fit
    (0, 6):  "\033[91m",   # red    — poor fit
}
_RESET = "\033[0m"
_BOLD  = "\033[1m"


def _colour(score: float) -> str:
    for (lo, hi), code in _SCORE_COLOURS.items():
        if lo <= score < hi:
            return code
    return ""


def print_results(jobs: list[dict], min_score: float = 0) -> None:
    filtered = [j for j in jobs if j["score"] >= min_score]
    print(f"\n{'='*70}")
    print(f"{_BOLD}JOB SCORES — {len(filtered)} result(s)  "
          f"(filtered ≥ {min_score}/10){_RESET}")
    print(f"{'='*70}\n")

    for i, job in enumerate(filtered, 1):
        c = _colour(job["score"])
        print(f"{_BOLD}#{i:02d}  {c}{job['score']:.1f}/10{_RESET}  "
              f"{_BOLD}{job['title']}{_RESET} @ {job['company']}")
        print(f"      {job['location']}  {('· ' + job['salary']) if job['salary'] else ''}")
        if job.get("verdict"):
            print(f"      {job['verdict']}")
        print()

        if job.get("fit_summary"):
            print(f"  {_BOLD}Fit:{_RESET} {job['fit_summary']}")

        if job.get("cv_strengths"):
            print(f"\n  {_BOLD}CV Strengths:{_RESET}")
            for s in job["cv_strengths"]:
                print(f"    ✓ {s}")

        if job.get("cv_gaps"):
            print(f"\n  {_BOLD}CV Gaps:{_RESET}")
            for g in job["cv_gaps"]:
                print(f"    ✗ {g}")

        if job.get("recommendation"):
            print(f"\n  {_BOLD}Tip:{_RESET} {job['recommendation']}")

        if job.get("ats_keywords"):
            print(f"\n  {_BOLD}ATS Keywords:{_RESET} {', '.join(job['ats_keywords'])}")

        if job.get("url"):
            print(f"\n  {_BOLD}Apply:{_RESET} {job['url']}")

        print(f"\n  {'─'*66}\n")


def save_results(jobs: list[dict], title: str, location: str) -> str:
    out_dir = Path(__file__).parent / "results"
    out_dir.mkdir(exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe = re.sub(r"[^a-z0-9]", "_", title.lower())[:20]
    fname = f"scored_{safe}_{ts}.json"
    fpath = out_dir / fname
    fpath.write_text(
        json.dumps(
            {"search": {"title": title, "location": location, "scored_at": ts},
             "jobs": jobs},
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    return str(fpath)


# ── CLI entry point ───────────────────────────────────────────────────────────

async def main() -> None:
    parser = argparse.ArgumentParser(description="Scrape + score jobs against your CV")
    parser.add_argument("--title",     default="Software Engineer", help="Job title to search")
    parser.add_argument("--location",  default="United Kingdom",    help="Location")
    parser.add_argument("--limit",     type=int, default=10,        help="Max jobs (default 10)")
    parser.add_argument("--save",      action="store_true",         help="Save results JSON")
    parser.add_argument("--profile",   default="my_profile.json",   help="Path to CV/profile JSON")
    parser.add_argument("--min-score", type=float, default=0,       help="Minimum score to display")
    args = parser.parse_args()

    profile = load_profile(args.profile)
    print(f"[Profile] Loaded: {profile.get('name', 'Unknown')} — {profile.get('email', '')}")

    jobs = await scrape_jobs(args.title, args.location, args.limit)
    if not jobs:
        sys.exit("No jobs scraped. Check your Apify token or try a different search.")

    scored = await score_all(jobs, profile)
    print_results(scored, min_score=args.min_score)

    if args.save:
        path = save_results(scored, args.title, args.location)
        print(f"[Saved] {path}")


if __name__ == "__main__":
    asyncio.run(main())
