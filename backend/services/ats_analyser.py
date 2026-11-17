import os
import json
import logging
from typing import Optional

from services import llm

logger = logging.getLogger(__name__)

FIT_SCORE_PROMPT = """You are an experienced recruiter and hiring manager evaluating a candidate's fit for a role.

<job_description>
{job_description}
</job_description>

<resume>
{resume}
</resume>

Before scoring, reason through the following steps in order:
1. List every qualification the job description explicitly marks as required or mandatory.
2. For each required qualification, note whether the resume clearly demonstrates it, partially demonstrates it, or lacks it entirely.
3. Assess the overall match: consider skills alignment (tools, methodologies, domain knowledge), experience level and type, industry relevance, and any notable gaps or risks.
4. Only after completing steps 1-3, assign a score.

Return a JSON object with exactly this structure:
{{
  "fit_score": <integer 0-100>,
  "verdict": <"strong fit" | "moderate fit" | "weak fit">,
  "summary": "<2-3 sentences giving an honest overall read on the match>",
  "top_reasons": ["<specific reason 1>", "<specific reason 2>", "<specific reason 3>"],
  "gaps": [
    {{
      "gap": "<specific gap or risk area>",
      "gap_type": "<missing_experience | keyword_mismatch | seniority_signal>",
      "coaching_tip": "<2 sentences max. Reference the exact resume section and JD requirement. For keyword_mismatch: name the resume phrase and the JD phrase it should map to. For missing_experience: state whether the gap is critical and what the resume is missing relative to the JD requirement. For seniority_signal: name the specific bullet where ownership language is weak and how to reframe it.>"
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
  "recommendation": "<one direct sentence on whether and how confidently to apply>"
}}

Scoring guide: 70-100 = strong fit, 40-69 = moderate fit, 0-39 = weak fit.

Scoring calibration - apply these rules strictly:
- Score as a real recruiter would: critically and without generosity. Most candidates are not strong fits.
- A score of 70 or above means the candidate is genuinely competitive and likely to pass a recruiter screen - not merely thematically related to the role.
- Weight years of experience lightly. Minor gaps (1-2 years) should not significantly lower the score unless experience is explicitly a hard requirement.
- Hard-penalise missing mandatory qualifications. If the job description lists something as required and the resume lacks it, apply a meaningful score deduction.
- Scores below 50 should be common for weak matches. Do not cluster scores in the 55-70 range to soften the assessment - use the full scale.

Scoring anchors for calibration:
- A candidate with 80% of required skills, relevant industry experience, and matching seniority level = 75-85
- A candidate with 60% of required skills, adjacent industry experience, and one level below seniority = 50-65
- A candidate with 40% of required skills, unrelated industry, and significant seniority gap = 25-40
Apply these anchors consistently. Scores for the same resume and JD should not vary by more than 5 points across runs.

gaps: exactly 3 objects, each with gap (specific and honest), gap_type (one of missing_experience, keyword_mismatch, seniority_signal), and coaching_tip (2 sentences max referencing exact resume section and JD requirement — never generic).

Be honest and specific. Generic praise is not useful.
Return only valid JSON. No markdown fences, no extra text."""


ATS_PROMPT = """You are an ATS (Applicant Tracking System) specialist helping a candidate align their resume language with a job description.

<job_description>
{job_description}
</job_description>

<resume>
{resume}
</resume>

Your task is to find places where the candidate's resume uses different terminology from the job description to describe the same activity or experience. Every suggested swap must be a pure language change — the before and after must describe the exact same thing the candidate has already done.

Validation gate — apply this check before including any swap:
1. Read the AFTER phrase (the JD language).
2. Find explicit evidence in the resume that the candidate has performed exactly this activity.
3. If you cannot find clear evidence, skip the swap entirely. Do not include it.
4. If the AFTER phrase describes something the candidate has not done, it is fabrication — exclude it with no exceptions.

Rules you must follow:
- A swap is only valid if the before and after describe the exact same activity or experience
- Never suggest adding skills, tools, or responsibilities not demonstrated in the resume
- Return only swaps that pass the validation gate — never pad with questionable ones
- If only 2 honest swaps exist in a category, return 2. Do not force more.
- Keep each reason to one sentence maximum

Scan the job description section by section — requirements, responsibilities, qualifications, nice-to-haves, and any other sections present — before identifying swaps. Do not stop after scanning one section.

Group every swap into exactly one of these four categories:
- skills: hard skills, competencies, or methodologies
- tools: software, platforms, frameworks, or technologies
- responsibilities: duties, ownership areas, or deliverables
- seniority_signals: language indicating level, leadership, or scope

Also identify up to 4 resume bullets that would benefit from a full rewrite using JD language. A rewrite is valid only when:
- The original bullet describes genuine experience the candidate has
- The rewritten version is clearly stronger for this specific JD, not just different
- The same facts and achievements are preserved — nothing fabricated or added
- The tone and voice of the original are maintained

Return a JSON object with exactly this structure:
{{
  "swaps": {{
    "skills": [
      {{
        "your_phrase": "<exact phrase currently on resume>",
        "jd_phrase": "<equivalent phrase from the JD>",
        "reason": "<one sentence explaining why this swap helps with ATS matching>",
        "resume_evidence": "<short phrase quoting or paraphrasing the specific resume text that confirms the candidate has done this>"
      }}
    ],
    "tools": [],
    "responsibilities": [],
    "seniority_signals": []
  }},
  "resume_rewrites": [
    {{
      "original_bullet": "<exact bullet or sentence from the resume>",
      "rewritten_bullet": "<improved version using JD language, same experience, same tone>",
      "reason": "<one sentence explaining what changed and why it helps for this JD>"
    }}
  ],
  "important_note": "These suggestions only surface language differences for experience you already have. Nothing has been fabricated or added."
}}

Omit a category key entirely if it has no swaps. Omit resume_rewrites entirely if no bullets meet the bar. Return only valid JSON. No markdown fences, no extra text."""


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
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        # Fall back to extracting the outermost {...} block
        first = text.find("{")
        last = text.rfind("}")
        if first != -1 and last != -1 and last > first:
            return json.loads(text[first:last + 1])
        raise


