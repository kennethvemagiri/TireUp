"""
Jobs search router — SSE streaming endpoint.

POST /api/jobs/search

Two execution paths:
  A. Apify path  — if APIFY_API_TOKEN is set: scrape LinkedIn then analyse with Claude.
  B. Web search  — fallback (or when no Apify token): stream Claude's web-search response.

Successful responses are cached on disk (TTL default 1 hour) per search key; see
services/job_search_cache.py and env JOB_SEARCH_CACHE_*.
"""
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from database import get_db
from routers.sponsor import check_sponsor
from services.apify_scraper import stream_linkedin_jobs
from services.job_search_cache import get_payload as cache_get, is_enabled as cache_enabled, make_key as cache_make_key, set_payload as cache_set
from services.claude_agent import (
    analyse_jobs_with_claude,
    build_job_search_prompt,
    run_streaming_agent,
)
from services.file_store import save_result, parse_job_cards

router = APIRouter(tags=["jobs"])

_SSE_HEADERS = {
    "Cache-Control":   "no-cache",
    "X-Accel-Buffering": "no",
}


def _sse(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload)}\n\n"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class JobSearchRequest(BaseModel):
    job_title: str = ""
    company: str = ""
    location: str = ""
    salary: str = "Any"
    experience: str = "Any"
    limit: int = 5
    # LinkedIn / Apify: optional full jobs search URL (e.g. geoId + f_TPR + keywords)
    linkedin_search_url: str = ""
    # If not using a full URL: paste geoId from LinkedIn (e.g. 100025096 for Toronto) and time filter
    linkedin_geo_id: str = ""
    linkedin_time_filter: str = ""  # "", "day", "week", "month"
    # Extra keywords merged into LinkedIn `keywords=` when URL is auto-built
    keyword_tags: list[str] = Field(default_factory=list)


def _filter_jobs_by_company(jobs: list[dict], company: str) -> list[dict]:
    """Keep listings whose company name contains the search phrase (case-insensitive)."""
    if not (company or "").strip():
        return jobs
    needle = company.strip().lower()
    return [j for j in jobs if needle in (j.get("company") or "").lower()]


