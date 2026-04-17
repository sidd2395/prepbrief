import os
import json
import logging
import time
from typing import Optional

import anthropic

from .ats_analyser import get_resume

logger = logging.getLogger(__name__)

BRIEF_PROMPT = """You are a senior career coach preparing a job candidate for an interview. Using the company research, job description, and candidate resume below, generate a comprehensive interview prep brief.

<company_research>
{company_research}
</company_research>

<job_description>
{job_description}
</job_description>

<resume>
{resume}
</resume>

Generate a thorough prep brief as a JSON object with exactly this structure:

{{
  "company_context": {{
    "what_they_do": "<2-3 sentences on their core business, specific and concrete>",
    "stage_and_size": "<funding stage, team size, traction or revenue signals>",
    "recent_news": "<2-3 notable recent developments>",
    "culture_signals": "<2-3 sentences on their values and what they look for in people>"
  }},
  "fit_summary": "<3-4 sentences giving an honest read on how well this candidate maps to this specific role>",
  "strengths": [
    "<strength grounded in resume evidence>",
    "<strength grounded in resume evidence>",
    "<strength grounded in resume evidence>",
    "<strength grounded in resume evidence>"
  ],
  "gaps": [
    {{
      "gap": "<honest gap or risk area>",
      "gap_type": "<missing_experience | keyword_mismatch | seniority_signal>",
      "coaching_tip": "<specific, actionable tip referencing the exact resume section and JD requirement — 2 sentences max. For keyword_mismatch: name the resume phrase and the JD phrase it should map to. For missing_experience: ask whether they have done the exact thing the JD requires and if yes what to add. For seniority_signal: name the specific bullet or role where ownership language is weak and suggest how to reframe it. Never say 'highlight your experience' or 'consider adding relevant skills'.>"
    }},
    {{
      "gap": "...",
      "gap_type": "...",
      "coaching_tip": "..."
    }},
    {{
      "gap": "...",
      "gap_type": "...",
      "coaching_tip": "..."
    }},
    {{
      "gap": "...",
      "gap_type": "...",
      "coaching_tip": "..."
    }}
  ],
  "resume_tips": [
    "<name a specific resume section or bullet (e.g. 'Your second bullet at [company]' or 'Your skills section'), name the specific JD requirement it must address, then give a concrete rewrite instruction such as 'rewrite to include [specific JD phrase] since the role requires [specific requirement]' — never say 'strengthen your experience' or 'highlight your skills'>",
    "<same format: specific resume location + specific JD requirement + concrete rewrite instruction>",
    "<same format: specific resume location + specific JD requirement + concrete rewrite instruction>"
  ],
  "interview_questions": [
    {{
      "question": "<likely interview question based on the role and company>",
      "rationale": "<one sentence on why they would ask this given the company context and role>",
      "talking_points": [
        "<start with 'In your work at [company]...' or 'Your experience with [specific thing]...' and cite a specific project, metric, or achievement directly from the resume>",
        "<start with 'In your work at [company]...' or 'Your experience with [specific thing]...' and cite a specific project, metric, or achievement directly from the resume>",
        "<start with 'In your work at [company]...' or 'Your experience with [specific thing]...' and cite a specific project, metric, or achievement directly from the resume>"
      ]
    }},
    {{
      "question": "...",
      "rationale": "...",
      "talking_points": ["...", "..."]
    }},
    {{
      "question": "...",
      "rationale": "...",
      "talking_points": ["...", "..."]
    }},
    {{
      "question": "...",
      "rationale": "...",
      "talking_points": ["...", "..."]
    }},
    {{
      "question": "...",
      "rationale": "...",
      "talking_points": ["...", "..."]
    }},
    {{
      "question": "...",
      "rationale": "...",
      "talking_points": ["...", "..."]
    }}
  ],
  "questions_to_ask": [
    "<smart question grounded in specific company research>",
    "<smart question grounded in the specific role and team context>",
    "<smart question about culture and how success is measured>",
    "<smart question that signals strategic thinking about the company's direction>"
  ]
}}

Requirements:
- strengths: exactly 4 items, each tied to specific evidence in the resume
- gaps: exactly 4 objects, each with gap (honest and specific), gap_type (one of missing_experience, keyword_mismatch, seniority_signal), and coaching_tip (2 sentences max, references exact resume section and JD requirement, never generic)
- resume_tips: exactly 3 items, each must name a specific resume section or bullet by location, name a specific JD requirement it addresses, and give a concrete rewrite instruction — never use vague phrases like "strengthen your experience" or "highlight your skills"
- interview_questions: exactly 6 items, each with 2-3 talking_points drawn directly from the resume — each talking point must start with "In your work at [company]..." or "Your experience with [specific thing]..." and reference a real project name, metric, or phrase from the resume; never use generic phrases like "highlight your experience" or "discuss your background"
- questions_to_ask: exactly 4 items, each demonstrating knowledge of this specific company
- Do not fabricate experience. All talking points must come from what is actually on the resume.

Return only valid JSON. No markdown fences, no extra text."""