FIT_MODEL = "claude-sonnet-4-6"
TAILOR_MODEL = "claude-sonnet-4-6"


def build_fit_request(job_description: str, resume: str) -> dict:
    prompt = FIT_SCORE_PROMPT.format(job_description=job_description, resume=resume)
    return {
        "model": FIT_MODEL,
        "max_tokens": 1024,
        "temperature": 0.3,
        "messages": [{"role": "user", "content": prompt}],
    }


def parse_fit(message) -> dict:
    data = _extract_json(llm.text_of(message))

    assert isinstance(data["fit_score"], int), "fit_score must be int"
    assert 0 <= data["fit_score"] <= 100, "fit_score out of range"
    assert data["verdict"] in ("strong fit", "moderate fit", "weak fit"), "invalid verdict"
    assert isinstance(data["top_reasons"], list) and len(data["top_reasons"]) == 3
    assert data.get("summary")
    assert data.get("recommendation")
    assert isinstance(data.get("gaps"), list) and len(data["gaps"]) >= 1
    for g in data["gaps"]:
        assert "gap" in g and "gap_type" in g and "coaching_tip" in g
    return data


def analyse_fit(job_description: str, resume: str) -> dict:
    params = build_fit_request(job_description, resume)

    logger.info("Starting fit score analysis")
    last_error = None

    for attempt in range(3):
        try:
            response = llm.create_message("fit", params, attempt=attempt)
            return parse_fit(response)
        except llm.LLMControlFlow:
            raise
        except Exception as exc:
            last_error = exc
            logger.error("Fit score attempt %d failed: %s", attempt + 1, exc)

    raise RuntimeError(f"Fit score failed after 3 attempts: {last_error}")


def build_tailor_request(job_description: str, resume: str, shared_context: Optional[dict] = None) -> dict:
    prompt = ATS_PROMPT.format(job_description=job_description, resume=resume)

    if shared_context and shared_context.get("key_gaps"):
        gaps_str = ", ".join(shared_context["key_gaps"])
        prompt += f"\n\nFor consistency, the fit analysis identified these key gaps: {gaps_str}. Prioritise keyword swaps that address these gaps specifically."
    return {
        "model": TAILOR_MODEL,
        "max_tokens": 6000,
        "messages": [{"role": "user", "content": prompt}],
    }


def parse_tailor(message) -> dict:
    data = _extract_json(llm.text_of(message))

    assert "swaps" in data, "missing swaps key"
    swaps = data["swaps"]
    assert isinstance(swaps, dict) and len(swaps) >= 1, "swaps must be a non-empty object"
    for category, items in swaps.items():
        assert isinstance(items, list), f"swaps.{category} must be a list"
        for swap in items:
            assert "your_phrase" in swap and "jd_phrase" in swap and "reason" in swap and "resume_evidence" in swap, \
                f"swap in {category} missing required fields"
    rewrites = data.get("resume_rewrites", [])
    assert isinstance(rewrites, list), "resume_rewrites must be a list"
    for rw in rewrites:
        assert "original_bullet" in rw and "rewritten_bullet" in rw and "reason" in rw, \
            "rewrite missing required fields"
    return data


def analyse_ats(job_description: str, resume: str, shared_context: Optional[dict] = None) -> dict:
    params = build_tailor_request(job_description, resume, shared_context)

    logger.info("Starting ATS analysis")
    last_error = None

    for attempt in range(3):
        raw = ""
        try:
            response = llm.create_message("tailor", params, attempt=attempt,
                                          alias={"step": "tailor", "jd": job_description, "resume": resume})
            raw = llm.text_of(response)
            return parse_tailor(response)
        except llm.LLMControlFlow:
            raise
        except Exception as exc:
            last_error = exc
            logger.error("ATS analysis attempt %d failed: %s | raw response: %s", attempt + 1, exc, raw[:500])

    raise RuntimeError(f"ATS analysis failed after 3 attempts: {last_error}")
