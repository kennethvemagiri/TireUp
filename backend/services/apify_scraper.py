from __future__ import annotations

"""
Apify LinkedIn jobs scraper service.

stream_linkedin_jobs() is an async generator that yields normalised job dicts
one-by-one as they appear in the Apify dataset, so the router can forward each
job as an SSE event immediately.

Supports:
  • Auto-built URLs from keywords + location + optional LinkedIn geoId / time filter
  • A pasted full LinkedIn jobs search URL (must be linkedin.com/jobs/...)
"""
import asyncio
import logging
import os
import urllib.parse

log = logging.getLogger(__name__)

try:
    from apify_client import ApifyClientAsync
    _APIFY_AVAILABLE = True
except ImportError:
    _APIFY_AVAILABLE = False

# LinkedIn f_TPR values (time posted). See e.g. past week = r604800.
_LINKEDIN_F_TPR = {
    "day": "r86400",       # past 24 hours
    "week": "r604800",     # past week
    "month": "r2592000",   # past month (~30d)
}

_ALLOWED_LINKEDIN_PREFIXES = (
    "https://www.linkedin.com/jobs/",
    "https://linkedin.com/jobs/",
    "http://www.linkedin.com/jobs/",
)


def is_allowed_linkedin_jobs_url(url: str) -> bool:
    """Only allow LinkedIn job search URLs (avoid open redirects / SSRF)."""
    u = (url or "").strip()
    if len(u) > 4096:
        return False
    low = u.lower()
    return any(low.startswith(p) for p in _ALLOWED_LINKEDIN_PREFIXES)


def build_linkedin_jobs_search_url(
    job_title: str,
    location: str,
    company: str = "",
    *,
    keyword_tags: list[str] | None = None,
    geo_id: str = "",
    time_filter: str = "",
) -> str:
    """
    Build https://www.linkedin.com/jobs/search/?... with keywords, location,
    optional geoId (from LinkedIn URL), optional f_TPR (day|week|month), and extra tags.
    """
    parts: list[str] = []
    if job_title.strip():
        parts.append(job_title.strip())
    if company.strip():
        parts.append(company.strip())
    for t in keyword_tags or []:
        if isinstance(t, str) and t.strip():
            parts.append(t.strip())
    keywords = " ".join(parts) if parts else "jobs"

    params: dict[str, str] = {
        "keywords": keywords,
        "location": location.strip() or "United Kingdom",
    }
    gid = (geo_id or "").strip()
    if gid and gid.isdigit():
        params["geoId"] = gid
    tf = (time_filter or "").strip().lower()
    if tf in _LINKEDIN_F_TPR:
        params["f_TPR"] = _LINKEDIN_F_TPR[tf]

    return "https://www.linkedin.com/jobs/search/?" + urllib.parse.urlencode(params)


async def stream_linkedin_jobs(
    job_title: str,
    location: str,
    limit: int,
    company: str = "",
    *,
    linkedin_search_url: str | None = None,
    linkedin_geo_id: str = "",
    linkedin_time_filter: str = "",
    keyword_tags: list[str] | None = None,
):
    """
    Async generator — yields normalised job dicts as they arrive from Apify.
    Polls the live dataset every 1.5 s and yields only new items each round.
    Hard cap: 20 s. Aborts the actor in the finally block.
    """
    token = os.getenv("APIFY_API_TOKEN", "").strip()
    if not token or not _APIFY_AVAILABLE:
        return

    client = ApifyClientAsync(token)

    raw_url = (linkedin_search_url or "").strip()
    if raw_url:
        if not is_allowed_linkedin_jobs_url(raw_url):
            log.warning("Rejected LinkedIn URL for Apify (not an allowed jobs URL)")
            return
        search_url = raw_url
    else:
        search_url = build_linkedin_jobs_search_url(
            job_title,
            location,
            company,
            keyword_tags=keyword_tags or [],
            geo_id=linkedin_geo_id,
            time_filter=linkedin_time_filter,
        )

    run = await client.actor("curious_coder/linkedin-jobs-scraper").start(
        run_input={
            "urls":     [search_url],
            "maxItems": limit,
            "proxy":    {"useApifyProxy": True},
        }
    )
    run_id     = run["id"]
    dataset_id = run["defaultDatasetId"]

    seen_ids: set = set()
    timeout_secs = int(os.getenv("APIFY_TIMEOUT_SECS", "45"))  # default 45s, override via .env
    deadline = asyncio.get_event_loop().time() + timeout_secs

    try:
        while asyncio.get_event_loop().time() < deadline:
            items = [i async for i in client.dataset(dataset_id).iterate_items()]
            new_items = [i for i in items if i.get("id") not in seen_ids]
            for item in new_items:
                seen_ids.add(item.get("id"))
                yield normalise_job(item)
            if len(seen_ids) >= limit:
                break
            await asyncio.sleep(1.5)
    except Exception as exc:
        log.error("Apify stream error: %s", exc)
    finally:
        try:
            await client.run(run_id).abort()
        except Exception:
            pass


def normalise_job(raw: dict) -> dict:
    """Map Apify actor output fields to our standard internal keys."""
    return {
        "title":       raw.get("title")           or raw.get("jobTitle")        or "Untitled",
        "company":     raw.get("companyName")     or raw.get("company")         or "Unknown",
        "location":    raw.get("location")        or "",
        "salary":      raw.get("salary")          or raw.get("salaryRange")     or "",
        "url":         raw.get("link")            or raw.get("jobUrl")          or raw.get("url") or "",
        "description": (raw.get("description")   or raw.get("descriptionHtml") or "")[:2000],
        "posted":      raw.get("postedAt")        or raw.get("postedDate")      or "",
        "type":        raw.get("employmentType")  or raw.get("contractType")    or "",
        "level":       raw.get("experienceLevel") or raw.get("seniorityLevel")  or "",
    }
