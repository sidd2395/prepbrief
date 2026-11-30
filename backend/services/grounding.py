"""Server-side grounding checks for anything shown to the user as a fact about their resume.

Two layers, applied to Tailor suggestions and to the resume facts used in Prep Brief:
1. Source check (free): every item must cite a line of the resume, and that line must exist in the
   resume text (exact or near-exact). Items that add numbers the source line doesn't have are dropped.
2. Verification (cheap Haiku pass): is the claim fully supported by its source line? No upgraded
   seniority, numbers, scope, industries, regulators or audiences. An unsupported item is toned down to what
   the source supports (and the toned-down text is verified again); if nothing true is left, it is dropped.
If verification can't run, nothing unchecked is shown (fail closed).
"""
import difflib
import contextvars
import json
from concurrent.futures import ThreadPoolExecutor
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
    "You check text a resume tool wants to show a candidate. For each item, decide whether CLAIM is fully supported "
    "by SOURCE. SOURCE is a line from the candidate's own resume; RESUME means the whole resume given above the items; "
    "NONE means the text must not state or assume anything about the candidate's own experience at all.\n"
    "Supported means the claim says nothing about the candidate that SOURCE doesn't: same or lower seniority and "
    "ownership (assisted, contributed, used or mentored must not become led, owned, designed, implemented or managed; "
    "junior must not become mid-level or senior), no new or bigger numbers, no wider scope, and no new industries, "
    "regulators, audiences, tools, employers or outcomes. Words that imply design or ownership (architecture, "
    "platform, strategy, governance, end-to-end, owned, designed) or a more senior audience (board-level, executive, "
    "leadership, C-suite, senior stakeholders, clients) are upgrades unless SOURCE uses them; internal meetings stay "
    "internal. Never merge two separate resume facts into one. Predictions about hiring outcomes (you will pass the "
    "screen, you will get an interview) are not supported.\n"
    "Not an upgrade: using the job post's word for the same activity, or describing the same activity at the job "
    "post's level of generality (for example, 'POS rollout across 4 outlets' as 'rolled out a new system to frontline "
    "teams at 4 outlets'). Advice that only describes the job, or asks the candidate to be honest about a gap, is "
    "supported if what it says about the candidate is true. If the claim doesn't read as a sensible sentence, it is "
    "not supported.\n"
    "When a claim is not supported, write corrected: the same text toned down so it says only what SOURCE supports, "
    "keeping the job post's wording and the advice wherever they are still true, in the same style and language. "
    "Change as little as possible. If nothing useful and true is left, corrected is an empty string. When supported, "
    "corrected is an empty string. When in doubt, mark it not supported and give the toned-down version. "
    "Return a result for every id."
)
VERIFY_SCHEMA = {
    "type": "object",
    "properties": {"results": {"type": "array", "items": {
        "type": "object",
        "properties": {"id": {"type": "integer"}, "supported": {"type": "boolean"}, "issue": {"type": "string"},
                       "corrected": {"type": "string"}},
        "required": ["id", "supported", "issue", "corrected"], "additionalProperties": False}}},
    "required": ["results"], "additionalProperties": False,
}


def _verify_params(items: List[dict], resume: Optional[str]) -> dict:
    body = json.dumps([{"id": i["id"], "claim": i["claim"], "source": i["source"]} for i in items], ensure_ascii=False)
    if resume is not None:
        body = f"<resume>\n{resume}\n</resume>\n\n<items>\n{body}\n</items>"
    return {
        "model": VERIFY_MODEL,
        "max_tokens": 6000,
        "system": [{"type": "text", "text": VERIFY_SYSTEM, "cache_control": {"type": "ephemeral"}}],
        "messages": [{"role": "user", "content": body}],
        "output_config": {"effort": "medium", "format": {"type": "json_schema", "schema": VERIFY_SCHEMA}},
    }


VERIFY_CHUNK = 12  # items per verification call: a longer reply (with corrections) gets cut off


