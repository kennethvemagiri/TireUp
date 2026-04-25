"""
Autocomplete suggestions router.

GET /api/suggest/titles?q=
GET /api/suggest/companies?q=
GET /api/suggest/locations?q=

All three combine **universal** pools (services/universal_suggestions.py) with profile,
SQLite history, and (for companies) UK sponsor registry when imported.
"""
import json
from pathlib import Path

from fastapi import APIRouter, Query

from database import get_db
from services.universal_suggestions import (
    UNIVERSAL_COMPANIES,
    UNIVERSAL_JOB_TITLES,
    UNIVERSAL_LOCATIONS,
)

router = APIRouter(tags=["suggest"])

_PROFILE_PATH = Path(__file__).parent.parent.parent / "my_profile.json"


def _profile_job_titles() -> list[str]:
    """Role strings from my_profile.json: preferences.desired_roles + experience titles."""
    if not _PROFILE_PATH.exists():
        return []
    try:
        data = json.loads(_PROFILE_PATH.read_text(encoding="utf-8"))
    except Exception:
        return []
    out: list[str] = []
    prefs = data.get("preferences") or {}
    for r in prefs.get("desired_roles") or []:
        if isinstance(r, str) and r.strip():
            out.append(r.strip())
    for exp in data.get("experience") or []:
        if isinstance(exp, dict):
            t = exp.get("title")
            if isinstance(t, str) and t.strip():
                out.append(t.strip())
    return out


def _dedupe_preserve_order(items: list[str], cap: int = 12) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for raw in items:
        s = (raw or "").strip()
        if not s:
            continue
        key = s.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(s)
        if len(out) >= cap:
            break
    return out


def _filter_universal(haystack: list[str], needle: str) -> list[str]:
    n = needle.strip().lower()
    if not n:
        return list(haystack)
    return [x for x in haystack if n in x.lower()]


async def _popular_job_titles_from_history() -> list[str]:
    async with get_db() as db:
        cursor = await db.execute(
            """
            SELECT job_title FROM search_history
            WHERE TRIM(COALESCE(job_title, '')) != ''
            GROUP BY job_title
            ORDER BY COUNT(*) DESC, MAX(created_at) DESC
            LIMIT 8
            """
        )
        return [r[0] for r in await cursor.fetchall() if r[0]]


async def _company_sources_for_query(needle: str) -> list[str]:
    """Sponsors + applications + search_history, optionally filtered."""
    like = f"%{needle}%" if needle else "%"
    out: list[str] = []
    async with get_db() as db:
        if needle:
            cur = await db.execute(
                "SELECT DISTINCT name FROM sponsors WHERE name_norm LIKE ? LIMIT 12",
                (like,),
            )
            out.extend(r[0] for r in await cur.fetchall())
            cur = await db.execute(
                "SELECT DISTINCT company FROM applications WHERE LOWER(company) LIKE ? ORDER BY datetime(updated_at) DESC LIMIT 10",
                (like,),
            )
            out.extend(r[0] for r in await cur.fetchall())
            cur = await db.execute(
                """
                SELECT DISTINCT company FROM search_history
                WHERE TRIM(COALESCE(company, '')) != '' AND LOWER(company) LIKE ?
                GROUP BY company ORDER BY MAX(created_at) DESC LIMIT 10
                """,
                (like,),
            )
            out.extend(r[0] for r in await cur.fetchall())
        else:
            cur = await db.execute(
                """
                SELECT DISTINCT company FROM applications
                WHERE TRIM(COALESCE(company, '')) != ''
                ORDER BY datetime(updated_at) DESC LIMIT 10
                """
            )
            out.extend(r[0] for r in await cur.fetchall())
            cur = await db.execute(
                """
                SELECT company FROM search_history
                WHERE TRIM(COALESCE(company, '')) != ''
                GROUP BY company ORDER BY MAX(created_at) DESC LIMIT 10
                """
            )
            out.extend(r[0] for r in await cur.fetchall())
            cur = await db.execute("SELECT name FROM sponsors ORDER BY name LIMIT 15")
            out.extend(r[0] for r in await cur.fetchall())
    return out


async def _popular_locations_from_history() -> list[str]:
    async with get_db() as db:
        cursor = await db.execute(
            """
            SELECT location FROM search_history
            WHERE TRIM(COALESCE(location, '')) != ''
            GROUP BY location
            ORDER BY COUNT(*) DESC, MAX(created_at) DESC
            LIMIT 8
            """
        )
        return [r[0] for r in await cursor.fetchall() if r[0]]


async def _location_history_like(needle: str) -> list[str]:
    async with get_db() as db:
        cursor = await db.execute(
            """
            SELECT DISTINCT location FROM search_history
            WHERE TRIM(COALESCE(location, '')) != '' AND LOWER(location) LIKE ?
            LIMIT 10
            """,
            (f"%{needle.strip().lower()}%",),
        )
        return [r[0] for r in await cursor.fetchall() if r[0]]


@router.get("/suggest/titles")
async def suggest_titles(q: str = Query("", min_length=0)):
    needle = q.strip().lower()

    if needle:
        seeds = _filter_universal(UNIVERSAL_JOB_TITLES, needle)
        profile_hits = [t for t in _profile_job_titles() if needle in t.lower()]
        async with get_db() as db:
            cursor = await db.execute(
                "SELECT DISTINCT job_title FROM search_history WHERE LOWER(job_title) LIKE ? LIMIT 6",
                (f"%{needle}%",),
            )
            history = [r[0] for r in await cursor.fetchall() if r[0]]
        merged = _dedupe_preserve_order(profile_hits + history + seeds, cap=10)
        return {"suggestions": merged}

    popular = await _popular_job_titles_from_history()
    merged = _dedupe_preserve_order(
        _profile_job_titles() + popular + UNIVERSAL_JOB_TITLES,
        cap=12,
    )
    return {"suggestions": merged}


@router.get("/suggest/companies")
async def suggest_companies(q: str = Query("", min_length=0)):
    needle = q.strip().lower()
    universal_hits = _filter_universal(UNIVERSAL_COMPANIES, needle) if needle else UNIVERSAL_COMPANIES[:12]

    db_hits = await _company_sources_for_query(needle)

    if needle:
        merged = _dedupe_preserve_order(db_hits + universal_hits, cap=10)
        return {"suggestions": merged}

    merged = _dedupe_preserve_order(db_hits + UNIVERSAL_COMPANIES, cap=12)
    return {"suggestions": merged}


@router.get("/suggest/locations")
async def suggest_locations(q: str = Query("", min_length=0)):
    needle = q.strip().lower()

    if needle:
        hist = await _location_history_like(needle)
        uni = _filter_universal(UNIVERSAL_LOCATIONS, needle)
        merged = _dedupe_preserve_order(hist + uni, cap=10)
        return {"suggestions": merged}

    popular = await _popular_locations_from_history()
    merged = _dedupe_preserve_order(popular + UNIVERSAL_LOCATIONS, cap=12)
    return {"suggestions": merged}