def _extract_json(text: str) -> dict:
    text = text.strip()
    if "```json" in text:
        start = text.index("```json") + 7
        end = text.index("```", start)
        text = text[start:end].strip()
    elif "```" in text:
        start = text.index("```") + 3
        end = text.index("```", start)
        text = text[start:end].strip()
    return json.loads(text)


def generate_brief(
    job_description: str,
    company_name: str,
    company_location: str,
    company_url: str,
    resume_text: Optional[str],
    company_research: dict,
    shared_context: Optional[dict] = None,
) -> dict:
    # Space out from the preceding web research API call to avoid per-minute rate limits
    time.sleep(2)

    client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])

    # Truncate inputs to stay within token rate limits; most relevant experience is near the top
    resume = get_resume(resume_text)[:2000]
    job_description = job_description[:3000]

    company_research_str = json.dumps(company_research, indent=2)

    prompt = BRIEF_PROMPT.format(
        company_research=company_research_str,
        job_description=job_description,
        resume=resume,
    )

    if shared_context and (shared_context.get("key_strengths") or shared_context.get("key_gaps")):
        strengths_str = ", ".join(shared_context.get("key_strengths", []))
        gaps_str = ", ".join(shared_context.get("key_gaps", []))
        prompt += f"\n\nFor consistency with the fit analysis, the candidate's key strengths are {strengths_str} and key gaps are {gaps_str}. Ensure interview questions and talking points reflect this assessment."

    logger.info("Generating brief for: %s", company_name)
    last_error = None

    for attempt in range(3):
        try:
            response = client.messages.create(
                model="claude-haiku-4-5-20251001",
                max_tokens=4096,
                messages=[{"role": "user", "content": prompt}],
            )
            data = _extract_json(response.content[0].text)

            assert "company_context" in data
            ctx = data["company_context"]
            assert all(k in ctx for k in ("what_they_do", "stage_and_size", "recent_news", "culture_signals"))
            assert data.get("fit_summary")
            assert isinstance(data.get("strengths"), list) and len(data["strengths"]) >= 1
            assert isinstance(data.get("gaps"), list) and len(data["gaps"]) >= 1
            for g in data["gaps"]:
                assert "gap" in g and "gap_type" in g and "coaching_tip" in g
            assert isinstance(data.get("resume_tips"), list) and len(data["resume_tips"]) == 3
            assert isinstance(data.get("interview_questions"), list) and len(data["interview_questions"]) == 6
            assert isinstance(data.get("questions_to_ask"), list) and len(data["questions_to_ask"]) == 4
            for q in data["interview_questions"]:
                assert "question" in q and "rationale" in q
                assert isinstance(q.get("talking_points"), list) and len(q["talking_points"]) >= 2

            return data
        except anthropic.RateLimitError as exc:
            last_error = exc
            if attempt < 2:
                logger.warning("Rate limit hit, waiting 60 seconds before retry")
                time.sleep(60)
            else:
                logger.error("Rate limit hit on final attempt, giving up")
        except Exception as exc:
            last_error = exc
            logger.error("Brief generation attempt %d failed: %s", attempt + 1, exc)

    raise RuntimeError(f"Brief generation failed after 3 attempts: {last_error}")
