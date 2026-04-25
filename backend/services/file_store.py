"""
File store service — manages the results/ directory of saved markdown reports.
"""
import re
from datetime import datetime
from pathlib import Path

# Relative to backend/ so we resolve against this file's location
RESULTS_DIR = Path(__file__).parent.parent.parent / "results"
RESULTS_DIR.mkdir(parents=True, exist_ok=True)


def save_result(content: str, prefix: str) -> str:
    """
    Write content to a new timestamped file in RESULTS_DIR.
    Returns the filename (not full path).
    prefix example: "jobs_london" or "cv_optimisation"
    """
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    # Sanitise prefix so it is safe as a filename component
    safe_prefix = re.sub(r"[^a-zA-Z0-9_\-]", "_", prefix)[:40]
    filename = f"{safe_prefix}_{ts}.md"
    filepath = RESULTS_DIR / filename
    filepath.write_text(content, encoding="utf-8")
    return filename


def list_results() -> list[dict]:
    """
    Return metadata for every .md file in RESULTS_DIR sorted newest first.
    Each entry: {name, modified (ISO string), size_kb (float, 1 dp)}
    """
    files = sorted(RESULTS_DIR.glob("*.md"), key=lambda f: f.stat().st_mtime, reverse=True)
    out = []
    for f in files:
        stat = f.stat()
        out.append({
            "name":     f.name,
            "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(timespec="seconds"),
            "size_kb":  round(stat.st_size / 1024, 1),
        })
    return out


def get_result(filename: str) -> str | None:
    """
    Return the content of a result file, or None if it does not exist.
    Filename must not contain path separators (basic security guard).
    """
    if "/" in filename or "\\" in filename or ".." in filename:
        return None
    filepath = RESULTS_DIR / filename
    if not filepath.exists() or not filepath.is_file():
        return None
    return filepath.read_text(encoding="utf-8")


def parse_job_cards(text: str) -> list[dict]:
    """
    Parse Claude's web-search markdown output into a list of job card dicts.
    Ported directly from app.py.
    """
    jobs = []
    # Split on each "### Job #N" heading. The old split-only-on-'---' approach missed
    # listings when the model omitted --- between jobs, so only the first job was kept.
    parts = re.split(r"(?=###\s*Job\s*#\d+)", text)
    for part in parts:
        if "### Job #" not in part:
            continue
        job: dict = {}
        m = re.search(r"###\s*Job\s*#\d+\s*[–\-]\s*(.+?)\s*@\s*(.+?)(?:\n|$)", part)
        if m:
            job["title"]   = m.group(1).strip()
            job["company"] = m.group(2).strip()

        for pattern, key in [
            (r"\*\*Location:\*\*\s*(.+?)(?:\n|$)",                    "location"),
            (r"\*\*Match Score:\*\*\s*(\d+(?:\.\d+)?)\s*(?:/\s*10)?", "score"),
            (r"\*\*Apply URL:\*\*\s*(.+?)(?:\n|$)",                   "url"),
        ]:
            m = re.search(pattern, part)
            if m:
                val = m.group(1).strip()
                # Extract plain URL from markdown link [text](url)
                md_link = re.search(r"\[.*?\]\((https?://[^\)]+)\)", val)
                if key == "url" and md_link:
                    val = md_link.group(1)
                if key == "score":
                    try:
                        job[key] = float(val)
                    except (ValueError, TypeError):
                        job[key] = 0.0
                else:
                    job[key] = val

        m = re.search(r"\*\*Key Requirements:\*\*(.+?)(?=\*\*|\Z)", part, re.DOTALL)
        if m:
            job["requirements"] = re.findall(r"-\s+(.+?)(?:\n|$)", m.group(1))[:3]

        if job.get("title"):
            jobs.append(job)

    return jobs
