"""
Disk-backed TTL cache for job search results.

Identical searches (same filters, profile file, and Apify vs web mode) reuse the last
successful response until the entry expires (default 1 hour), reducing API cost and
latency. Sponsor flags are refreshed on read from the live sponsors table.

Env:
  JOB_SEARCH_CACHE_ENABLED      default true
  JOB_SEARCH_CACHE_TTL_SECONDS  default 3600 (min 60)
"""
from __future__ import annotations

import hashlib
import json
import os
import time
from pathlib import Path
from typing import Any

CACHE_DIR = Path(__file__).parent.parent.parent / "cache" / "job_search"


def _ttl_seconds() -> int:
    return max(60, int(os.getenv("JOB_SEARCH_CACHE_TTL_SECONDS", "3600")))


def is_enabled() -> bool:
    return os.getenv("JOB_SEARCH_CACHE_ENABLED", "true").lower() in ("1", "true", "yes")


def make_key(req: Any, profile_mtime: float, use_apify: bool) -> str:
    """Stable hash for a search request + profile revision + scrape mode."""
    kw_tags = getattr(req, "keyword_tags", None) or []
    if isinstance(kw_tags, (list, tuple)):
        tags_key = tuple(sorted(x.strip().lower() for x in kw_tags if isinstance(x, str) and x.strip()))
    else:
        tags_key = ()
    normalized = {
        "job_title": (getattr(req, "job_title", None) or "").strip().lower(),
        "company": (getattr(req, "company", None) or "").strip().lower(),
        "location": (getattr(req, "location", None) or "").strip().lower(),
        "salary": (getattr(req, "salary", None) or "Any").strip(),
        "experience": (getattr(req, "experience", None) or "Any").strip(),
        "limit": int(getattr(req, "limit", 10) or 10),
        "mode": "apify" if use_apify else "web",
        "profile_mtime": round(float(profile_mtime), 6),
        "linkedin_search_url": (getattr(req, "linkedin_search_url", None) or "").strip(),
        "linkedin_geo_id": (getattr(req, "linkedin_geo_id", None) or "").strip(),
        "linkedin_time_filter": (getattr(req, "linkedin_time_filter", None) or "").strip().lower(),
        "keyword_tags": tags_key,
    }
    raw = json.dumps(normalized, sort_keys=True)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def get_payload(key: str) -> dict[str, Any] | None:
    """Return cached payload dict or None if missing/expired/disabled."""
    if not is_enabled():
        return None
    path = CACHE_DIR / f"{key}.json"
    if not path.is_file():
        return None
    try:
        envelope = json.loads(path.read_text(encoding="utf-8"))
        exp = float(envelope.get("expires_at", 0))
        if time.time() > exp:
            path.unlink(missing_ok=True)
            return None
        payload = envelope.get("payload")
        if not isinstance(payload, dict):
            return None
        return payload
    except Exception:
        return None


def set_payload(key: str, payload: dict[str, Any]) -> None:
    """Write cache entry; no-op if disabled."""
    if not is_enabled():
        return
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = CACHE_DIR / f"{key}.json"
    tmp = path.with_suffix(".json.tmp")
    envelope = {
        "expires_at": time.time() + _ttl_seconds(),
        "payload": payload,
    }
    tmp.write_text(json.dumps(envelope, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)
