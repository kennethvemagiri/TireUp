"""
Profile router.

Routes:
  GET    /api/profile                          — read active profile
  POST   /api/profile                          — save active profile
  GET    /api/profile/versions                 — list saved versions
  POST   /api/profile/versions                 — save current profile as a named version
  DELETE /api/profile/versions/{name}          — delete a named version
  POST   /api/profile/versions/{name}/load     — restore a named version as active profile
"""
import io
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException, UploadFile, File
from pydantic import BaseModel

from database import get_db

router = APIRouter(tags=["profile"])

PROFILE_PATH = Path(__file__).parent.parent.parent / "my_profile.json"


# ── helpers ───────────────────────────────────────────────────────────────────

def _read_profile() -> dict:
    if PROFILE_PATH.exists():
        try:
            return json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return {}
    return {}


def _write_profile(data: dict) -> None:
    PROFILE_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# ── request schemas ───────────────────────────────────────────────────────────

class SaveVersionRequest(BaseModel):
    name: str


# ── routes ────────────────────────────────────────────────────────────────────

@router.get("/profile")
async def get_profile():
    """Return the active profile from my_profile.json."""
    return _read_profile()


@router.post("/profile")
async def save_profile(data: dict):
    """Write JSON body to my_profile.json."""
    _write_profile(data)
    return {"ok": True}


@router.get("/profile/versions")
async def list_versions():
    """List all saved profile versions from SQLite."""
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT name, created_at FROM profile_versions ORDER BY created_at DESC"
        )
        rows = await cursor.fetchall()
    return [{"name": r["name"], "created_at": r["created_at"]} for r in rows]


@router.post("/profile/versions")
async def save_version(req: SaveVersionRequest):
    """
    Save the current active profile as a named version in SQLite.
    Overwrites if the name already exists.
    """
    name = req.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Version name cannot be empty.")

    profile = _read_profile()
    content = json.dumps(profile, ensure_ascii=False)

    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO profile_versions (name, content, created_at)
            VALUES (?, ?, ?)
            ON CONFLICT(name) DO UPDATE SET content=excluded.content, created_at=excluded.created_at
            """,
            (name, content, _now()),
        )
        await db.commit()

    return {"ok": True, "name": name}


@router.delete("/profile/versions/{name}")
async def delete_version(name: str):
    """Delete a named profile version from SQLite."""
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT name FROM profile_versions WHERE name = ?", (name,)
        )
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Version '{name}' not found.")
        await db.execute("DELETE FROM profile_versions WHERE name = ?", (name,))
        await db.commit()

    return {"ok": True}


@router.post("/profile/import-cv")
async def import_cv(file: UploadFile = File(...)):
    """
    Upload a CV (PDF, DOCX, or TXT), extract text, parse with GPT-4o,
    and return a structured profile JSON ready to load into the editor.
    Does NOT save automatically — the frontend lets the user review first.
    """
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in {".pdf", ".docx", ".txt"}:
        raise HTTPException(status_code=422, detail="Only PDF, DOCX, and TXT files are supported.")

    content = await file.read()

    # ── Extract text ──────────────────────────────────────────────────────────
    try:
        if suffix == ".pdf":
            text = _extract_pdf(content)
        elif suffix == ".docx":
            text = _extract_docx(content)
        else:
            text = content.decode("utf-8", errors="ignore")
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Could not read file: {exc}")

    text = text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="No text could be extracted from the file.")

    # ── GPT-4o parse ──────────────────────────────────────────────────────────
    parsed = await _gpt_parse_cv(text[:12000])
    return parsed


def _extract_pdf(data: bytes) -> str:
    try:
        import pdfplumber
        with pdfplumber.open(io.BytesIO(data)) as pdf:
            return "\n".join(page.extract_text() or "" for page in pdf.pages)
    except ImportError:
        pass
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(data))
        return "\n".join(p.extract_text() or "" for p in reader.pages)
    except ImportError:
        raise RuntimeError("No PDF library installed. Run: pip install pdfplumber")


def _extract_docx(data: bytes) -> str:
    try:
        from docx import Document
        doc = Document(io.BytesIO(data))
        return "\n".join(p.text for p in doc.paragraphs)
    except ImportError:
        raise RuntimeError("python-docx not installed. Run: pip install python-docx")


_CV_SYSTEM = "You are a professional CV parser. Extract structured data from the CV text and return it as a single valid JSON object. If a field is absent, use empty string or empty list."

_CV_PROMPT = """Parse the following CV and return ONLY a valid JSON object (no markdown fences):

{{
  "name": "",
  "email": "",
  "phone": "",
  "current_location": "",
  "linkedin": "",
  "github": "",
  "portfolio": "",
  "summary": "",
  "skills": {{
    "technical": [],
    "soft": [],
    "tools": [],
    "languages": []
  }},
  "experience": [
    {{
      "title": "",
      "company": "",
      "location": "",
      "duration": "",
      "description": "",
      "achievements": [],
      "technologies": []
    }}
  ],
  "education": [
    {{
      "degree": "",
      "institution": "",
      "location": "",
      "year": "",
      "grade": "",
      "relevant_courses": []
    }}
  ],
  "certifications": [],
  "projects": [
    {{
      "name": "",
      "description": "",
      "technologies": [],
      "link": ""
    }}
  ],
  "languages": [],
  "visa_status": "",
  "preferences": {{
    "desired_roles": [],
    "preferred_industries": [],
    "work_type": "",
    "salary_range": "",
    "willing_to_relocate": false,
    "notice_period": ""
  }}
}}

## CV TEXT
{cv_text}"""


async def _gpt_parse_cv(cv_text: str) -> dict:
    from openai import AsyncOpenAI
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(status_code=500, detail="OPENAI_API_KEY not configured.")

    client = AsyncOpenAI(api_key=api_key)
    resp = await client.chat.completions.create(
        model="gpt-4o",
        max_tokens=2000,
        temperature=0,
        messages=[
            {"role": "system", "content": _CV_SYSTEM},
            {"role": "user",   "content": _CV_PROMPT.format(cv_text=cv_text)},
        ],
    )
    raw = resp.choices[0].message.content.strip()
    raw = re.sub(r"^```(?:json)?\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", raw, re.DOTALL)
        if m:
            return json.loads(m.group())
        raise HTTPException(status_code=500, detail="GPT-4o returned unparseable JSON.")


@router.post("/profile/versions/{name}/load")
async def load_version(name: str):
    """Restore a named profile version as the active profile (my_profile.json)."""
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT content FROM profile_versions WHERE name = ?", (name,)
        )
        row = await cursor.fetchone()

    if not row:
        raise HTTPException(status_code=404, detail=f"Version '{name}' not found.")

    data = json.loads(row["content"])
    _write_profile(data)
    return {"ok": True, "name": name}
