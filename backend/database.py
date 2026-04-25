"""
Async SQLite database layer using aiosqlite.
DB is placed at ../autojob.db (sibling of backend/).
"""
import aiosqlite
from pathlib import Path
from contextlib import asynccontextmanager

DB_PATH = Path(__file__).parent.parent / "autojob.db"


async def init_db() -> None:
    """Create all tables if they do not already exist."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS applications (
                id          TEXT PRIMARY KEY,
                title       TEXT NOT NULL,
                company     TEXT NOT NULL,
                url         TEXT DEFAULT '',
                status      TEXT DEFAULT 'saved'
                                CHECK(status IN ('saved','applied','interviewing','offer','rejected')),
                added       TEXT NOT NULL,
                notes       TEXT DEFAULT '',
                updated_at  TEXT NOT NULL
            )
        """)

        await db.execute("""
            CREATE TABLE IF NOT EXISTS profile_versions (
                name       TEXT PRIMARY KEY,
                content    TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

        await db.execute("""
            CREATE TABLE IF NOT EXISTS activity_log (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                event_type TEXT NOT NULL,
                filename   TEXT DEFAULT '',
                jobs_count INTEGER DEFAULT 0,
                created_at TEXT NOT NULL
            )
        """)

        await db.execute("""
            CREATE TABLE IF NOT EXISTS sponsors (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                name            TEXT NOT NULL,
                name_norm       TEXT NOT NULL,
                city            TEXT DEFAULT '',
                county          TEXT DEFAULT '',
                rating          TEXT DEFAULT '',
                route           TEXT DEFAULT ''
            )
        """)
        await db.execute(
            "CREATE INDEX IF NOT EXISTS idx_sponsors_name_norm ON sponsors(name_norm)"
        )

        # migrate: starred on applications
        try:
            await db.execute(
                "ALTER TABLE applications ADD COLUMN starred INTEGER NOT NULL DEFAULT 0"
            )
        except aiosqlite.OperationalError:
            pass

        await db.execute("""
            CREATE TABLE IF NOT EXISTS search_history (
                id          TEXT PRIMARY KEY,
                job_title   TEXT NOT NULL,
                location    TEXT DEFAULT '',
                salary      TEXT DEFAULT '',
                experience  TEXT DEFAULT '',
                limit_n     INTEGER DEFAULT 10,
                jobs_found  INTEGER DEFAULT 0,
                created_at  TEXT NOT NULL
            )
        """)

        try:
            await db.execute("ALTER TABLE search_history ADD COLUMN company TEXT DEFAULT ''")
        except aiosqlite.OperationalError:
            pass

        await db.commit()


@asynccontextmanager
async def get_db():
    """Async context manager that yields an aiosqlite connection with row_factory set."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        yield db
