"""
Search history — logged from Jobs page after each search.

Routes:
  GET  /api/search-history   — recent searches (newest first)
  POST /api/search-history   — append one entry
"""
from datetime import datetime, timezone

from fastapi import APIRouter
from pydantic import BaseModel

from database import get_db

router = APIRouter(tags=["search_history"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _make_id() -> str:
    return datetime.now().strftime("%Y%m%d%H%M%S%f")[:17]


class SearchHistoryCreate(BaseModel):
    job_title: str
    company: str = ""
    location: str = ""
    salary: str = ""
    experience: str = ""
    limit_n: int = 10
    jobs_found: int = 0


@router.get("/search-history")
async def list_search_history():
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM search_history ORDER BY created_at DESC LIMIT 100"
        )
        rows = await cursor.fetchall()
    return [dict(r) for r in rows]


@router.post("/search-history")
async def add_search_history(req: SearchHistoryCreate):
    new_id = _make_id()
    now = _now_iso()
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO search_history
            (id, job_title, company, location, salary, experience, limit_n, jobs_found, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                new_id,
                req.job_title.strip(),
                req.company.strip(),
                req.location.strip(),
                req.salary.strip(),
                req.experience.strip(),
                req.limit_n,
                req.jobs_found,
                now,
            ),
        )
        await db.commit()
    return {"ok": True, "id": new_id}
