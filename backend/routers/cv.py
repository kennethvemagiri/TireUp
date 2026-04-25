"""
CV optimisation router — SSE streaming endpoints.

POST /api/cv/optimize  — optimise CV for a single job (URL or pasted description)
POST /api/cv/batch     — batch-generate CV packages for a list of job cards
"""
import json
import re
import urllib.parse
from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from database import get_db
from services.claude_agent import MODEL, build_cv_prompt, run_streaming_agent
from services.file_store import save_result

router = APIRouter(tags=["cv"])


@router.get("/cv/info")
async def cv_info():
    return {"api": "OpenAI", "model": MODEL}

_SSE_HEADERS = {
    "Cache-Control":    "no-cache",
    "X-Accel-Buffering": "no",
}


def _sse(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload)}\n\n"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


async def _log_cv_activity(filename: str) -> None:
    try:
        async with get_db() as db:
            await db.execute(
                "INSERT INTO activity_log (event_type, filename, jobs_count, created_at) VALUES (?,?,?,?)",
                ("cv_generate", filename, 0, _now_iso()),
            )
            await db.commit()
    except Exception:
        pass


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


def _normalise_linkedin_url(url: str) -> str:
    """
    Convert any LinkedIn URL that contains a job ID into the canonical view URL.

    Handles:
      /jobs/search-results/?currentJobId=123   → /jobs/view/123/
      /jobs/collections/?currentJobId=123      → /jobs/view/123/
      /jobs/view/123/                           → unchanged
    """
    url = url.strip()
    if not url:
        return url
    try:
        parsed = urllib.parse.urlparse(url)
        params = urllib.parse.parse_qs(parsed.query)
        job_id = (params.get("currentJobId") or [""])[0].strip()
        if job_id and job_id.isdigit():
            return f"https://www.linkedin.com/jobs/view/{job_id}/"
    except Exception:
        pass
    return url



# ── /api/cv/optimize ─────────────────────────────────────────────────────────

class CVOptimizeRequest(BaseModel):
    mode:     str       # "url" or "text"
    job_url:  str = ""
    job_desc: str = ""


@router.post("/cv/optimize")
async def optimize_cv(req: CVOptimizeRequest):
    """
    SSE endpoint.
    Streams delta events while Claude writes, then emits a done event with filename.
    """

    async def _generate():
        profile = _load_profile()

        if req.mode == "url":
            clean_url   = _normalise_linkedin_url(req.job_url)
            is_linkedin = "linkedin.com" in clean_url.lower()

            if is_linkedin:
                yield _sse("error", {
                    "message": (
                        "LinkedIn blocks direct fetching — it requires a login. "
                        "Please copy the job description from LinkedIn and paste it "
                        "using the 'Paste description' tab instead."
                    )
                })
                return

            # Non-LinkedIn URLs — fetch normally
            if clean_url != req.job_url:
                yield _sse("status", {"message": f"Using URL: {clean_url}"})
            job_section = f"## JOB POSTING URL\nFetch and read the full posting at: {clean_url}"
            tools = [
                {"type": "web_fetch_20260209",  "name": "web_fetch"},
                {"type": "web_search_20260209", "name": "web_search"},
            ]
        else:
            if not req.job_desc.strip():
                yield _sse("error", {"message": "Please paste the job description before generating."})
                return
            job_section = f"## JOB DESCRIPTION\n{req.job_desc.strip()}"
            tools = [{"type": "web_search_20260209", "name": "web_search"}]

        prompt   = build_cv_prompt(profile, job_section)
        messages = [{"role": "user", "content": prompt}]

        collected: list[str] = []

        async for etype, text in run_streaming_agent(messages, tools):
            if etype == "delta":
                collected.append(text)
                yield _sse("delta", {"text": text})

        full_text = "".join(collected)
        filename  = save_result(full_text, "cv_optimisation")

        await _log_cv_activity(filename)

        yield _sse("done", {"filename": filename})

    return StreamingResponse(
        _generate(),
        media_type="text/event-stream",
        headers=_SSE_HEADERS,
    )


# ── /api/cv/batch ─────────────────────────────────────────────────────────────

class CVBatchRequest(BaseModel):
    jobs: list[dict]


@router.post("/cv/batch")
async def batch_cv(req: CVBatchRequest):
    """
    SSE endpoint.
    For each job: emits cv_start, streams delta events, emits cv_item_done.
    Finally emits done.
    """

    async def _generate():
        profile = _load_profile()
        results = []

        for idx, job in enumerate(req.jobs):
            j_title   = job.get("title",       "Role")
            j_company = job.get("company",     "Company")
            j_url     = job.get("url",         "")
            j_desc    = job.get("description", "")

            yield _sse("cv_start", {
                "index":   idx,
                "title":   j_title,
                "company": j_company,
                "total":   len(req.jobs),
            })

            if j_url and j_url.startswith("http"):
                job_section = f"## JOB POSTING URL\nFetch the full posting at: {j_url}"
                tools = [
                    {"type": "web_fetch_20260209",  "name": "web_fetch"},
                    {"type": "web_search_20260209", "name": "web_search"},
                ]
            elif j_desc:
                job_section = f"## JOB DESCRIPTION\n{j_desc}"
                tools = [{"type": "web_search_20260209", "name": "web_search"}]
            else:
                yield _sse("cv_item_done", {
                    "index":    idx,
                    "skipped":  True,
                    "reason":   "No URL or description available.",
                })
                continue

            prompt   = build_cv_prompt(profile, job_section)
            messages = [{"role": "user", "content": prompt}]

            collected: list[str] = []

            async for etype, text in run_streaming_agent(messages, tools):
                if etype == "delta":
                    collected.append(text)
                    yield _sse("delta", {"text": text, "index": idx})

            full_text = "".join(collected)
            safe_co   = re.sub(r"[^a-z0-9]", "_", j_company.lower())[:15]
            filename  = save_result(full_text, f"cv_{safe_co}")

            await _log_cv_activity(filename)

            results.append({"index": idx, "filename": filename})

            yield _sse("cv_item_done", {
                "index":    idx,
                "title":    j_title,
                "company":  j_company,
                "filename": filename,
                "skipped":  False,
            })

        yield _sse("done", {"results": results, "total": len(req.jobs)})

    return StreamingResponse(
        _generate(),
        media_type="text/event-stream",
        headers=_SSE_HEADERS,
    )
