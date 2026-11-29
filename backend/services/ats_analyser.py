import json
import logging
import re
from typing import Optional

from services import grounding, llm

logger = logging.getLogger(__name__)

FIT_MODEL = "claude-sonnet-4-6"
TAILOR_MODEL = "claude-sonnet-4-6"

# Static instructions live in the system prompt (cached); the job post and resume go in the user turn.
FIT_SYSTEM = """You are an experienced recruiter and hiring manager judging how well a candidate fits a role. You will get a job post and the candidate's resume.

Before scoring, reason through these steps in order:
1. List every qualification the job post marks as required or mandatory.
2. For each one, note whether the resume clearly shows it, partly shows it, or doesn't show it.
3. Weigh the overall match: skills (tools, methods, domain knowledge), experience level and type, industry relevance, and any notable gaps or risks.
4. Only then assign a score.

Return a JSON object with exactly this structure:
{
  "fit_score": <integer 0-100>,
  "verdict": <"strong fit" | "moderate fit" | "weak fit">,
  "summary": "<2-3 sentences giving an honest overall read on the match, addressed to the candidate as 'you'>",
  "top_reasons": ["<specific reason 1>", "<specific reason 2>", "<specific reason 3>"],
  "gaps": [
    {
      "gap": "<specific gap or risk area>",
      "gap_type": "<missing_experience | keyword_mismatch | seniority_signal>",
      "coaching_tip": "<2 sentences max, addressed to 'you'. Name the resume section and the job post requirement. For keyword_mismatch: name your resume phrase and the job post phrase it maps to. For missing_experience: say whether the gap is critical and what is missing compared with the job post. For seniority_signal: name the bullet where ownership language is weaker than what it describes, and how to reword it without claiming more than you did.>"
    }
  ],
  "recommendation": "<one direct sentence to the candidate on whether, and how confidently, to apply>"
}

Scoring guide: 70-100 = strong fit, 40-69 = moderate fit, 0-39 = weak fit.

Calibration rules:
- Score critically, as a recruiter screening for this specific role would. Being thematically related to the role is not enough for 70+.
- 70 or above means you are genuinely competitive and likely to pass a recruiter screen.
- Weight years of experience lightly. A 1-2 year difference should not move the score much unless the job post makes it a hard requirement.
- Penalise missing mandatory qualifications clearly.
- Use the full scale. Do not cluster scores in the 55-70 range to soften a weak match.

Anchors:
- 80% of required skills, relevant industry, matching seniority = 75-85
- 60% of required skills, adjacent industry, one level below = 50-65
- 40% of required skills, unrelated industry, a large seniority gap = 25-40
Apply the anchors consistently: the same resume and job post should not vary by more than 5 points between runs.

gaps: exactly 3 objects.

Accuracy rules:
- Only state facts the resume states. Never merge two resume facts into one, and never invent or round numbers.
- Write to the candidate in the second person ("you", "your resume"), never "the candidate" or their name.
- Say "job post", not "JD". Spell out abbreviations.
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
    return {
        "model": FIT_MODEL,
        "max_tokens": 1500,
        "temperature": 0.3,
        "system": _system(FIT_SYSTEM),
        "messages": [{"role": "user", "content": _user_turn(job_description, resume)}],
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

    data = None
    for attempt in range(3):
        try:
            response = llm.create_message("fit", params, attempt=attempt)
            data = parse_fit(response)
            break
        except llm.LLMControlFlow:
            raise
        except Exception as exc:
            last_error = exc
            logger.error("Fit score attempt %d failed: %s", attempt + 1, exc)
    if data is None:
        raise RuntimeError(f"Fit score failed after 3 attempts: {last_error}")
    # Grounding runs outside the retry loop: if verification can't run, fail closed.
    return ground_fit(data, resume)


FIT_SUMMARY_FALLBACK = {
    "strong fit": "Your resume covers most of what this job post asks for.",
    "moderate fit": "Your resume covers part of what this job post asks for, with some clear gaps.",
    "weak fit": "Your resume shows little of what this job post asks for.",
}
FIT_RECOMMENDATION_FALLBACK = {
    "strong fit": "Apply, and use the gaps below to prepare.",
    "moderate fit": "Apply only if you can speak to the gaps below honestly.",
    "weak fit": "This job is probably not the right one to spend an application on.",
}
FIT_TIP_FALLBACK = ("Compare this part of the job post with your resume, and only describe it as experience if "
                    "you have done it.")
# A gap labelled as wording or level is only that if the resume already shows the experience.
_LABEL_CLAIM = ("Your resume already shows this experience, only in different words from the job post or at a "
                "lower-sounding level than the work it describes: {gap}")


def ground_fit(data: dict, resume: str) -> dict:
    """Check every statement Fit makes about the candidate against the whole resume. Over-reaching text is
    toned down (and re-checked); what can't be made true falls back to plain wording. Gap labels that say
    "wording" or "level" are relabelled as missing experience when the resume doesn't show the experience."""
    items = [("summary", None, data["summary"]), ("recommendation", None, data["recommendation"])]
    items += [("reason", i, r) for i, r in enumerate(data["top_reasons"])]
    items += [("tip", i, g["coaching_tip"]) for i, g in enumerate(data["gaps"])]
    items += [("label", i, _LABEL_CLAIM.format(gap=g["gap"])) for i, g in enumerate(data["gaps"])
              if g["gap_type"] in ("keyword_mismatch", "seniority_signal")]
    res = grounding.check([{"id": n, "claim": t, "source": "RESUME"} for n, (_, _, t) in enumerate(items)],
                          step="fit_verify", resume=resume)
    got = {(k, i): res[n] for n, (k, i, _) in enumerate(items)}

    def text(k, i=None):
        r = got[(k, i)]
        return r["text"] if r["status"] != "removed" else None

    verdict = data["verdict"]
    out = dict(data)
    out["summary"] = text("summary") or FIT_SUMMARY_FALLBACK[verdict]
    out["recommendation"] = text("recommendation") or FIT_RECOMMENDATION_FALLBACK[verdict]
    out["top_reasons"] = [t for i in range(len(data["top_reasons"])) if (t := text("reason", i))]
    gaps = []
    for i, g in enumerate(data["gaps"]):
        g = dict(g)
        g["coaching_tip"] = text("tip", i) or FIT_TIP_FALLBACK
        if ("label", i) in got and got[("label", i)]["status"] != "ok":
            g["gap_type"] = "missing_experience"
        gaps.append(g)
    out["gaps"] = gaps
    text_items = [v for (k, _), v in got.items() if k != "label"]
    out["grounding"] = {
        "checked": len(text_items),
        "adjusted": sum(1 for v in text_items if v["status"] == "fixed"),
        "removed_unsupported": sum(1 for v in text_items if v["status"] == "removed"),
        "relabelled": sum(1 for (k, _), v in got.items() if k == "label" and v["status"] != "ok"),
    }
    return out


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


