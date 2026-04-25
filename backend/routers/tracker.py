"""
Application tracker router.

Routes:
  GET    /api/tracker          — list all applications (optional ?status= filter)
  POST   /api/tracker          — add a new application (409 on duplicate)
  PATCH  /api/tracker/{id}     — update status and/or notes
  DELETE /api/tracker/{id}     — remove an application
"""
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from database import get_db

router = APIRouter(tags=["tracker"])


# ── helpers ───────────────────────────────────────────────────────────────────

def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _make_id() -> str:
    return datetime.now().strftime("%Y%m%d%H%M%S%f")[:17]


# ── request schemas ───────────────────────────────────────────────────────────

VALID_STATUSES = {"saved", "applied", "interviewing", "offer", "rejected"}


class CreateApplicationRequest(BaseModel):
    title:   str
    company: str
    url:     str = ""
    notes:   str = ""
    status:  str = "saved"
    starred: bool = False


class PatchApplicationRequest(BaseModel):
    status:  str | None = None
    notes:   str | None = None
    starred: bool | None = None


# ── routes ────────────────────────────────────────────────────────────────────

@router.get("/tracker")
async def list_applications(status: str | None = Query(default=None)):
    """Return all tracked applications, optionally filtered by status."""
    async with get_db() as db:
        if status:
            cursor = await db.execute(
                "SELECT * FROM applications WHERE status = ? ORDER BY added DESC",
                (status,),
            )
        else:
            cursor = await db.execute(
                "SELECT * FROM applications ORDER BY added DESC"
            )
        rows = await cursor.fetchall()

    return [dict(r) for r in rows]


@router.post("/tracker", status_code=201)
async def create_application(req: CreateApplicationRequest):
    """
    Add a new application.
    Returns 409 with {duplicate: true, existing_id: "..."} if title+company already exists.
    """
    if req.status not in VALID_STATUSES:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid status '{req.status}'. Must be one of: {sorted(VALID_STATUSES)}",
        )

    norm_key_title   = req.title.strip().lower()
    norm_key_company = req.company.strip().lower()

    async with get_db() as db:
        cursor = await db.execute(
            "SELECT id FROM applications WHERE LOWER(TRIM(title)) = ? AND LOWER(TRIM(company)) = ?",
            (norm_key_title, norm_key_company),
        )
        existing = await cursor.fetchone()
        if existing:
            raise HTTPException(
                status_code=409,
                detail={"duplicate": True, "existing_id": existing["id"]},
            )

        new_id = _make_id()
        now    = _now_iso()
        today  = datetime.now().strftime("%Y-%m-%d")

        starred_i = 1 if req.starred else 0
        await db.execute(
            """
            INSERT INTO applications (id, title, company, url, status, added, notes, updated_at, starred)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (new_id, req.title, req.company, req.url, req.status, today, req.notes, now, starred_i),
        )
        await db.commit()

    return {"id": new_id, "ok": True}


@router.patch("/tracker/{app_id}")
async def update_application(app_id: str, req: PatchApplicationRequest):
    """Update the status and/or notes of an existing application."""
    if req.status is not None and req.status not in VALID_STATUSES:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid status '{req.status}'. Must be one of: {sorted(VALID_STATUSES)}",
        )

    async with get_db() as db:
        cursor = await db.execute(
            "SELECT id FROM applications WHERE id = ?", (app_id,)
        )
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Application '{app_id}' not found.")

        now = _now_iso()

        sets: list[str] = []
        params: list = []

        if req.status is not None:
            sets.append("status = ?")
            params.append(req.status)
        if req.notes is not None:
            sets.append("notes = ?")
            params.append(req.notes)
        if req.starred is not None:
            sets.append("starred = ?")
            params.append(1 if req.starred else 0)

        if sets:
            sets.append("updated_at = ?")
            params.append(now)
            params.append(app_id)
            await db.execute(
                f"UPDATE applications SET {', '.join(sets)} WHERE id = ?",
                tuple(params),
            )

        await db.commit()

    return {"ok": True}


@router.delete("/tracker/{app_id}")
async def delete_application(app_id: str):
    """Remove an application from the tracker."""
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT id FROM applications WHERE id = ?", (app_id,)
        )
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Application '{app_id}' not found.")

        await db.execute("DELETE FROM applications WHERE id = ?", (app_id,))
        await db.commit()

    return {"ok": True}
