"""
OpenAI agent service — bridges the synchronous OpenAI SDK to async FastAPI generators.
"""
import asyncio
import json
import os
import re
import threading
from typing import AsyncGenerator

from openai import AsyncOpenAI, OpenAI

MODEL       = "gpt-4o"
SCORE_MODEL = "gpt-4o"  # full model — richer CV analysis and reasoning

# OpenAI function definitions for web tools
_WEB_SEARCH_TOOL = {
    "type": "function",
    "function": {
        "name": "web_search",
        "description": "Search the web for current job listings, company info, or any topic.",
        "parameters": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "The search query"}
            },
            "required": ["query"],
        },
    },
}

_WEB_FETCH_TOOL = {
    "type": "function",
    "function": {
        "name": "web_fetch",
        "description": "Fetch the content of a webpage given its URL.",
        "parameters": {
            "type": "object",
            "properties": {
                "url": {"type": "string", "description": "The URL to fetch"}
            },
            "required": ["url"],
        },
    },
}

_TOOL_DEFS = {"web_search": _WEB_SEARCH_TOOL, "web_fetch": _WEB_FETCH_TOOL}


def get_client() -> OpenAI:
    return OpenAI(api_key=os.getenv("OPENAI_API_KEY"))


def _convert_tools(anthropic_tools: list) -> list | None:
    """Convert Anthropic-style tool references to OpenAI function definitions."""
    result = []
    for t in anthropic_tools:
        name = t.get("name", "")
        if name in _TOOL_DEFS:
            result.append(_TOOL_DEFS[name])
    return result if result else None


def _execute_tool(name: str, args: dict) -> str:
    """Execute a tool call and return the result as a string."""
    try:
        if name == "web_search":
            from ddgs import DDGS
            results = list(DDGS().text(args.get("query", ""), max_results=5))
            return json.dumps(results, ensure_ascii=False)
        elif name == "web_fetch":
            import requests
            headers = {"User-Agent": "Mozilla/5.0 (compatible; JobsTracker/1.0)"}
            resp = requests.get(args.get("url", ""), timeout=10, headers=headers)
            return resp.text[:5000]
    except Exception as exc:
        return f"Tool error: {exc}"
    return "Unknown tool"


async def run_streaming_agent(
    messages: list,
    tools: list,
    max_continuations: int = 5,
) -> AsyncGenerator[tuple[str, str], None]:
    """
    Async generator that streams OpenAI responses.
    Yields (event_type, text) tuples where event_type is 'delta'.
    Handles tool calls automatically.
    """
    client = get_client()
    loop = asyncio.get_running_loop()
    continuations = 0
    msgs = list(messages)
    oai_tools = _convert_tools(tools)

    while continuations <= max_continuations:
        queue: asyncio.Queue = asyncio.Queue()

        _tool_choice = "required" if (continuations == 0 and oai_tools) else "auto"

        def stream_in_thread(current_msgs=msgs, tool_choice=_tool_choice):
            try:
                accumulated_text = ""
                tool_calls_acc: dict = {}
                finish_reason = None

                create_kwargs: dict = {
                    "model": MODEL,
                    "max_tokens": 8192,
                    "messages": current_msgs,
                    "stream": True,
                }
                if oai_tools:
                    create_kwargs["tools"] = oai_tools
                    create_kwargs["tool_choice"] = tool_choice

                stream = client.chat.completions.create(**create_kwargs)

                for chunk in stream:
                    if not chunk.choices:
                        continue
                    choice = chunk.choices[0]
                    if choice.finish_reason:
                        finish_reason = choice.finish_reason
                    delta = choice.delta
                    if delta.content:
                        accumulated_text += delta.content
                        loop.call_soon_threadsafe(
                            queue.put_nowait, ("delta", delta.content)
                        )
                    if delta.tool_calls:
                        for tc in delta.tool_calls:
                            idx = tc.index
                            if idx not in tool_calls_acc:
                                tool_calls_acc[idx] = {"id": "", "name": "", "arguments": ""}
                            if tc.id:
                                tool_calls_acc[idx]["id"] = tc.id
                            if tc.function and tc.function.name:
                                tool_calls_acc[idx]["name"] += tc.function.name
                            if tc.function and tc.function.arguments:
                                tool_calls_acc[idx]["arguments"] += tc.function.arguments

                loop.call_soon_threadsafe(queue.put_nowait, ("__done__", {
                    "text": accumulated_text,
                    "finish_reason": finish_reason,
                    "tool_calls": list(tool_calls_acc.values()),
                }))
            except Exception as exc:
                loop.call_soon_threadsafe(queue.put_nowait, ("__error__", str(exc)))

        t = threading.Thread(target=stream_in_thread, daemon=True)
        t.start()

        result = None
        while True:
            etype, payload = await queue.get()
            if etype == "__done__":
                result = payload
                break
            elif etype == "__error__":
                raise RuntimeError(payload)
            else:
                yield etype, payload

        t.join()

        finish_reason = result["finish_reason"]
        tool_calls = result["tool_calls"]
        text = result["text"]

        if finish_reason == "stop":
            break
        elif finish_reason == "tool_calls":
            assistant_tool_calls = [
                {
                    "id": tc["id"],
                    "type": "function",
                    "function": {"name": tc["name"], "arguments": tc["arguments"]},
                }
                for tc in tool_calls
            ]
            msgs = list(msgs) + [
                {
                    "role": "assistant",
                    "content": text or None,
                    "tool_calls": assistant_tool_calls,
                }
            ]
            for tc in tool_calls:
                try:
                    args = json.loads(tc["arguments"])
                except Exception:
                    args = {}
                tool_result = _execute_tool(tc["name"], args)
                msgs.append({
                    "role": "tool",
                    "tool_call_id": tc["id"],
                    "content": tool_result,
                })
            continuations += 1
        else:
            break