def _verify_chunk(items: List[dict], step: str, resume: Optional[str]) -> Dict[int, dict]:
    params = _verify_params(items, resume)
    last = None
    for attempt in range(2):
        try:
            msg = llm.create_message(step, params, attempt=attempt)
            if msg.stop_reason == "max_tokens":
                raise ValueError("verification reply was cut off (max_tokens)")
            res = json.loads(llm.text_of(msg))["results"]
            ids = {i["id"] for i in items}
            out = {r["id"]: {"supported": bool(r["supported"]), "issue": r.get("issue", ""),
                             "corrected": (r.get("corrected") or "").strip()} for r in res if r["id"] in ids}
            for i in items:
                out.setdefault(i["id"], {"supported": False, "issue": "not checked", "corrected": ""})
            return out
        except llm.LLMControlFlow:
            raise
        except Exception as exc:  # noqa: BLE001
            last = exc
            logger.error("verification attempt %d failed: %s", attempt + 1, exc)
    raise RuntimeError(f"grounding verification failed: {last}")


def verify(items: List[dict], step: str = "verify", resume: Optional[str] = None) -> Dict[int, dict]:
    """items: [{"id", "claim", "source"}] -> {id: {"supported", "issue", "corrected"}}.
    Missing ids count as unsupported. Pass `resume` when any source is "RESUME".
    More than VERIFY_CHUNK items are checked in parallel chunks (a batch this size or smaller is one call, as before)."""
    if not items:
        return {}
    chunks = [items[i:i + VERIFY_CHUNK] for i in range(0, len(items), VERIFY_CHUNK)]
    if len(chunks) == 1:
        return _verify_chunk(items, step, resume)
    with ThreadPoolExecutor(max_workers=len(chunks)) as pool:
        futures = [pool.submit(contextvars.copy_context().run, _verify_chunk, c, step, resume) for c in chunks]
        out = {}
        for f in futures:
            out.update(f.result())  # any chunk failing fails the whole check (fail closed)
    return out


def change_note(adjusted: int, removed: int, noun: str = "suggestion", unsourced: int = 0) -> str:
    """e.g. "2 suggestions were toned down to match what your resume says, and 1 was removed because it went beyond it." """
    def n(k):
        return f"{k} {noun}{'s were' if k != 1 else ' was'}"
    parts = []
    if adjusted:
        parts.append(f"{n(adjusted)} toned down to match what your resume says")
    if removed:
        r = (f"{removed} {'were' if removed != 1 else 'was'}" if parts else n(removed))
        r += f" removed because {'they' if removed != 1 else 'it'} went beyond {'it' if parts else 'what your resume says'}"
        if unsourced:
            r += f" ({unsourced} couldn't be matched to a line in your resume)"
        parts.append(r)
    return (", and ".join(parts) + ".") if parts else ""


def check(items: List[dict], step: str = "verify", resume: Optional[str] = None) -> Dict[int, dict]:
    """Verify, then tone down instead of deleting: an unsupported claim with a corrected version is shown
    corrected, but only if the correction passes the free checks and a second, independent verification.

    Returns {id: {"status": "ok" | "fixed" | "removed", "text": str, "issue": str}}.
    """
    first = verify(items, step=step, resume=resume)
    by_id = {i["id"]: i for i in items}
    out, retry = {}, []
    for iid, v in first.items():
        it = by_id.get(iid)
        if it is None:
            continue
        if v["supported"]:
            out[iid] = {"status": "ok", "text": it["claim"], "issue": ""}
            continue
        out[iid] = {"status": "removed", "text": "", "issue": v["issue"]}
        fix = v["corrected"]
        basis = resume if it["source"] == "RESUME" else (it["claim"] if it["source"] == "NONE" else it["source"])
        if fix and _norm(fix) != _norm(it["claim"]) and not adds_numbers(fix, basis or ""):
            retry.append({"id": iid, "claim": fix, "source": it["source"]})
    if retry:
        second = verify(retry, step=step + "_recheck", resume=resume)
        for r in retry:
            if second[r["id"]]["supported"]:
                out[r["id"]].update(status="fixed", text=r["claim"])
    return out
