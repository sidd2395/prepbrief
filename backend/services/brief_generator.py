import json
import logging
import time
from typing import Optional

import anthropic

from services import grounding, llm

logger = logging.getLogger(__name__)

BRIEF_MODEL = "claude-haiku-4-5-20251001"
# The full brief is long; 4096 tokens cut it off mid-JSON (the "substring not found" failures).
BRIEF_MAX_TOKENS = 8000
FULL_ATTEMPTS = 2

BRIEF_SYSTEM = """You are a senior career coach preparing a candidate for an interview. You will get company research, the job post and the candidate's full resume. Write an interview prep brief addressed to the candidate as "you".

Sections:
- company_context: what_they_do (2-3 specific sentences), stage_and_size (funding, team size, traction), recent_news (2-3 developments, or say plainly that none were found), culture_signals (2-3 sentences). Use only the research and the job post; if something isn't known, say so instead of guessing.
- interview_format: one paragraph based only on signals in the job post and research: likely rounds, behavioural/case/technical, and one specific thing to prepare. Leave out anything with no signal. It describes their process, so don't assume what you have or haven't done (never "the product you shipped").
- interview_questions: 6 likely questions. Each has a one-sentence rationale and 2-3 talking_points. Every talking point is about your own background and must quote resume_line: the one line of the resume it draws on, copied exactly, character for character.
- hard_questions: 3 tough questions about real gaps or risks in your background for this job post. how_to_answer: acknowledge the gap honestly, then point to the closest real experience, and quote that experience's resume_line exactly.
- questions_to_ask: 4 questions that show knowledge of this company and role.
- culture_signals: 3 items: a value or working-style signal from the job post or research, evidence from your resume that matches it, and the resume_line it comes from.

Accuracy rules (strict):
- Everything you say about the candidate must come from the resume line you quote. Do not raise seniority or ownership (assisted, contributed, supported and mentored stay as they are; junior stays junior), do not add or change numbers, do not widen scope, and do not move experience into another industry, regulator or audience (for example, health regulators are not financial regulators, and internal reviews are not customer meetings).
- Never use the company's or job post's numbers as if they were the candidate's. Work out tenure from the dates on the resume.
- Before saying the resume doesn't show something, check every role in the resume.
- Write in plain English. Say "job post", not "JD". Spell out abbreviations."""

_SOURCED_TEXT = {"type": "object", "properties": {"text": {"type": "string"}, "resume_line": {"type": "string"}},
                 "required": ["text", "resume_line"], "additionalProperties": False}
BRIEF_SCHEMA = {
    "type": "object",
    "properties": {
        "company_context": {"type": "object", "properties": {
            "what_they_do": {"type": "string"}, "stage_and_size": {"type": "string"},
            "recent_news": {"type": "string"}, "culture_signals": {"type": "string"}},
            "required": ["what_they_do", "stage_and_size", "recent_news", "culture_signals"], "additionalProperties": False},
        "interview_format": {"type": "string"},
        "interview_questions": {"type": "array", "items": {"type": "object", "properties": {
            "question": {"type": "string"}, "rationale": {"type": "string"},
            "talking_points": {"type": "array", "items": _SOURCED_TEXT}},
            "required": ["question", "rationale", "talking_points"], "additionalProperties": False}},
        "hard_questions": {"type": "array", "items": {"type": "object", "properties": {
            "question": {"type": "string"}, "why_they_ask": {"type": "string"},
            "how_to_answer": {"type": "string"}, "resume_line": {"type": "string"}},
            "required": ["question", "why_they_ask", "how_to_answer", "resume_line"], "additionalProperties": False}},
        "questions_to_ask": {"type": "array", "items": {"type": "string"}},
        "culture_signals": {"type": "array", "items": {"type": "object", "properties": {
            "signal": {"type": "string"}, "evidence": {"type": "string"}, "resume_line": {"type": "string"}},
            "required": ["signal", "evidence", "resume_line"], "additionalProperties": False}},
    },
    "required": ["company_context", "interview_format", "interview_questions", "hard_questions", "questions_to_ask", "culture_signals"],
    "additionalProperties": False,
}