async def analyse_jobs_with_claude(jobs: list[dict], profile: dict) -> list[dict]:
    """
    Score each job in parallel — one gpt-4o-mini call per job via asyncio.gather.
    ~3 s for 25 jobs vs 15 s+ for a single sequential mega-prompt.
    """
    client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    profile_text = json.dumps(profile, indent=2, ensure_ascii=False)

    async def _score_one(i: int, job: dict) -> dict:
        prompt = f"""You are a senior career coach and recruiter. Evaluate how well this job matches the candidate's CV.

## CANDIDATE CV / PROFILE
{profile_text}

## JOB LISTING
Title:    {job.get('title', '')}
Company:  {job.get('company', '')}
Location: {job.get('location', '')}
Level:    {job.get('level', '')}
Type:     {job.get('type', '')}
Salary:   {job.get('salary', 'Not specified')}

## JOB DESCRIPTION
{job.get('description', 'No description available.')[:2000]}

Return ONLY a valid JSON object (no markdown fences, no extra text):
{{
  "score": <float 0-10, one decimal>,
  "verdict": "<one-line overall verdict>",
  "cv_strengths": ["<CV skill/experience that directly matches>", "<another match>"],
  "cv_gaps": ["<skill in JD the CV is missing or weak on>", "<or 'None' if no gaps>"],
  "fit": "<2-3 sentences explaining the score — specific about matches and mismatches>",
  "gaps": "<comma-separated gap summary or 'None'>",
  "tip": "<one concrete action to take before applying>",
  "ats_keywords": ["<kw1>", "<kw2>", "<kw3>", "<kw4>", "<kw5>"]
}}"""
        raw = ""
        try:
            resp = await client.chat.completions.create(
                model=SCORE_MODEL,
                max_tokens=600,
                temperature=0.2,
                messages=[{"role": "user", "content": prompt}],
            )
            raw = resp.choices[0].message.content.strip()
            raw = re.sub(r"^```(?:json)?\s*", "", raw)
            raw = re.sub(r"\s*```$", "", raw)
            data = json.loads(raw)
        except Exception:
            m = re.search(r"\{.*\}", raw, re.DOTALL)
            data = json.loads(m.group()) if m else {}

        entry = dict(job)
        entry["score"]        = float(data.get("score", 0))
        entry["verdict"]      = data.get("verdict", "")
        entry["cv_strengths"] = data.get("cv_strengths", [])
        entry["cv_gaps"]      = data.get("cv_gaps", [])
        entry["fit"]          = data.get("fit", "")
        entry["gaps"]         = data.get("gaps", "")
        entry["tip"]          = data.get("tip", "")
        entry["ats_keywords"] = data.get("ats_keywords", [])
        return entry

    results = await asyncio.gather(*[_score_one(i, job) for i, job in enumerate(jobs)])
    return sorted(results, key=lambda x: x["score"], reverse=True)


