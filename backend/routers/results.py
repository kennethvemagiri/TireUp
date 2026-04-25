"""
Results and activity router.

Routes:
  GET /api/results              — list saved result files
  GET /api/results/{filename}   — retrieve a single result file's content
  GET /api/activity             — aggregate activity counts
"""
from fastapi import APIRouter, HTTPException
from fastapi.responses import PlainTextResponse

from database import get_db
from services.file_store import list_results, get_result

router = APIRouter(tags=["results"])


@router.get("/results")
async def list_result_files():
    """Return metadata for all saved markdown report files."""
    return list_results()


@router.get("/results/{filename}")
async def get_result_file(filename: str):
    """
    Return the raw text content of a result file.
    Responds with plain text so the frontend can render markdown.
    """
    content = get_result(filename)
    if content is None:
        raise HTTPException(status_code=404, detail=f"File '{filename}' not found.")
    return PlainTextResponse(content, media_type="text/plain; charset=utf-8")


@router.get("/activity")
async def get_activity():
    """
    Return aggregate activity counts from the activity_log table:
      - searches:   number of job_search events
      - cvs:        number of cv_generate events
      - jobs_found: total jobs_count across all job_search events
    Also returns the 10 most recent log entries.
    """
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT COUNT(*) AS cnt FROM activity_log WHERE event_type = 'job_search'"
        )
        row = await cursor.fetchone()
        searches = row["cnt"] if row else 0

        cursor = await db.execute(
            "SELECT COUNT(*) AS cnt FROM activity_log WHERE event_type = 'cv_generate'"
        )
        row = await cursor.fetchone()
        cvs = row["cnt"] if row else 0

        cursor = await db.execute(
            "SELECT COALESCE(SUM(jobs_count), 0) AS total FROM activity_log WHERE event_type = 'job_search'"
        )
        row = await cursor.fetchone()
        jobs_found = row["total"] if row else 0

        cursor = await db.execute(
            "SELECT event_type, filename, jobs_count, created_at FROM activity_log ORDER BY id DESC LIMIT 10"
        )
        recent_rows = await cursor.fetchall()

    recent = [
        {
            "event_type": r["event_type"],
            "filename":   r["filename"],
            "jobs_count": r["jobs_count"],
            "created_at": r["created_at"],
        }
        for r in recent_rows
    ]

    return {
        "searches":   searches,
        "cvs":        cvs,
        "jobs_found": jobs_found,
        "recent":     recent,
    }
