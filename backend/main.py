"""
TierUp AI FastAPI backend.
Run with: uvicorn main:app --port 8000
"""
import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

load_dotenv(Path(__file__).parent.parent / ".env")

from database import init_db, get_db
from routers import profile, tracker, jobs, cv, results, sponsor, search_history, suggest, validator


async def _auto_import_sponsors() -> None:
    """Import the UK sponsor CSV on startup if the table is empty."""
    from routers.sponsor import import_sponsors, _CSV_DIR
    try:
        async with get_db() as db:
            cur = await db.execute("SELECT COUNT(*) FROM sponsors")
            count = (await cur.fetchone())[0]
        if count == 0 and _CSV_DIR.exists() and any(_CSV_DIR.glob("*.csv")):
            result = await import_sponsors()
            print(f"[startup] Auto-imported {result.get('imported', 0)} UK sponsors from {result.get('source', '')}")
    except Exception as e:
        print(f"[startup] Sponsor auto-import skipped: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await _auto_import_sponsors()
    yield


app = FastAPI(
    title="TierUp AI API",
    version="1.0.0",
    lifespan=lifespan,
)

_cors_origins = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(profile.router, prefix="/api")
app.include_router(tracker.router, prefix="/api")
app.include_router(jobs.router,    prefix="/api")
app.include_router(cv.router,      prefix="/api")
app.include_router(results.router, prefix="/api")
app.include_router(sponsor.router, prefix="/api")
app.include_router(search_history.router, prefix="/api")
app.include_router(suggest.router,        prefix="/api")
app.include_router(validator.router,      prefix="/api")


@app.get("/api/health")
async def health():
    return {"status": "ok"}

class PingRequest(BaseModel):
    text: str = "Hi"


@app.post("/api/ping")
async def ping(req: PingRequest):
    # Lightweight connectivity check used by the UI header.
    return {"ok": True, "reply": f"Hello! You said: {req.text}"}


# ── Serve built Next.js frontend ──────────────────────────────────────────────
_FRONTEND = Path(__file__).parent.parent / "frontend" / "out"

if _FRONTEND.exists():
    _NEXT_STATIC = _FRONTEND / "_next"
    if _NEXT_STATIC.exists():
        app.mount("/_next", StaticFiles(directory=str(_NEXT_STATIC)), name="next-assets")

    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str = ""):
        candidates = [
            _FRONTEND / full_path / "index.html",
            _FRONTEND / (full_path.rstrip("/") + ".html"),
            _FRONTEND / "index.html",
        ]
        for path in candidates:
            if path and path.is_file():
                return FileResponse(path)
        return FileResponse(_FRONTEND / "index.html")