@router.post("/jobs/search")
async def search_jobs(req: JobSearchRequest):
    """SSE endpoint that streams job search progress and results."""

    apify_token = os.getenv("APIFY_API_TOKEN", "").strip()
    use_apify   = bool(apify_token)

    profile_path = Path(__file__).parent.parent.parent / "my_profile.json"
    profile_mtime = profile_path.stat().st_mtime if profile_path.exists() else 0.0
    cache_key = cache_make_key(req, profile_mtime, use_apify) if cache_enabled() else None

    async def _stream_cached(payload: dict):
        """Replay a cached result as SSE (refreshes visa sponsor flags)."""
        yield _sse(
            "status",
            {"message": "Serving cached results (up to 1 hour old). Visa sponsor flags refreshed."},
        )
        src = payload.get("source")
        if src == "apify":
            jobs = [dict(j) for j in (payload.get("jobs") or [])]
            jobs = await _mark_sponsors(jobs)
            yield _sse("jobs", {"jobs": jobs, "source": "apify"})
            yield _sse("done", {"filename": payload.get("filename", "")})
        else:
            cards = [dict(c) for c in (payload.get("cards") or [])]
            cards = await _mark_sponsors(cards)
            yield _sse("done", {"filename": payload.get("filename", ""), "cards": cards})

    async def _apify_stream():
        yield _sse("status", {"message": "Scraping LinkedIn jobs…"})

        fetch_limit = min(req.limit * 4, 50) if req.company.strip() else req.limit

        # ── Stream jobs one-by-one as they arrive from Apify ─────────────────
        # Each job is emitted immediately via SSE so the user sees cards as they land.
        jobs: list[dict] = []
        async for job in stream_linkedin_jobs(
            req.job_title,
            req.location,
            fetch_limit,
            req.company,
            linkedin_search_url=(req.linkedin_search_url or None),
            linkedin_geo_id=req.linkedin_geo_id or "",
            linkedin_time_filter=req.linkedin_time_filter or "",
            keyword_tags=req.keyword_tags or [],
        ):
            if req.company.strip() and not _filter_jobs_by_company([job], req.company):
                continue
            marked = await _mark_sponsors([job])
            jobs.append(marked[0])
            yield _sse("job", {"job": marked[0], "source": "apify", "analysing": True})
            if len(jobs) >= req.limit:
                break

        if not jobs:
            yield _sse("status", {"message": "No LinkedIn results — falling back to web search."})
            async for chunk in _websearch_stream():
                yield chunk
            return

        # ── AI scoring — thread pool keeps event loop free ───────────────────
        yield _sse("status", {"message": f"Scoring {len(jobs)} listings with AI…"})

        try:
            enriched = await analyse_jobs_with_claude(jobs, _load_profile())
        except Exception as exc:
            yield _sse("error", {"message": f"AI analysis failed: {exc}"})
            safe_loc = re.sub(r"[^a-z0-9]", "_", req.location.lower())[:25]
            filename = save_result(json.dumps(jobs, indent=2, ensure_ascii=False), f"jobs_{safe_loc}")
            await _log_activity("job_search", filename, len(jobs))
            yield _sse("done", {"filename": filename})
            return

        safe_loc = re.sub(r"[^a-z0-9]", "_", req.location.lower())[:25]
        filename = save_result(json.dumps(enriched, indent=2, ensure_ascii=False), f"jobs_{safe_loc}")
        await _log_activity("job_search", filename, len(enriched))

        enriched = await _mark_sponsors(enriched)
        if cache_key:
            cache_set(
                cache_key,
                {"source": "apify", "jobs": enriched, "filename": filename},
            )
        yield _sse("jobs", {"jobs": enriched, "source": "apify"})
        yield _sse("done", {"filename": filename})

    async def _websearch_stream():
        profile  = _load_profile()
        prompt   = build_job_search_prompt(
            profile,
            req.location,
            req.job_title,
            req.limit,
            req.salary,
            req.experience,
            req.company,
        )
        tools    = [{"type": "web_search_20260209", "name": "web_search"}]
        messages = [{"role": "user", "content": prompt}]

        collected: list[str] = []

        async for etype, text in run_streaming_agent(messages, tools):
            if etype == "delta":
                collected.append(text)
                yield _sse("delta", {"text": text})

        full_text = "".join(collected)
        cards     = parse_job_cards(full_text)
        if req.company.strip():
            cards = [
                c
                for c in cards
                if req.company.strip().lower() in (c.get("company") or "").lower()
            ]
        cards     = await _mark_sponsors(cards)

        safe_loc  = re.sub(r"[^a-z0-9]", "_", req.location.lower())[:25]
        filename  = save_result(full_text, f"jobs_{safe_loc}")

        await _log_activity("job_search", filename, len(cards))

        if cache_key:
            cache_set(
                cache_key,
                {"source": "web", "cards": cards, "filename": filename},
            )

        yield _sse("done", {"filename": filename, "cards": cards})

    async def _generate():
        if cache_key:
            hit = cache_get(cache_key)
            if hit:
                async for chunk in _stream_cached(hit):
                    yield chunk
                return
        if use_apify:
            async for chunk in _apify_stream():
                yield chunk
        else:
            async for chunk in _websearch_stream():
                yield chunk

    return StreamingResponse(
        _generate(),
        media_type="text/event-stream",
        headers=_SSE_HEADERS,
    )


# ── internal helpers ──────────────────────────────────────────────────────────

def _load_profile() -> dict:
    from pathlib import Path
    import json as _json
    profile_path = Path(__file__).parent.parent.parent / "my_profile.json"
    if profile_path.exists():
        try:
            return _json.loads(profile_path.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


_UK_KEYWORDS = {
    "uk", "united kingdom", "england", "scotland", "wales", "northern ireland",
    "london", "manchester", "birmingham", "edinburgh", "glasgow", "leeds",
    "bristol", "liverpool", "sheffield", "cambridge", "oxford", "nottingham",
    "leicester", "coventry", "reading", "brighton", "newcastle", "cardiff",
}

def _is_uk_location(location: str) -> bool:
    """Return True if the job location looks UK-based."""
    loc = location.lower()
    return any(kw in loc for kw in _UK_KEYWORDS)


async def _mark_sponsors(jobs: list) -> list:
    """Add visa_sponsored and is_uk_job flags to each job dict."""
    results = []
    for job in jobs:
        company  = job.get("company",  "") if isinstance(job, dict) else getattr(job, "company",  "")
        location = job.get("location", "") if isinstance(job, dict) else getattr(job, "location", "")
        try:
            result     = await check_sponsor(company=company)
            is_sponsor = result.is_sponsor
        except Exception:
            is_sponsor = False
        if isinstance(job, dict):
            job = dict(job)
            job["visa_sponsored"] = is_sponsor
            job["is_uk_job"]      = _is_uk_location(location)
        results.append(job)
    return results


async def _log_activity(event_type: str, filename: str, jobs_count: int) -> None:
    try:
        async with get_db() as db:
            await db.execute(
                "INSERT INTO activity_log (event_type, filename, jobs_count, created_at) VALUES (?,?,?,?)",
                (event_type, filename, jobs_count, _now_iso()),
            )
            await db.commit()
    except Exception:
        pass
