"""
Sponsor router.

POST /api/sponsors/import   — load UK sponsor CSV into DB
GET  /api/sponsors/check    — check if a company is a visa sponsor
GET  /api/sponsors/search   — search sponsors by name
"""
import csv
import io
import re
from pathlib import Path

from fastapi import APIRouter, Query
from pydantic import BaseModel

from database import get_db

router = APIRouter(tags=["sponsors"])

# Path to the CSV (relative to repo root)
_CSV_DIR = Path(__file__).parent.parent.parent / "Sponcer Company List" / "United Kingdom"


def _norm(name: str) -> str:
    """Lowercase + strip punctuation/extra spaces for fuzzy matching."""
    name = name.lower()
    name = re.sub(r"[^a-z0-9 ]", " ", name)
    name = re.sub(r"\s+", " ", name).strip()
    return name


# ── import ────────────────────────────────────────────────────────────────────

@router.post("/sponsors/import")
async def import_sponsors():
    """Read the UK sponsor CSV and bulk-load into the sponsors table."""
    csv_files = sorted(_CSV_DIR.glob("*.csv"))
    if not csv_files:
        return {"error": "No CSV file found", "imported": 0}

    csv_path = csv_files[-1]  # latest file

    rows = []
    with open(csv_path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            name = (row.get("Organisation Name") or "").strip()
            if not name:
                continue
            rows.append((
                name,
                _norm(name),
                (row.get("Town/City") or "").strip(),
                (row.get("County") or "").strip(),
                (row.get("Type & Rating") or "").strip(),
                (row.get("Route") or "").strip(),
            ))

    async with get_db() as db:
        await db.execute("DELETE FROM sponsors")
        await db.executemany(
            "INSERT INTO sponsors (name, name_norm, city, county, rating, route) VALUES (?,?,?,?,?,?)",
            rows,
        )
        await db.commit()

    return {"imported": len(rows), "source": csv_path.name}


# ── check ─────────────────────────────────────────────────────────────────────

class SponsorCheckResult(BaseModel):
    company: str
    is_sponsor: bool
    match: str | None = None
    city: str | None = None
    route: str | None = None


@router.get("/sponsors/check", response_model=SponsorCheckResult)
async def check_sponsor(company: str = Query(...)):
    """Return whether the given company name appears on the sponsor list."""
    q = _norm(company)

    async with get_db() as db:
        # 1. exact normalised match
        cur = await db.execute(
            "SELECT name, city, route FROM sponsors WHERE name_norm = ? LIMIT 1", (q,)
        )
        row = await cur.fetchone()

        if not row:
            # 2. DB name contains query words (e.g. "Google UK" matches "Google")
            words = [w for w in q.split() if len(w) > 2]
            if words:
                like = "%" + "%".join(words) + "%"
                cur = await db.execute(
                    "SELECT name, city, route FROM sponsors WHERE name_norm LIKE ? LIMIT 1",
                    (like,),
                )
                row = await cur.fetchone()

    if row:
        return SponsorCheckResult(
            company=company,
            is_sponsor=True,
            match=row["name"],
            city=row["city"],
            route=row["route"],
        )
    return SponsorCheckResult(company=company, is_sponsor=False)


# ── search ────────────────────────────────────────────────────────────────────

@router.get("/sponsors/search")
async def search_sponsors(q: str = Query(""), limit: int = 20):
    """Search sponsors by partial name."""
    norm_q = _norm(q)
    like = f"%{norm_q}%"
    async with get_db() as db:
        cur = await db.execute(
            "SELECT name, city, county, route FROM sponsors WHERE name_norm LIKE ? LIMIT ?",
            (like, limit),
        )
        rows = await cur.fetchall()
    return [dict(r) for r in rows]
