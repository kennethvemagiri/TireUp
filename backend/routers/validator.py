"""
Job Validator router.

POST /api/jobs/validate

Paste a job description → get back:
  • Company name extracted from the JD
  • Visa sponsor status (UK Home Office register)
  • Salary check against Skilled Worker threshold (£26,200)
  • AI match score (0–10) against your profile
  • Fit summary, skill gaps, and actionable tips
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from database import get_db
from routers.sponsor import check_sponsor

router = APIRouter(tags=["validator"])

_SSE_HEADERS = {
    "Cache-Control":    "no-cache",
    "X-Accel-Buffering": "no",
}

# Skilled Worker visa minimum salary (2024 UK Home Office rate)
_SW_SALARY_THRESHOLD = 26200


def _sse(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload)}\n\n"


def _load_profile() -> dict:
    profile_path = Path(__file__).parent.parent.parent / "my_profile.json"
    if profile_path.exists():
        try:
            return json.loads(profile_path.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def _extract_salary_number(text: str) -> int | None:
    """Pull the first plausible annual salary figure from the JD text."""
    # Match patterns like £45,000 / £45k / $80,000 / 45000 per annum
    patterns = [
        r"£\s*([\d,]+)\s*(?:k\b)?",
        r"\$([\d,]+)\s*(?:k\b)?",
        r"([\d,]+)\s*per\s+(?:annum|year)",
        r"salary[^\d]{0,30}([\d,]+)",
    ]
    for pat in patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            raw = m.group(1).replace(",", "")
            try:
                val = int(raw)
                if "k" in m.group(0).lower() or val < 500:
                    val *= 1000
                if 10_000 < val < 500_000:
                    return val
            except ValueError:
                continue
    return None


def _build_validator_prompt(profile: dict, job_desc: str) -> str:
    profile_json = json.dumps(profile, indent=2, ensure_ascii=False)
    return f"""You are a senior UK tech recruiter and career coach helping an international student on a Post-Study Work visa (expires Dec 2026) evaluate a job opportunity.

## CANDIDATE PROFILE
{profile_json}

## JOB DESCRIPTION
{job_desc}

Analyse this job against the candidate's profile and return ONLY a valid JSON object (no markdown, no extra text) in exactly this structure:

{{
  "company": "<extract company name from JD, or 'Unknown'>",
  "job_title": "<extract job title from JD>",
  "salary_text": "<extract salary as written in JD, or null>",
  "score": <match score 0.0–10.0, one decimal place>,
  "fit": "<2–3 sentences: why this role suits the candidate's background>",
  "gaps": "<2–3 sentences: specific skills or experience missing from the candidate's profile>",
  "tips": [
    "<actionable tip 1 to strengthen the application>",
    "<actionable tip 2>",
    "<actionable tip 3>"
  ],
  "red_flags": [
    "<any red flags in the JD, e.g. vague scope, no sponsorship mentioned, unrealistic requirements — or empty array if none>"
  ],
  "visa_note": "<one sentence about whether this role appears suitable for a Skilled Worker visa application>"
}}"""


class ValidateRequest(BaseModel):
    job_desc: str


@router.post("/jobs/validate")
async def validate_job(req: ValidateRequest):
    """SSE endpoint — validates a pasted job description against the user's profile."""

    async def _generate():
        if not req.job_desc.strip():
            yield _sse("error", {"message": "Please paste a job description first."})
            return

        yield _sse("status", {"message": "Extracting job details…"})

        profile = _load_profile()

        # ── Run AI analysis ────────────────────────────────────────────────────
        from services.claude_agent import get_client
        import asyncio

        loop = asyncio.get_running_loop()

        def _call_openai():
            client = get_client()
            resp = client.chat.completions.create(
                model="gpt-4o",
                max_tokens=1500,
                response_format={"type": "json_object"},
                messages=[{
                    "role": "user",
                    "content": _build_validator_prompt(profile, req.job_desc.strip()),
                }],
            )
            return resp.choices[0].message.content or "{}"

        yield _sse("status", {"message": "Scoring against your profile…"})

        try:
            raw_json = await loop.run_in_executor(None, _call_openai)
            analysis = json.loads(raw_json)
        except Exception as exc:
            yield _sse("error", {"message": f"AI analysis failed: {exc}"})
            return

        # ── Sponsor check ──────────────────────────────────────────────────────
        company = (analysis.get("company") or "").strip()
        is_sponsor = False
        sponsor_match = None

        if company and company.lower() != "unknown":
            yield _sse("status", {"message": f"Checking visa sponsor status for {company}…"})
            try:
                result = await check_sponsor(company=company)
                is_sponsor   = result.is_sponsor
                sponsor_match = result.match
            except Exception:
                pass

        # ── Salary check ───────────────────────────────────────────────────────
        salary_text = analysis.get("salary_text")
        salary_num  = _extract_salary_number(req.job_desc)
        salary_ok   = salary_num >= _SW_SALARY_THRESHOLD if salary_num else None

        # ── Emit final result ──────────────────────────────────────────────────
        yield _sse("result", {
            "company":       company or "Unknown",
            "job_title":     analysis.get("job_title", ""),
            "score":         analysis.get("score", 0),
            "fit":           analysis.get("fit", ""),
            "gaps":          analysis.get("gaps", ""),
            "tips":          analysis.get("tips", []),
            "red_flags":     analysis.get("red_flags", []),
            "visa_note":     analysis.get("visa_note", ""),
            "salary_text":   salary_text,
            "salary_num":    salary_num,
            "salary_ok":     salary_ok,
            "salary_threshold": _SW_SALARY_THRESHOLD,
            "is_sponsor":    is_sponsor,
            "sponsor_match": sponsor_match,
        })

        yield _sse("done", {})

    return StreamingResponse(_generate(), media_type="text/event-stream", headers=_SSE_HEADERS)