FALLBACK_SYSTEM = """You are a career coach. The full interview brief could not be produced, so write a short one from the job post and company research only. Do not say anything about the candidate's background. Address the reader as "you". Say "job post", not "JD". Plain English.
- interview_format: one paragraph on what the job post signals about the interview.
- interview_questions: 5 likely questions, each with a one-sentence rationale.
- questions_to_ask: 3 questions to ask them."""
FALLBACK_SCHEMA = {
    "type": "object",
    "properties": {
        "interview_format": {"type": "string"},
        "interview_questions": {"type": "array", "items": {"type": "object", "properties": {
            "question": {"type": "string"}, "rationale": {"type": "string"}},
            "required": ["question", "rationale"], "additionalProperties": False}},
        "questions_to_ask": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["interview_format", "interview_questions", "questions_to_ask"], "additionalProperties": False,
}

NO_SOURCE_ANSWER = ("We removed the suggested answer because we couldn't tie it to a line in your resume. Answer from "
                    "your own experience: name what you have done that comes closest, then how you would close the gap.")


NO_FORMAT = ("We couldn't describe the interview format without guessing about your background. Check the job post "
             "and the company's careers page, or ask the recruiter how many rounds to expect and what each covers.")


def _system(text: str) -> list:
    return [{"type": "text", "text": text, "cache_control": {"type": "ephemeral"}}]


def _research_block(company_research: dict) -> str:
    return "<company_research>\n" + json.dumps(company_research, indent=2, ensure_ascii=False) + "\n</company_research>"


def build_brief_request(
    job_description: str,
    resume: str,
    company_research: dict,
    shared_context: Optional[dict] = None,
) -> dict:
    # The whole resume is sent: cutting it at 2,000 characters hid later roles from the brief.
    user = (_research_block(company_research) + f"\n\n<job_post>\n{job_description[:8000]}\n</job_post>\n\n<resume>\n{resume}\n</resume>")
    if shared_context and (shared_context.get("key_strengths") or shared_context.get("key_gaps")):
        user += ("\n\nThe fit check found these strengths: " + "; ".join(shared_context.get("key_strengths", []))
                 + ". And these gaps: " + "; ".join(shared_context.get("key_gaps", []))
                 + ". Use the gaps for hard_questions. Talking points still have to come from resume lines.")
    return {
        "model": BRIEF_MODEL,
        "max_tokens": BRIEF_MAX_TOKENS,
        "system": _system(BRIEF_SYSTEM),
        "messages": [{"role": "user", "content": user}],
        "output_config": {"format": {"type": "json_schema", "schema": BRIEF_SCHEMA}},
    }


def parse_brief(message) -> dict:
    if message.stop_reason == "max_tokens":
        raise ValueError("brief reply was cut off (max_tokens)")
    data = json.loads(llm.text_of(message))
    assert len(data["interview_questions"]) >= 3, "too few interview questions"
    for q in data["interview_questions"]:
        assert q["question"] and isinstance(q["talking_points"], list)
    assert len(data["hard_questions"]) >= 1, "no hard questions"
    assert len(data["questions_to_ask"]) >= 2, "too few questions to ask"
    return data


def ground_brief(data: dict, resume: str) -> dict:
    """Check every resume fact in the brief against its quoted resume line. Over-reaching text is toned down
    to what the line supports (and re-checked); what can't be made true is removed."""
    checks, unsourced = [], 0

    def add(kind, ref, text, cited):
        nonlocal unsourced
        src = grounding.find_source_line(cited or "", resume)
        if not src or grounding.adds_numbers(text, src):
            unsourced += 1
            return False
        checks.append({"id": len(checks), "kind": kind, "ref": ref, "claim": text, "source": src})
        return True

    for qi, q in enumerate(data["interview_questions"]):
        for ti, tp in enumerate(q["talking_points"]):
            add("tp", (qi, ti), tp["text"], tp["resume_line"])
    no_source_how = set()
    for hi, h in enumerate(data["hard_questions"]):
        if add("how", hi, h["how_to_answer"], h["resume_line"]):
            add("hq", hi, h["question"], h["resume_line"])
        else:
            no_source_how.add(hi)
    for ci, c in enumerate(data["culture_signals"]):
        add("culture", ci, c["evidence"], c["resume_line"])
    # Text without a resume line must not say anything about the candidate's experience
    checks.append({"id": len(checks), "kind": "format", "ref": 0, "claim": data["interview_format"], "source": "NONE"})

    res = grounding.check([{"id": c["id"], "claim": c["claim"], "source": c["source"]} for c in checks], step="brief_verify")
    final = {(c["kind"], c["ref"]): res[c["id"]] for c in checks}
    count = lambda st: sum(1 for k, v in final.items() if v["status"] == st and k[0] != "format")  # noqa: E731
    unsupported, adjusted = count("removed"), count("fixed")

    def text(kind, ref):
        r = final.get((kind, ref))
        return r["text"] if r and r["status"] != "removed" else None

    questions = []
    for qi, q in enumerate(data["interview_questions"]):
        tps = [t for ti in range(len(q["talking_points"])) if (t := text("tp", (qi, ti)))]
        questions.append({"question": q["question"], "rationale": q["rationale"], "talking_points": tps})
    hard = []
    for hi, h in enumerate(data["hard_questions"]):
        if hi in no_source_how:
            hard.append({"question": h["question"], "why_they_ask": h["why_they_ask"], "how_to_answer": NO_SOURCE_ANSWER})
            continue
        question = text("hq", hi)
        if question is None:
            continue  # the question itself misstates the resume
        hard.append({"question": question, "why_they_ask": h["why_they_ask"],
                     "how_to_answer": text("how", hi) or NO_SOURCE_ANSWER})
    culture = [f'{c["signal"]}: {t}' for ci, c in enumerate(data["culture_signals"]) if (t := text("culture", ci))]
    interview_format = text("format", 0) or NO_FORMAT
    changed = grounding.change_note(adjusted, unsourced + unsupported, noun="item")
    tail = (" " + changed) if changed else " Nothing went beyond what your resume says."
    return {
        "company_context": data["company_context"],
        "interview_format": interview_format,
        "interview_questions": questions,
        "hard_questions": hard,
        "questions_to_ask": data["questions_to_ask"],
        "culture_signals": culture,
        "grounding": {"checked": len(checks) - 1 + unsourced, "adjusted": adjusted, "removed_unsourced": unsourced,
                      "removed_unsupported": unsupported,
                      "note": "Every talking point and suggested answer is checked against a line in your resume." + tail},
        "fallback": False,
    }


def build_fallback_request(job_description: str, company_research: dict) -> dict:
    return {
        "model": BRIEF_MODEL,
        "max_tokens": 3000,
        "system": _system(FALLBACK_SYSTEM),
        "messages": [{"role": "user", "content": _research_block(company_research) + f"\n\n<job_post>\n{job_description[:8000]}\n</job_post>"}],
        "output_config": {"format": {"type": "json_schema", "schema": FALLBACK_SCHEMA}},
    }


def fallback_brief(job_description: str, company_research: dict, reason: str) -> dict:
    """A shorter brief from the job post alone: no claims about the candidate, so nothing to verify."""
    params = build_fallback_request(job_description, company_research)
    last = None
    for attempt in range(2):
        try:
            msg = llm.create_message("brief_fallback", params, attempt=attempt)
            if msg.stop_reason == "max_tokens":
                raise ValueError("fallback brief cut off")
            d = json.loads(llm.text_of(msg))
            ctx = {k: company_research.get(k) or "Not found." for k in ("what_they_do", "stage_and_size", "recent_news", "culture_signals")}
            return {
                "company_context": ctx,
                "interview_format": d["interview_format"],
                "interview_questions": [{**q, "talking_points": []} for q in d["interview_questions"]],
                "hard_questions": [],
                "questions_to_ask": d["questions_to_ask"],
                "culture_signals": [],
                "fallback": True,
                "fallback_reason": reason,
                "grounding": {"checked": 0, "removed_unsourced": 0, "removed_unsupported": 0,
                              "note": "This short brief is built from the job post only, so it says nothing about your resume."},
            }
        except llm.LLMControlFlow:
            raise
        except Exception as exc:  # noqa: BLE001
            last = exc
            logger.error("Fallback brief attempt %d failed: %s", attempt + 1, exc)
    raise RuntimeError(f"Brief and fallback brief both failed: {last}")


def generate_brief(
    job_description: str,
    company_name: str,
    company_location: str,
    company_url: str,
    resume: str,
    company_research: dict,
    shared_context: Optional[dict] = None,
) -> dict:
    params = build_brief_request(job_description, resume, company_research, shared_context)
    logger.info("Generating brief for: %s", company_name)
    last_error = None
    parsed = None

    for attempt in range(FULL_ATTEMPTS):
        try:
            response = llm.create_message("brief", params, attempt=attempt,
                                          alias={"step": "brief", "jd": job_description, "resume": resume, "company": company_name})
            parsed = parse_brief(response)
            break
        except llm.LLMControlFlow:
            raise
        except anthropic.RateLimitError as exc:
            last_error = exc
            if attempt < FULL_ATTEMPTS - 1:
                logger.warning("Rate limit hit, waiting 30 seconds before retry")
                time.sleep(30)
        except Exception as exc:
            last_error = exc
            logger.error("Brief generation attempt %d failed: %s", attempt + 1, exc)

    if parsed is not None:
        # Checked once, outside the retry loop: a failed check falls back instead of paying for a new brief.
        try:
            result = ground_brief(parsed, resume)
            result["company_context"]["news_recency"] = company_research.get("news_recency", "unknown")
            return result
        except llm.LLMControlFlow:
            raise
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            logger.error("Brief check failed: %s", exc)

    logger.warning("Full brief failed (%s); building the job-post-only brief", last_error)
    result = fallback_brief(job_description, company_research, reason=type(last_error).__name__)
    result["company_context"]["news_recency"] = company_research.get("news_recency", "unknown")
    return result