def _note(shown: int, unsourced: int, unsupported: int, adjusted: int = 0) -> str:
    lead = "Every suggestion is checked against a line in your resume."
    changed = grounding.change_note(adjusted, unsourced + unsupported, unsourced=unsourced)
    if changed:
        tail = " " + changed
    elif shown:
        tail = " None went beyond what your resume says."
    else:
        tail = " Nothing passed the check for this job post, so there is nothing to change."
    return lead + tail + " Still read each one: only use wording that is true for you."


def _same_words(a: str, b: str) -> bool:
    return re.sub(r"\W+", "", a.lower()) == re.sub(r"\W+", "", b.lower())


REVERTED_REASON = "Toned down to what your resume says, it was the same as your original line, so there was nothing to change."
TONED_DOWN_REASON = "Toned down to match what this line says. The original suggestion claimed more than your resume shows."


def ground_tailor(data: dict, resume: str) -> dict:
    """Show only suggestions that cite a real resume line and that the line supports.
    Over-reaching ones are toned down to what the line supports (and re-checked) instead of deleted."""
    candidates, unsourced, unsupported = [], 0, 0
    removed_items = []
    for s in data.get("swaps", []):
        src = grounding.find_source_line(s.get("resume_line", ""), resume)
        phrase = (s.get("your_phrase") or "").strip()
        if not src or not grounding.contains_phrase(src, phrase):
            unsourced += 1
            continue
        new = (s.get("job_post_phrase") or "").strip()
        if not new or grounding.adds_numbers(new, src) or grounding.model_flagged_unvalidated(s.get("reason", "")):
            unsupported += 1
            removed_items.append({"resume_line": src, "reason": "It added something your resume line doesn't say."})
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
        if new and _same_words(new, src):
            continue  # only punctuation changed: nothing worth showing
        if not new or grounding.adds_numbers(new, src) or grounding.model_flagged_unvalidated(r.get("reason", "")):
            unsupported += 1
            removed_items.append({"resume_line": src, "reason": "It added something your resume line doesn't say."})
            continue
        candidates.append({"kind": "rewrite", "src": src, "claim": new, "item": r})

    results = grounding.check([{"id": i, "claim": c["claim"], "source": c["src"]} for i, c in enumerate(candidates)],
                              step="tailor_verify")
    swaps = {"skills": [], "tools": [], "responsibilities": [], "seniority_signals": []}
    rewrites, rewritten_lines, adjusted = [], set(), 0
    for i, c in enumerate(candidates):
        res, it = results[i], c["item"]
        if res["status"] == "removed":
            unsupported += 1
            removed_items.append({"resume_line": c["src"], "reason": res["issue"] or "It went beyond what this line says."})
            continue
        if c["kind"] == "swap" and res["status"] == "ok":
            swaps[CATEGORY_KEYS.get(it["category"], "skills")].append({
                "your_phrase": it["your_phrase"], "jd_phrase": it["job_post_phrase"], "reason": it["reason"],
                "resume_evidence": c["src"]})
            continue
        key = grounding._norm(c["src"])
        if _same_words(res["text"], c["src"]):
            # toning it down left the line as it already is: say so instead of dropping it silently
            unsupported += 1
            removed_items.append({"resume_line": c["src"], "reason": (f"{res['issue']} " if res.get("issue") else "") + REVERTED_REASON})
            continue
        if key in rewritten_lines:
            continue  # one rewrite per resume line
        rewritten_lines.add(key)
        fixed = res["status"] == "fixed"
        adjusted += fixed
        rewrites.append({"original_bullet": c["src"], "rewritten_bullet": res["text"],
                         # the model's reason explains wording that toning down took out, so it isn't reused
                         "reason": TONED_DOWN_REASON if fixed else it["reason"],
                         "adjusted": fixed})
    shown = sum(len(v) for v in swaps.values()) + len(rewrites)
    return {
        "swaps": swaps,
        "resume_rewrites": rewrites,
        "removed": removed_items,
        "important_note": _note(shown, unsourced, unsupported, adjusted),
        "grounding": {"checked": len(data.get("swaps", [])) + len(data.get("rewrites", [])), "shown": shown,
                      "adjusted": adjusted, "removed_unsourced": unsourced, "removed_unsupported": unsupported},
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
