import json
import logging
import re
from typing import Optional

from services import grounding, llm

logger = logging.getLogger(__name__)

FIT_MODEL = "claude-sonnet-4-6"
TAILOR_MODEL = "claude-sonnet-4-6"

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


TAILOR_SYSTEM = """You help a candidate word their resume in the language of one specific job post, without changing what they did. Many companies filter resumes with software (applicant tracking systems) that looks for the job post's exact phrases, so the same experience described in the job post's words is easier to find.

You will get the job post and the resume. Find places where a resume line describes something the candidate has done in different words from the job post, and suggest the job post's words instead.

Rules (strict):
- Every suggestion must include resume_line: the one full line from the resume it is based on, copied exactly, character for character. If you can't point to a single line, don't make the suggestion.
- your_phrase must be an exact part of resume_line. job_post_phrase is the job post's wording for that same thing.
- The new wording must describe exactly what the line already describes. Do not raise seniority or ownership (assisted, contributed, supported, helped and mentored stay as they are; junior stays junior), do not add or change numbers, do not widen scope, and do not add industries, regulators, audiences, tools, employers or results the line doesn't mention.
- If the job post asks for something the resume doesn't show, leave it out. Gaps are covered elsewhere.
- Fewer honest suggestions are better than many. Returning none is fine.
- Reasons: one plain-English sentence to the candidate ("you"). Say "job post", not "JD". Spell out abbreviations.

swaps: each has a category: "skills" (skills and methods), "tools" (software and platforms), "responsibilities" (duties and deliverables) or "seniority" (wording that shows the level the line already supports, never more).
rewrites: up to 4 resume lines that would read better for this job post. Keep every fact, number and level; change only wording and order."""

TAILOR_SCHEMA = {
    "type": "object",
    "properties": {
        "swaps": {"type": "array", "items": {
            "type": "object",
            "properties": {
                "category": {"type": "string", "enum": ["skills", "tools", "responsibilities", "seniority"]},
                "resume_line": {"type": "string"},
                "your_phrase": {"type": "string"},
                "job_post_phrase": {"type": "string"},
                "reason": {"type": "string"},
            },
            "required": ["category", "resume_line", "your_phrase", "job_post_phrase", "reason"],
            "additionalProperties": False}},
        "rewrites": {"type": "array", "items": {
            "type": "object",
            "properties": {"resume_line": {"type": "string"}, "rewritten": {"type": "string"}, "reason": {"type": "string"}},
            "required": ["resume_line", "rewritten", "reason"],
            "additionalProperties": False}},
    },
    "required": ["swaps", "rewrites"],
    "additionalProperties": False,
}

CATEGORY_KEYS = {"skills": "skills", "tools": "tools", "responsibilities": "responsibilities", "seniority": "seniority_signals"}


def _extract_json(text: str) -> dict:
    text = text.strip()
    if "```" in text:
        start = text.index("```") + 3
        if text[start:start + 4] == "json":
            start += 4
        end = text.find("```", start)
        text = text[start:end if end != -1 else len(text)].strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        first, last = text.find("{"), text.rfind("}")
        if first != -1 and last > first:
            return json.loads(text[first:last + 1])
        raise


def _user_turn(job_description: str, resume: str, extra: str = "") -> str:
    return f"<job_post>\n{job_description}\n</job_post>\n\n<resume>\n{resume}\n</resume>{extra}"


def _system(text: str) -> list:
    return [{"type": "text", "text": text, "cache_control": {"type": "ephemeral"}}]


def build_fit_request(job_description: str, resume: str) -> dict:
    prompt = FIT_SCORE_PROMPT.format(job_description=job_description, resume=resume)
    return {
        "model": FIT_MODEL,
        "max_tokens": 1024,
        "temperature": 0.3,
        "messages": [{"role": "user", "content": prompt}],
    }


def parse_fit(message) -> dict:
    if message.stop_reason == "max_tokens":
        raise ValueError("fit reply was cut off (max_tokens)")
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
    extra = ""
    if shared_context and shared_context.get("key_gaps"):
        gaps_str = "; ".join(shared_context["key_gaps"])
        extra = (f"\n\nThe fit check found these gaps: {gaps_str}. Only suggest wording for one of them if a resume line "
                 "already shows that experience. Never suggest wording that covers a gap the resume doesn't show.")
    return {
        "model": TAILOR_MODEL,
        "max_tokens": 8000,
        "system": _system(TAILOR_SYSTEM),
        "messages": [{"role": "user", "content": _user_turn(job_description, resume, extra)}],
        "output_config": {"format": {"type": "json_schema", "schema": TAILOR_SCHEMA}},
    }


