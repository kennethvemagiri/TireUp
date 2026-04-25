"""
parse_cv.py — CV Parser & Profile Builder
------------------------------------------
Reads your CV from the cv/ folder (PDF, DOCX, or TXT),
extracts structured data using GPT-4o, and saves to my_profile.json.

Usage:
    python parse_cv.py                      # auto-picks newest file in cv/
    python parse_cv.py --file cv/MyCV.pdf   # use a specific file
    python parse_cv.py --preview            # print extracted JSON, don't save
"""

import argparse
import json
import os
import re
import sys
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
if not OPENAI_API_KEY:
    sys.exit("ERROR: OPENAI_API_KEY not set in .env")

from openai import OpenAI

CV_DIR       = Path(__file__).parent / "cv"
PROFILE_PATH = Path(__file__).parent / "my_profile.json"
MODEL        = "gpt-4o"

SUPPORTED = {".pdf", ".docx", ".txt"}


# ── Text extraction ────────────────────────────────────────────────────────────

def extract_text_pdf(path: Path) -> str:
    try:
        import pdfplumber
        with pdfplumber.open(path) as pdf:
            return "\n".join(page.extract_text() or "" for page in pdf.pages)
    except ImportError:
        pass
    try:
        from pypdf import PdfReader
        reader = PdfReader(str(path))
        return "\n".join(p.extract_text() or "" for p in reader.pages)
    except ImportError:
        pass
    sys.exit(
        "ERROR: No PDF library found.\n"
        "Install one:  pip install pdfplumber   or   pip install pypdf"
    )


def extract_text_docx(path: Path) -> str:
    try:
        from docx import Document
        doc = Document(str(path))
        return "\n".join(p.text for p in doc.paragraphs)
    except ImportError:
        sys.exit(
            "ERROR: python-docx not installed.\n"
            "Install it:  pip install python-docx"
        )


def extract_text(path: Path) -> str:
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        text = extract_text_pdf(path)
    elif suffix == ".docx":
        text = extract_text_docx(path)
    elif suffix == ".txt":
        text = path.read_text(encoding="utf-8", errors="ignore")
    else:
        sys.exit(f"ERROR: Unsupported file type '{suffix}'. Use PDF, DOCX, or TXT.")

    text = text.strip()
    if not text:
        sys.exit(f"ERROR: Could not extract any text from {path.name}. Is the file valid?")
    return text


# ── Auto-pick CV file ──────────────────────────────────────────────────────────

def pick_cv_file() -> Path:
    candidates = [f for f in CV_DIR.iterdir() if f.suffix.lower() in SUPPORTED]
    if not candidates:
        sys.exit(
            f"ERROR: No CV file found in {CV_DIR}/\n"
            f"Drop a PDF, DOCX, or TXT file there and re-run."
        )
    # Pick most recently modified
    return max(candidates, key=lambda f: f.stat().st_mtime)


# ── GPT-4o extraction ──────────────────────────────────────────────────────────

_SYSTEM = """\
You are a professional CV parser. Extract structured information from the CV text
and return it as a single valid JSON object. Be thorough — capture every detail present.
If a field is not in the CV, use an empty string "" or empty list [].
"""

_PROMPT = """\
Parse the following CV and return ONLY a valid JSON object matching this exact schema
(no markdown fences, no extra text):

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
      "notes": ""
    }}
  ],
  "certifications": [
    {{
      "name": "",
      "issuer": "",
      "year": ""
    }}
  ],
  "projects": [
    {{
      "name": "",
      "description": "",
      "technologies": [],
      "url": ""
    }}
  ],
  "languages": [
    {{
      "language": "",
      "level": ""
    }}
  ],
  "visa_status": "",
  "right_to_work": ""
}}

## CV TEXT
{cv_text}
"""


def parse_with_gpt(cv_text: str) -> dict:
    client = OpenAI(api_key=OPENAI_API_KEY)

    # Truncate if very long (GPT-4o context is large but let's be safe)
    truncated = cv_text[:12000]

    print(f"[GPT-4o] Analysing CV ({len(truncated):,} chars) …")

    resp = client.chat.completions.create(
        model=MODEL,
        max_tokens=2000,
        temperature=0,
        messages=[
            {"role": "system", "content": _SYSTEM},
            {"role": "user",   "content": _PROMPT.format(cv_text=truncated)},
        ],
    )

    raw = resp.choices[0].message.content.strip()
    # Strip markdown fences if present
    raw = re.sub(r"^```(?:json)?\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)

    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", raw, re.DOTALL)
        if m:
            return json.loads(m.group())
        print("\n[!] GPT-4o returned unexpected output:")
        print(raw[:500])
        sys.exit("ERROR: Could not parse GPT-4o response as JSON.")


# ── Merge / save ───────────────────────────────────────────────────────────────

def save_profile(data: dict) -> None:
    PROFILE_PATH.write_text(
        json.dumps(data, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )


def print_summary(data: dict) -> None:
    print("\n" + "="*60)
    print("  CV EXTRACTED SUCCESSFULLY")
    print("="*60)
    print(f"  Name     : {data.get('name', '—')}")
    print(f"  Email    : {data.get('email', '—')}")
    print(f"  Location : {data.get('current_location', '—')}")

    exp = data.get("experience", [])
    print(f"  Experience: {len(exp)} role(s)")
    for e in exp[:3]:
        print(f"    · {e.get('title','')} @ {e.get('company','')} ({e.get('duration','')})")

    edu = data.get("education", [])
    print(f"  Education : {len(edu)} entry(s)")
    for e in edu[:2]:
        print(f"    · {e.get('degree','')} — {e.get('institution','')}")

    skills = data.get("skills", {})
    tech = skills.get("technical", [])
    print(f"  Technical skills: {', '.join(tech[:8])}{'…' if len(tech) > 8 else ''}")
    print("="*60)


# ── Entry point ────────────────────────────────────────────────────────────────

def main() -> None:
    parser = argparse.ArgumentParser(description="Parse your CV into my_profile.json")
    parser.add_argument("--file",    help="Path to CV file (auto-picks newest in cv/ if omitted)")
    parser.add_argument("--preview", action="store_true", help="Print JSON only, do not save")
    args = parser.parse_args()

    if args.file:
        cv_path = Path(args.file)
        if not cv_path.exists():
            sys.exit(f"ERROR: File not found — {args.file}")
    else:
        cv_path = pick_cv_file()

    print(f"[CV] Reading: {cv_path.name}")
    cv_text = extract_text(cv_path)
    print(f"[CV] Extracted {len(cv_text):,} characters of text.")

    profile = parse_with_gpt(cv_text)

    if args.preview:
        print("\n" + json.dumps(profile, indent=2, ensure_ascii=False))
        return

    save_profile(profile)
    print_summary(profile)
    print(f"\n[Saved] → my_profile.json")
    print(f"[Ready] Run:  python job_scorer.py --title \"Your Role\" --location \"UK\"\n")


if __name__ == "__main__":
    main()
