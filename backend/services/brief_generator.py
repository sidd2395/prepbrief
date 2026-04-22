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
  "interview_format": "<One paragraph. Based only on signals in the JD and company research — not assumptions. Cover: likely number of rounds, whether to expect behavioural, case study, or technical questions, and one specific thing to prepare given this company's stage and context. If the JD or research gives no signals on a dimension, omit it rather than guess.>",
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
  "hard_questions": [
    {{
      "question": "<a tough question the interviewer is likely to ask based on a gap or risk in the candidate's background relative to this JD>",
      "why_they_ask": "<one sentence on what concern or signal they are probing for>",
      "how_to_answer": "<specific guidance on how to address this question using actual experience from the resume — acknowledge the gap honestly, then redirect to the most relevant genuine strength or adjacent experience. Name the specific resume section or role to draw from. Never say 'highlight your experience' or 'be honest about your limitations' without specifics.>"
    }},
    {{
      "question": "...",
      "why_they_ask": "...",
      "how_to_answer": "..."
    }},
    {{
      "question": "...",
      "why_they_ask": "...",
      "how_to_answer": "..."
    }}
  ],
  "questions_to_ask": [
    "<smart question grounded in specific company research>",
    "<smart question grounded in the specific role and team context>",
    "<smart question about culture and how success is measured>",
    "<smart question that signals strategic thinking about the company's direction>"
  ],
  "culture_signals": [
    "<A specific value or working style signal from the JD or company research, followed by a concrete story or example from the resume that demonstrates alignment with it. Format: '[Signal observed]: [Resume evidence that maps to it]'>",
    "<same format>",
    "<same format>"
  ]
}}

Requirements:
- interview_format: one paragraph, grounded only in JD language and company research — no invented assumptions
- interview_questions: exactly 6 items, each with 2-3 talking_points drawn directly from the resume — each talking point must start with "In your work at [company]..." or "Your experience with [specific thing]..." and reference a real project name, metric, or phrase from the resume; never use generic phrases like "highlight your experience" or "discuss your background"
- hard_questions: exactly 3 items targeting real gaps or risks visible in the resume relative to this JD — each with a specific, honest how_to_answer grounded in actual resume content
- questions_to_ask: exactly 4 items, each demonstrating knowledge of this specific company
- culture_signals: exactly 3 items in the format "[Signal observed]: [Resume evidence]"
- Do not fabricate experience. All talking points and how_to_answer guidance must come from what is actually on the resume.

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
        prompt += f"\n\nFor consistency with the fit analysis, the candidate's key strengths are {strengths_str} and key gaps are {gaps_str}. Use the gaps to inform the hard_questions section and ensure talking points in interview_questions draw on the strengths."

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
            assert data.get("interview_format")
            assert isinstance(data.get("interview_questions"), list) and len(data["interview_questions"]) == 6
            for q in data["interview_questions"]:
                assert "question" in q and "rationale" in q
                assert isinstance(q.get("talking_points"), list) and len(q["talking_points"]) >= 2
            assert isinstance(data.get("hard_questions"), list) and len(data["hard_questions"]) == 3
            for h in data["hard_questions"]:
                assert "question" in h and "why_they_ask" in h and "how_to_answer" in h
            assert isinstance(data.get("questions_to_ask"), list) and len(data["questions_to_ask"]) == 4
            assert isinstance(data.get("culture_signals"), list) and len(data["culture_signals"]) == 3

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