def build_job_search_prompt(
    profile: dict,
    location: str,
    job_title: str = "",
    limit: int = 5,
    salary: str = "Any",
    experience: str = "Any",
    company: str = "",
) -> str:
    """Build the job search prompt used by the web-search (fallback) path."""
    profile_text = json.dumps(profile, indent=2, ensure_ascii=False)
    role_hint = f"targeting **{job_title}**" if job_title.strip() else "based on their skills"

    extras = ""
    if salary and salary != "Any":
        extras += f" Salary: {salary}."
    if experience and experience != "Any":
        extras += f" Level: {experience}."

    comp = company.strip()
    company_block = ""
    if comp:
        company_block = f"""
**Company filter:** Focus on roles where the employer is **{comp}** (exact name or clear subsidiary). Search queries should include \"{comp} careers\", \"{comp} jobs\", and similar. If you find roles only at other employers, do not include them."""

    if job_title.strip() and comp:
        search_focus = f'"{job_title}" roles at **{comp}**'
    elif comp:
        search_focus = f"open roles at **{comp}**"
    else:
        search_focus = f'"{job_title or "jobs"}"'

    loc_disp = location.strip() or "your target region (e.g. UK)"

    return f"""You are an expert job-search assistant with web search and fetch capabilities.

## CANDIDATE PROFILE
```json
{profile_text}
```

## INSTRUCTIONS
1. Use web_search to find {search_focus} in or near **{loc_disp}** on LinkedIn, Indeed, company career pages, or Reed.{company_block}
2. Use web_fetch on top results to extract real job listings with titles, companies, and URLs.
3. Present **{limit} real open job postings** for **{loc_disp}** {role_hint}.{extras}

You MUST use the search tool. Do NOT say there are no results — always return whatever you find.

For EACH job found:
---
### Job #N – [Title] @ [Company]
- **Location:** ...
- **Match Score:** X / 10
- **Apply URL:** (direct link if available)
- **Key Requirements:** (3–5 bullets)
- **Why You're a Strong Fit:** (2–3 reasons)
- **Gaps to Address:** ...
- **Tip:** ...
---
Sort by match score. End with ## Summary.
"""


def build_cv_prompt(profile: dict, job_section: str) -> str:
    """
    Build the CV optimisation prompt.
    job_section should be one of:
      - "## JOB POSTING URL\\nFetch and read the full posting at: <url>"
      - "## JOB DESCRIPTION\\n<pasted text>"
    """
    profile_text = json.dumps(profile, indent=2, ensure_ascii=False)

    return f"""Act as an expert CV/resume writer and recruiter.

Help create or improve a professional CV that stands out to hiring managers and passes ATS systems. Follow these best practices strictly:

1. Maintain a clean, easy-to-read layout with clear headings and proper spacing.
2. Tailor the CV specifically to the job role by aligning skills and experience with the job description.
3. Write a powerful personal summary that clearly highlights who the candidate is, what value they bring, and why they are a strong candidate.
4. Focus on achievements over responsibilities — use action verbs and measurable results.
5. Include ATS-friendly keywords relevant to the target role.
6. Ensure contact details (phone, email, LinkedIn) are clear, accurate, and professional.
7. Add a relevant skills section covering both technical and soft skills.
8. Structure work experience in reverse chronological order, emphasising impact and contributions.
9. Include education, certifications, and any relevant courses that strengthen the profile.
10. Ensure the CV is polished, error-free, and professionally written.

## CANDIDATE PROFILE
```json
{profile_text}
```

{job_section}

## DELIVERABLES

### 1. Professional Summary
3–4 sentences tailored to this role: who the candidate is, their core value, and why they are the right fit.

### 2. Contact Details Review
Confirm all contact details (phone, email, LinkedIn) are present and professional.

### 3. Skills Section
Two sub-sections — Technical Skills and Soft Skills — using exact JD keywords where applicable.

### 4. Improved Experience Bullet Points
2–3 achievement-focused STAR-format bullets per relevant role. Lead with action verbs, include measurable results and JD keywords. Structure in reverse chronological order.

### 5. Education, Certifications & Courses
List relevant qualifications, certifications, and courses that strengthen the candidate's profile for this role.

### 6. ATS Keywords
10–15 must-have keywords extracted from the job description.

### 7. What to Remove / De-emphasise
Anything that weakens the application or is irrelevant to this role.

### 8. Cover Letter (max 350 words, 3 paragraphs)
- Para 1: Hook + why this company
- Para 2: 2–3 achievements mapped to requirements
- Para 3: Enthusiasm + call to action
"""
