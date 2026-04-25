# TierUp AI

An AI-powered job search and application tracker for international students navigating visa-sponsored job markets.

TierUp scrapes live LinkedIn listings via Apify, scores each one against your CV using GPT-4o, and automatically flags which employers appear on the UK Home Office licensed sponsor register — all in a single search, streamed to your browser in real time.

---

## Features

- **Live LinkedIn scraping** — pulls real postings via Apify, not cached job board data
- **GPT-4o CV matching** — every result gets a 0–10 fit score with strengths, gaps, ATS keywords, and a concrete tip before you apply
- **Visa sponsor check** — automatically badges UK Skilled Worker licensed employers
- **CV & cover letter optimiser** — paste a job URL or description and get a tailored rewrite
- **Application tracker** — Kanban board to track from Saved through to Offer or Rejected
- **Web search fallback** — works without Apify using GPT-4o's tool-calling capability (DuckDuckGo + page fetch)
- **Real-time streaming** — job cards and AI scores appear as they land, not all at once

---

## Prerequisites

- Python 3.12+
- Node.js 18+
- [OpenAI API key](https://platform.openai.com/api-keys) (required)
- [Apify API token](https://console.apify.com/settings/integrations) (optional — enables LinkedIn scraping)

---

## Setup

### 1. Clone and configure

```bash
git clone https://github.com/yourusername/tierup-ai.git
cd tierup-ai
cp .env.example .env
```

Open `.env` and add your API keys. At minimum you need `OPENAI_API_KEY`. See `.env.example` for all available options.

### 2. Install backend dependencies

```bash
cd backend
pip install -r requirements.txt
```

### 3. Install frontend dependencies

```bash
cd ../frontend
npm install
```

### 4. Start both servers

Open two terminals:

```bash
# Terminal 1 — API server
cd backend
uvicorn main:app --reload --port 8000
```

```bash
# Terminal 2 — frontend dev server
cd frontend
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **Windows users:** double-click `start.bat` in the project root to launch both servers in one step.

---

## First-time setup

**Build your profile**

Open the [Profile page](http://localhost:3000/profile) and fill in your details — or edit `my_profile.json` directly at the project root. The AI compares every job listing against this profile to generate scores and recommendations.

**Import the UK visa sponsor list** *(optional, recommended for UK job searches)*

The `Sponcer Company List/United Kingdom/` directory contains the latest UK Home Office Register of Licensed Sponsors CSV. Load it into the database once:

```bash
curl -X POST http://localhost:8000/api/sponsors/import
```

Or run this in your browser console on any page:

```js
fetch('/api/sponsors/import', { method: 'POST' }).then(r => r.json()).then(console.log)
```

After import, every job card in search results will show a green "Visa Sponsor" badge if the company is on the register. To refresh the data, replace the CSV file with a fresh download from [gov.uk](https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers) and re-run the import.

---

## Usage

### Job search

Go to the Jobs page, set your filters (title, location, salary range, experience level), and hit Search. Results stream in over roughly 15–20 seconds.

- If `APIFY_API_TOKEN` is set: LinkedIn is scraped live, then each listing is scored in parallel
- Without it: GPT-4o runs a web search using DuckDuckGo and fetches job pages directly

You can also paste a full LinkedIn job search URL or a LinkedIn `geoId` to narrow the search to a specific region.

### CV optimiser

Go to the CV page and either paste a job posting URL or paste the job description directly. GPT-4o will rewrite your profile against that role, including ATS keywords, STAR-format bullet points, and a 350-word cover letter.

### Application tracker

Save jobs from search results with one click, then track them through the pipeline: Saved → Applied → Interviewing → Offer / Rejected. Each application can have notes and a star flag.

### Job validator

Paste any job description to get a quick sanity check: fit score, skill gaps, red flags, and a visa sponsor check — without running a full search.

---

## Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `OPENAI_API_KEY` | Yes | — | GPT-4o for scoring, CV generation, and web search |
| `APIFY_API_TOKEN` | No | — | Enables live LinkedIn scraping |
| `GNEWS_API_KEY` | No | — | News lookups (not required for core features) |
| `JOB_SEARCH_CACHE_ENABLED` | No | `true` | Cache repeated searches to save API costs |
| `JOB_SEARCH_CACHE_TTL_SECONDS` | No | `3600` | Cache lifetime in seconds |
| `APIFY_TIMEOUT_SECS` | No | `45` | Max wait time for Apify scrape |
| `CORS_ORIGINS` | No | `http://localhost:3000` | Allowed frontend origins (comma-separated) |

---

## Architecture

```
tierup-ai/
├── backend/                FastAPI application (Python 3.12+)
│   ├── main.py             Entry point, CORS, router registration
│   ├── database.py         SQLite schema and async helpers
│   ├── routers/            One file per feature (jobs, cv, tracker, profile, ...)
│   └── services/           Apify scraper, OpenAI agent, file store, cache
├── frontend/               Next.js 14 (TypeScript, Tailwind CSS)
│   ├── app/                File-based routing
│   ├── components/         Navbar, JobCard, RightPanel, SiteFooter
│   └── lib/                HTTP client, TypeScript types, utilities
├── Sponcer Company List/   UK Home Office sponsor register CSV
├── .env.example            Environment variable template
└── requirements.txt        Python dependencies
```

All `/api/*` requests from the browser are proxied by Next.js to the FastAPI backend during development. In production (static export mode), FastAPI serves the built frontend directly from `frontend/out/`.

For the full API reference, database schema, and flow diagrams see [ARCHITECTURE.txt](ARCHITECTURE.txt).

---

## Stack

| Layer | Technology |
|---|---|
| Backend | Python · FastAPI · aiosqlite · uvicorn |
| AI | OpenAI GPT-4o |
| Scraping | Apify — `curious_coder/linkedin-jobs-scraper` |
| Web fallback | DuckDuckGo (`ddgs`) + GPT-4o tool use |
| Frontend | Next.js 14 · React 18 · TypeScript · Tailwind CSS |
| Database | SQLite |

---

## License

MIT
