"""Server-side grounding checks for anything shown to the user as a fact about their resume.

Two layers, applied to Tailor suggestions and to the resume facts used in Prep Brief:
1. Source check (free): every item must cite a line of the resume, and that line must exist in the
   resume text (exact or near-exact). Items that add numbers the source line doesn't have are dropped.
2. Verification (cheap Haiku pass): is the claim fully supported by its source line? No upgraded
   seniority, numbers, scope, industries, regulators or audiences. Unsupported items are dropped.
If verification can't run, nothing unchecked is shown (fail closed).
"""
import difflib
import json
import logging
import re
from typing import Dict, List, Optional

from services import llm

logger = logging.getLogger(__name__)

VERIFY_MODEL = "claude-haiku-5-5"
NEAR_MATCH = 0.88

_BULLET = re.compile(r"^\s*(?:[-*•·▪◦‣]|\d+[.)])\s*")
_QUOTES = str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", " ": " "})


def _norm(s: str) -> str:
    s = (s or "").translate(_QUOTES)
    s = _BULLET.sub("", s)
    s = re.sub(r"\s+", " ", s).strip().strip(" .;,").lower()
    return s


def resume_lines(resume: str) -> List[str]:
    return [_BULLET.sub("", ln).strip() for ln in resume.splitlines() if ln.strip()]


def _near_exact(cited: str, line: str) -> bool:
    """Same line apart from small spelling-level differences (plural, a typo, punctuation).

    A changed or added word (e.g. "Led" for "Contributed to") is not near-exact, however long
    the rest of the line is.
    """
    if difflib.SequenceMatcher(None, cited, line).ratio() < NEAR_MATCH:
        return False
    a, b = re.findall(r"\w+", cited), re.findall(r"\w+", line)
    changed = 0
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == "equal":
            continue
        if op != "replace" or (i2 - i1) != (j2 - j1):
            return False  # words added or removed
        for x, y in zip(a[i1:i2], b[j1:j2]):
            if difflib.SequenceMatcher(None, x, y).ratio() < 0.8:
                return False
            changed += 1
    return changed <= 2


def find_source_line(cited: str, resume: str) -> Optional[str]:
    """Return the resume line `cited` comes from, or None if it isn't in the resume."""
    c = _norm(cited)
    if len(c) < 8:
        return None
    lines = resume_lines(resume)
    for ln in lines:
        n = _norm(ln)
        if c == n or (len(c) >= 15 and c in n):
            return ln
    for ln in lines:
        if _near_exact(c, _norm(ln)):
            return ln
    # a citation that spans two wrapped lines
    if len(c) >= 20 and c in _norm(" ".join(lines)):
        return cited.strip()
    return None


_WORDNUM = {"one": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6", "seven": "7",
            "eight": "8", "nine": "9", "ten": "10", "twelve": "12", "fifteen": "15", "twenty": "20"}


def _numbers(s: str) -> set:
    s = (s or "").lower()
    out = set(re.findall(r"\d+(?:[.,]\d+)?", s))
    out |= {v for k, v in _WORDNUM.items() if re.search(rf"\b{k}\b", s)}
    return {n.replace(",", "") for n in out}


def contains_phrase(line: str, phrase: str) -> bool:
    """`phrase` appears in `line` as whole words (so "Led" doesn't match inside "ledger")."""
    p = _norm(phrase)
    return bool(p) and re.search(r"(?<!\w)" + re.escape(p) + r"(?!\w)", _norm(line)) is not None


def adds_numbers(claim: str, source: str) -> bool:
    return bool(_numbers(claim) - _numbers(source))


_UNVALIDATED = re.compile(
    r"cannot be (?:fully )?validated|can't be validated|not (?:be )?validated|unvalidated|no (?:clear |direct )?evidence|"
    r"not (?:explicitly )?(?:shown|stated|mentioned) (?:in|on) (?:the|your) resume|only if (?:true|you have)|if you (?:have|did)|"
    r"validation gate|could not (?:be )?confirm|unclear whether|assum",
    re.I,
)


def model_flagged_unvalidated(*texts: str) -> bool:
    return any(_UNVALIDATED.search(t or "") for t in texts)


VERIFY_SYSTEM = (
    "You check suggestions a resume tool wants to show a candidate. For each item, decide whether CLAIM is fully "
    "supported by SOURCE, a line from the candidate's own resume. Supported means the claim says nothing about the "
    "candidate that SOURCE doesn't: same or lower seniority and ownership (assisted, contributed, used or mentored must "
    "not become led, owned, designed, implemented or managed; junior must not become mid-level or senior), no new or "
    "bigger numbers, no wider scope, and no new industries, regulators, audiences, tools, employers or outcomes. "
    "Words that imply design or ownership (architecture, platform, strategy, governance, end-to-end, owned, designed) "
    "or a more senior audience (board-level, executive, leadership, C-suite, senior stakeholders, clients) are upgrades "
    "unless SOURCE uses them; internal meetings stay internal. Using the job post's word for the same activity is fine. "
    "If the claim doesn't read as a sensible sentence, it is not supported. When SOURCE is NONE, the claim must not "
    "state or assume anything about the candidate's own experience at all. When in doubt, mark it not supported. "
    "Return a result for every id."
)
VERIFY_SCHEMA = {
    "type": "object",
    "properties": {"results": {"type": "array", "items": {
        "type": "object",
        "properties": {"id": {"type": "integer"}, "supported": {"type": "boolean"}, "issue": {"type": "string"}},
        "required": ["id", "supported", "issue"], "additionalProperties": False}}},
    "required": ["results"], "additionalProperties": False,
}


def verify(items: List[dict], step: str = "verify") -> Dict[int, dict]:
    """items: [{"id", "claim", "source"}] -> {id: {"supported": bool, "issue": str}}. Missing ids count as unsupported."""
    if not items:
        return {}
    params = {
        "model": VERIFY_MODEL,
        "max_tokens": 4000,
        "system": [{"type": "text", "text": VERIFY_SYSTEM, "cache_control": {"type": "ephemeral"}}],
        "messages": [{"role": "user", "content": json.dumps(
            [{"id": i["id"], "claim": i["claim"], "source": i["source"]} for i in items], ensure_ascii=False)}],
        "output_config": {"effort": "medium", "format": {"type": "json_schema", "schema": VERIFY_SCHEMA}},
    }
    last = None
    for attempt in range(2):
        try:
            msg = llm.create_message(step, params, attempt=attempt)
            res = json.loads(llm.text_of(msg))["results"]
            out = {r["id"]: {"supported": bool(r["supported"]), "issue": r.get("issue", "")} for r in res}
            for i in items:
                out.setdefault(i["id"], {"supported": False, "issue": "not checked"})
            return out
        except llm.LLMControlFlow:
            raise
        except Exception as exc:  # noqa: BLE001
            last = exc
            logger.error("verification attempt %d failed: %s", attempt + 1, exc)
    raise RuntimeError(f"grounding verification failed: {last}")