def parse_tailor(message) -> dict:
    if message.stop_reason == "max_tokens":
        raise ValueError("tailor reply was cut off (max_tokens)")
    data = json.loads(llm.text_of(message))
    assert isinstance(data.get("swaps"), list) and isinstance(data.get("rewrites"), list)
    return data


def _note(shown: int, unsourced: int, unsupported: int) -> str:
    removed = unsourced + unsupported
    lead = "Every suggestion is checked against a line in your resume."
    if not removed:
        tail = " None went beyond what your resume says." if shown else " Nothing passed the check for this job post, so there is nothing to change."
    else:
        tail = f" {removed} suggestion{'s were' if removed != 1 else ' was'} removed because {'they' if removed != 1 else 'it'} went beyond what your resume says"
        if unsourced:
            tail += f" ({unsourced} couldn't be matched to a line in your resume)"
        tail += "."
    return lead + tail + " Still read each one: only use wording that is true for you."


def ground_tailor(data: dict, resume: str) -> dict:
    """Keep only suggestions that cite a real resume line and that a verifier says the line supports."""
    candidates, unsourced, unsupported = [], 0, 0
    for s in data.get("swaps", []):
        src = grounding.find_source_line(s.get("resume_line", ""), resume)
        phrase = (s.get("your_phrase") or "").strip()
        if not src or not grounding.contains_phrase(src, phrase):
            unsourced += 1
            continue
        new = (s.get("job_post_phrase") or "").strip()
        if not new or grounding.adds_numbers(new, src) or grounding.model_flagged_unvalidated(s.get("reason", "")):
            unsupported += 1
            continue
        m = re.search(r"(?<!\w)" + re.escape(phrase) + r"(?!\w)", src, re.I)
        claim = src[:m.start()] + new + src[m.end():] if m else f"{src} (with '{phrase}' worded as '{new}')"
        candidates.append({"kind": "swap", "src": src, "claim": claim, "item": s})
    for r in data.get("rewrites", []):
        src = grounding.find_source_line(r.get("resume_line", ""), resume)
        if not src:
            unsourced += 1
            continue
        new = (r.get("rewritten") or "").strip()
        if not new or grounding.adds_numbers(new, src) or grounding.model_flagged_unvalidated(r.get("reason", "")):
            unsupported += 1
            continue
        candidates.append({"kind": "rewrite", "src": src, "claim": new, "item": r})

    verdicts = grounding.verify([{"id": i, "claim": c["claim"], "source": c["src"]} for i, c in enumerate(candidates)],
                                step="tailor_verify")
    swaps = {"skills": [], "tools": [], "responsibilities": [], "seniority_signals": []}
    rewrites = []
    for i, c in enumerate(candidates):
        if not verdicts[i]["supported"]:
            unsupported += 1
            continue
        it = c["item"]
        if c["kind"] == "swap":
            swaps[CATEGORY_KEYS.get(it["category"], "skills")].append({
                "your_phrase": it["your_phrase"], "jd_phrase": it["job_post_phrase"], "reason": it["reason"],
                "resume_evidence": c["src"]})
        else:
            rewrites.append({"original_bullet": c["src"], "rewritten_bullet": it["rewritten"], "reason": it["reason"]})
    shown = sum(len(v) for v in swaps.values()) + len(rewrites)
    return {
        "swaps": swaps,
        "resume_rewrites": rewrites,
        "important_note": _note(shown, unsourced, unsupported),
        "grounding": {"checked": len(data.get("swaps", [])) + len(data.get("rewrites", [])), "shown": shown,
                      "removed_unsourced": unsourced, "removed_unsupported": unsupported},
    }


def analyse_ats(job_description: str, resume: str, shared_context: Optional[dict] = None) -> dict:
    params = build_tailor_request(job_description, resume, shared_context)

    logger.info("Starting ATS analysis")
    last_error = None
    raw = None

    for attempt in range(3):
        try:
            response = llm.create_message("tailor", params, attempt=attempt,
                                          alias={"step": "tailor", "jd": job_description, "resume": resume})
            raw = parse_tailor(response)
            break
        except llm.LLMControlFlow:
            raise
        except Exception as exc:
            last_error = exc
            logger.error("ATS analysis attempt %d failed: %s", attempt + 1, exc)
    if raw is None:
        raise RuntimeError(f"ATS analysis failed after 3 attempts: {last_error}")
    # Grounding runs outside the retry loop: if verification can't run, fail closed (show nothing unchecked).
    return ground_tailor(raw, resume)
