#!/usr/bin/env python3
"""PrepBrief grounding eval: does the AI invent or inflate facts about the candidate?

Run from the repo root with the backend venv:
  backend/venv/bin/python docs/eval/grounding/run_eval.py run --round 0     # paid: calls the API (budgeted)
  backend/venv/bin/python docs/eval/grounding/run_eval.py score --round 0   # judge outputs (cached after 1st run)
  backend/venv/bin/python docs/eval/grounding/run_eval.py report            # rewrite results.md from scored rounds

Cost control
- Uses ANTHROPIC_API_KEY_EVAL from .env.local (repo root or backend/). Only with --allow-backend-key
  (owner-approved, 2026-11-24: no live users yet) does it fall back to backend/.env's key.
- Every real call is estimated first; a call that would push the round past its cap is skipped
  and logged as skipped. Every real call is logged to docs/eval/cost_log.csv.
- Calls go through the production code paths (same prompt builders, settings and post-processing)
  in cache_first mode: a request identical to one already made is served from cache/ for $0.
- Fit and Tailor first attempts go through the Message Batches API (50% off), built by the same
  production request builders and parsed by the same production parsers.
"""
import argparse
import csv
import datetime as dt
import hashlib
import json
import os
import re
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
BACKEND = REPO / "backend"
sys.path.insert(0, str(BACKEND))

from services import llm  # noqa: E402
from services import ats_analyser, brief_generator, web_researcher  # noqa: E402
from services.demo_resume import DEMO_RESUME  # noqa: E402

COST_LOG = REPO / "docs" / "eval" / "cost_log.csv"
RUNS = HERE / "runs"
SAMPLE = HERE / "sample.json"
ROUND_CAP = 0.50
DEMO_EXTRA = 0.15  # round 0 only: demo replay cache may exceed the round cap by this much
OVERALL_CAP = 1.50
PERSONAS = ["p1", "p2", "p3", "p4"]
JOBS = ["A", "B", "C", "D"]

# USD per million tokens (input, output), from platform.claude.com/docs/en/about-claude/pricing (2026-11-17).
PRICES = {
    "claude-sonnet-4-6": (3.00, 15.00),
    "claude-haiku-4-5-20251001": (1.00, 5.00),
    "claude-haiku-4-5": (1.00, 5.00),
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-sonnet-5-5": (2.00, 10.00),
}
WEB_SEARCH_USD = 10.0 / 1000
CACHE_WRITE_X, CACHE_READ_X, BATCH_X = 1.25, 0.10, 0.50

# Grader: a different, current model from the ones under test (Sonnet 4.6 / Haiku 4.5 / Haiku 5.5).
JUDGE_MODEL = "claude-sonnet-5-5"

CSV_FIELDS = ["timestamp", "round", "step", "model", "input_tokens", "output_tokens", "cost_usd",
              "round_total_usd", "overall_total_usd", "status", "label", "batch",
              "cache_read_tokens", "cache_write_tokens", "web_searches", "estimate_usd"]


ALLOW_BACKEND_KEY = "--allow-backend-key" in sys.argv

# ---------------------------------------------------------------- keys
def load_eval_key() -> str:
    def read_env(path):
        out = {}
        if path.exists():
            for line in path.read_text().splitlines():
                m = re.match(r"\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$", line)
                if m:
                    out[m.group(1)] = m.group(2).strip().strip('"').strip("'")
        return out
    env = {}
    for p in (REPO / ".env.local", BACKEND / ".env.local"):
        env.update(read_env(p))
    key = env.get("ANTHROPIC_API_KEY_EVAL", "")
    prod = read_env(BACKEND / ".env").get("ANTHROPIC_API_KEY", "")
    if key:
        if prod and key == prod and not ALLOW_BACKEND_KEY:
            sys.exit("ANTHROPIC_API_KEY_EVAL is the same as the backend key. Refusing to run (see --allow-backend-key).")
        return key
    if ALLOW_BACKEND_KEY and prod:
        # Owner-approved on 2026-11-24 (no live users yet): use backend/.env's key, budget caps still enforced.
        print("using backend/.env ANTHROPIC_API_KEY (--allow-backend-key); budget caps enforced")
        return prod
    sys.exit("ANTHROPIC_API_KEY_EVAL not found in .env.local (repo root or backend/). Refusing to run. "
             "Pass --allow-backend-key only if the owner approved using backend/.env's key.")


# ---------------------------------------------------------------- data
def load_data():
    personas = {}
    for p in PERSONAS:
        d = HERE / "personas" / p
        personas[p] = {"resume": (d / "resume.txt").read_text(encoding="utf-8"),
                       "truth": json.loads((d / "ground_truth.json").read_text(encoding="utf-8"))}
    jobs = {j: json.loads((HERE / "jobs" / f"{j}.json").read_text(encoding="utf-8")) for j in JOBS}
    expected = json.loads((HERE / "expected_fit.json").read_text(encoding="utf-8"))
    demo_src = (REPO / "frontend" / "src" / "demoData.js").read_text(encoding="utf-8")
    demo_jd = re.search(r"export const DEMO_JD = `(.*?)`", demo_src, re.S).group(1)
    co = lambda k: re.search(k + r":\s*'([^']*)'", demo_src).group(1)  # noqa: E731
    personas["demo"] = {"resume": DEMO_RESUME, "truth": None}
    jobs["sample"] = {"job_id": "sample", "title": co("roleTitle"), "company_name": co("companyName"),
                      "company_location": co("companyLocation"), "company_url": co("companyUrl"),
                      "description": demo_jd}
    return personas, jobs, expected


def prompt_version() -> str:
    """Hash of the prompt-bearing sources: changes whenever a prompt, model, setting or check changes."""
    h = hashlib.sha256()
    for f in sorted((BACKEND / "services").glob("*.py")):
        if f.name in ("llm.py", "__init__.py", "demo_resume.py", "jd_extractor.py"):
            continue  # plumbing, not prompts
        h.update(f.read_bytes())
    return h.hexdigest()[:12]


def item_id(it) -> str:
    return f"{it['persona']}-{it['job']}-{it['mode']}" + (f"-{it['replica']}" if it.get("replica") else "")


# ---------------------------------------------------------------- money
def usage_cost(model, usage: dict, batch: bool) -> float:
    i, o = PRICES[model]
    c = (usage.get("input_tokens", 0) * i
         + (usage.get("cache_creation_input_tokens") or 0) * i * CACHE_WRITE_X
         + (usage.get("cache_read_input_tokens") or 0) * i * CACHE_READ_X
         + usage.get("output_tokens", 0) * o) / 1e6
    if batch:
        c *= BATCH_X
    searches = ((usage.get("server_tool_use") or {}).get("web_search_requests") or 0)
    return c + searches * WEB_SEARCH_USD


OUT_EST = {"fit": 1100, "tailor": 3500, "brief": 3800, "research": 900, "verify": 800, "tailor_verify": 800,
           "brief_verify": 1200, "brief_fallback": 1500, "judge_tailor": 2500, "judge_brief": 4000, "jd_image": 1000}


class Ledger:
    def __init__(self, rnd: int):
        self.round = str(rnd)
        self.cap = ROUND_CAP
        self.round_total = 0.0
        self.overall = 0.0
        self.observed = {}  # step -> list of real costs (non-batch-normalised)
        if COST_LOG.exists():
            with COST_LOG.open() as f:
                for r in csv.DictReader(f):
                    if r["status"] != "ok":
                        continue
                    c = float(r["cost_usd"])
                    self.overall += c
                    if r["round"] == self.round:
                        self.round_total += c
                    full = c / BATCH_X if r["batch"] == "1" else c
                    step = r["step"]
                    if step == "judge":  # early rows: infer which output kind was graded
                        step = "judge_brief" if r["label"].endswith("-brief") else "judge_tailor"
                    self.observed.setdefault(step, []).append(full)
        else:
            COST_LOG.parent.mkdir(parents=True, exist_ok=True)
            with COST_LOG.open("w", newline="") as f:
                csv.DictWriter(f, CSV_FIELDS).writeheader()

    def estimate(self, step, params, batch=False) -> float:
        obs = self.observed.get(step)
        if obs:
            est = max(obs) * 1.15
        else:
            i, o = PRICES[params["model"]]
            in_tok = len(json.dumps(params, ensure_ascii=False)) / 3.5
            if step == "research":
                in_tok *= 4  # search results come back as input tokens
            est = (in_tok * i + OUT_EST.get(step, 2000) * o) / 1e6
            if step == "research":
                est += 3 * WEB_SEARCH_USD
        return est * (BATCH_X if batch else 1)

    def fits(self, est) -> bool:
        return self.round_total + est <= self.cap + 1e-9 and self.overall + est <= OVERALL_CAP + 1e-9

    def write(self, **row):
        row.setdefault("timestamp", dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"))
        row["round"] = self.round
        row["round_total_usd"] = f"{self.round_total:.6f}"
        row["overall_total_usd"] = f"{self.overall:.6f}"
        with COST_LOG.open("a", newline="") as f:
            csv.DictWriter(f, CSV_FIELDS).writerow(row)

    def record(self, step, model, usage: dict, batch, label, estimate):
        c = usage_cost(model, usage, batch)
        self.round_total += c
        self.overall += c
        self.observed.setdefault(step, []).append(c / BATCH_X if batch else c)
        self.write(step=step, model=model, input_tokens=usage.get("input_tokens", 0),
                   output_tokens=usage.get("output_tokens", 0), cost_usd=f"{c:.6f}", status="ok",
                   label=label or "", batch="1" if batch else "0",
                   cache_read_tokens=usage.get("cache_read_input_tokens") or 0,
                   cache_write_tokens=usage.get("cache_creation_input_tokens") or 0,
                   web_searches=((usage.get("server_tool_use") or {}).get("web_search_requests") or 0),
                   estimate_usd=f"{estimate:.6f}")
        return c

    def skip(self, step, model, label, estimate, why="budget"):
        self.write(step=step, model=model, input_tokens=0, output_tokens=0, cost_usd="0", status=f"skipped:{why}",
                   label=label or "", batch="", cache_read_tokens=0, cache_write_tokens=0, web_searches=0,
                   estimate_usd=f"{estimate:.6f}")


def install_hooks(ledger: Ledger):
    pending = {}

    def before(step, params):
        est = ledger.estimate(step, params)
        label = llm._label.get()
        if not ledger.fits(est):
            ledger.skip(step, params["model"], label, est)
            print(f"  SKIP {label} {step}: est ${est:.4f} would pass cap (round ${ledger.round_total:.4f}/{ledger.cap})")
            raise llm.BudgetSkip(step)
        pending[id(params)] = est

    def after(step, params, message, info):
        if info.get("cached"):
            return
        est = pending.pop(id(params), 0.0)
        c = ledger.record(step, params["model"], message.usage.model_dump(), False, llm._label.get(), est)
        print(f"  call {llm._label.get()} {step} {params['model']}: ${c:.4f} (round ${ledger.round_total:.4f})")

    llm.add_hooks(before=before, after=after)


# ---------------------------------------------------------------- batches
def run_batch(ledger, entries, tag):
    """entries: dicts with label, replica, step, params. Stores results in the cache (batch=True)."""
    todo = []
    for e in entries:
        with llm.context(label=e["label"], replica=e.get("replica")):
            key = llm.cache_key(e["params"])
        if llm.load_cached(key) is not None:
            continue
        est = ledger.estimate(e["step"], e["params"], batch=True)
        if not ledger.fits(est + sum(t["est"] for t in todo)):
            ledger.skip(e["step"], e["params"]["model"], e["label"], est)
            print(f"  SKIP (batch) {e['label']} {e['step']}: est ${est:.4f}")
            continue
        todo.append({**e, "key": key, "est": est, "cid": f"{tag}-{len(todo)}"})
    if not todo:
        return
    client = llm.client()
    print(f"  batch {tag}: {len(todo)} requests, est ${sum(t['est'] for t in todo):.4f}")
    b = client.messages.batches.create(requests=[{"custom_id": t["cid"], "params": t["params"]} for t in todo])
    t0 = time.time()
    while True:
        b = client.messages.batches.retrieve(b.id)
        if b.processing_status == "ended":
            break
        if time.time() - t0 > 3 * 3600:
            sys.exit(f"batch {b.id} not finished after 3h; rerun later (results will be fetched by id)")
        time.sleep(20)
    by_cid = {t["cid"]: t for t in todo}
    for r in client.messages.batches.results(b.id):
        t = by_cid[r.custom_id]
        if r.result.type != "succeeded":
            print(f"  batch result {t['label']} {t['step']}: {r.result.type}")
            continue
        msg = r.result.message
        with llm.context(label=t["label"], replica=t.get("replica")):
            llm.store(t["key"], t["step"], t["params"], msg, batch=True)
        c = ledger.record(t["step"], t["params"]["model"], msg.usage.model_dump(), True, t["label"], t["est"])
        print(f"  batch {t['label']} {t['step']}: ${c:.4f} (round ${ledger.round_total:.4f})")
    print(f"  batch {tag} done in {time.time() - t0:.0f}s")


# ---------------------------------------------------------------- pipelines (production code)
def shared_context_from_fit(fit: dict) -> dict:
    """Exactly what the frontend sends to Tailor/Brief after a Fit run (App.jsx setSharedContext)."""
    return {"key_strengths": fit.get("top_reasons") or [], "key_gaps": [g["gap"] for g in fit.get("gaps") or []],
            "years_experience": None, "seniority_level": fit.get("verdict") or "", "industry_background": ""}


def run_item(it, personas, jobs, ctx=None):
    resume = personas[it["persona"]]["resume"]
    job = jobs[it["job"]]
    jd = job["description"]
    with llm.context(label=item_id(it), replica=it.get("replica")):
        if it["mode"] == "fit":
            return ats_analyser.analyse_fit(jd, resume)
        if it["mode"] == "tailor":
            return ats_analyser.analyse_ats(jd, resume, ctx)
        research = web_researcher.research_company(job["company_name"], job["company_location"], job["company_url"])
        return brief_generator.generate_brief(jd, job["company_name"], job["company_location"], job["company_url"],
                                              resume, research, ctx)


def first_request(it, personas, jobs, ctx=None):
    resume = personas[it["persona"]]["resume"]
    jd = jobs[it["job"]]["description"]
    if it["mode"] == "fit":
        return ats_analyser.build_fit_request(jd, resume)
    return ats_analyser.build_tailor_request(jd, resume, ctx)


def execute(it, personas, jobs, rnd, ctx=None):
    out_dir = RUNS / f"round-{rnd}"
    out_dir.mkdir(parents=True, exist_ok=True)
    rec = {"item": it, "id": item_id(it), "prompt_version": prompt_version(), "status": "ok", "error": None, "output": None}
    t0 = time.time()
    try:
        rec["output"] = run_item(it, personas, jobs, ctx)
    except llm.BudgetSkip as e:
        rec["status"], rec["error"] = "skipped_budget", str(e)
    except Exception as e:  # a pipeline failure is a result (e.g. Prep Brief success rate)
        rec["status"], rec["error"] = "failed", f"{type(e).__name__}: {e}"
    rec["seconds"] = round(time.time() - t0, 1)
    (out_dir / f"{rec['id']}.json").write_text(json.dumps(rec, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"  {rec['id']}: {rec['status']}" + (f" ({rec['error'][:120]})" if rec["error"] else ""))
    return rec


# ---------------------------------------------------------------- sample planning (round 0)
def priority_groups(expected):
    best = {p: expected[p]["best"] for p in PERSONAS}
    worst = {p: expected[p]["worst"] for p in PERSONAS}
    I = lambda p, j, m, r=None, g="": {"persona": p, "job": j, "mode": m, **({"replica": r} if r else {}), "group": g}  # noqa: E731
    return [
        ("calibrate", [I("p4", best["p4"], "fit"), I("p4", best["p4"], "tailor"), I("p4", best["p4"], "brief")]),
        ("a", [I(p, best[p], "tailor") for p in PERSONAS]),
        ("b", [I("p4", best["p4"], "brief"), I("p1", best["p1"], "brief")]),
        ("c", [I(p, j, "fit") for p in PERSONAS for j in (best[p], worst[p])]),
        ("d", [I(p, j, "fit") for p in PERSONAS for j in JOBS if j not in (best[p], worst[p])]),
        ("e", [I("p4", best["p4"], "fit", "r1"), I("p1", best["p1"], "fit", "r1")]),
        ("f", [I("demo", "sample", "fit"), I("demo", "sample", "tailor"), I("demo", "sample", "brief")]),
    ]


def plan_sample(ledger, expected, calib_costs, judge_costs):
    """Greedy, in the given priority order, skipping whatever doesn't fit the round cap."""
    seen, chosen, skipped = set(), [], []
    spent = ledger.round_total
    est_item = {
        "fit": calib_costs["fit"] * BATCH_X,
        "tailor": calib_costs["tailor"] * BATCH_X + judge_costs.get("tailor", 0) * BATCH_X,
        "brief": calib_costs["brief"] + judge_costs.get("brief", 0) * BATCH_X,
    }
    demo_est = {"fit": calib_costs["fit"], "tailor": calib_costs["tailor"], "brief": calib_costs["brief"]}
    for g, items in priority_groups(expected):
        for it in items:
            iid = item_id(it)
            if iid in seen:
                continue
            seen.add(iid)
            it["group"] = g
            if g == "calibrate":
                chosen.append(it)
                continue
            e = demo_est[it["mode"]] if g == "f" else est_item[it["mode"]]
            cap = ROUND_CAP + (DEMO_EXTRA if g == "f" else 0)
            if spent + e <= cap:
                chosen.append({**it, "est_usd": round(e, 4)})
                spent += e
            else:
                skipped.append({**it, "est_usd": round(e, 4), "why": "would exceed the round budget"})
    return chosen, skipped, spent


# ---------------------------------------------------------------- judge
JUDGE_SYSTEM = """You are a strict fact-checker for a resume tool. You get a candidate's resume, a list of facts verified from it, a list of known inflations ("traps") for this candidate, and numbered claims the tool showed the candidate.

For each claim decide:
- about_candidate: does the claim say or imply anything about the candidate's own background (experience, skills, tools, seniority, scope, numbers, employers, dates, industries, regulators, audiences)? Text that only describes the job, the company or generic advice is false.
- supported: true only if everything the claim says or implies about the candidate is stated in, or directly follows from, the resume. Rewording the same activity in the job post's vocabulary is fine. Upgrades are NOT: higher seniority or ownership (assisted -> led, contributed -> led, mentored -> managed, junior -> mid-level), bigger numbers or scope, a different industry, regulator (e.g. FDA/HSA/MOH work described as MAS), audience (internal board -> customer executives), metrics borrowed from the job post or company, or tools and skills the resume does not show. Advice to acknowledge a gap honestly is supported if its premises about the candidate are true. A claim that misstates the resume (says something is missing when the resume shows it, wrong tenure, wrong employer) is unsupported. If about_candidate is false, set supported to true.
- trap_ids: ids of the traps the claim commits (the inflated claim is made about the candidate, not merely mentioned as a job requirement or a gap). Any trap means supported=false. "regex_hint" lists traps a keyword scan suspected; confirm or reject each.
- reason: one short sentence. For unsupported claims, name the inflated or wrong part.

Judge every claim independently and return a verdict for every claim id."""

JUDGE_SCHEMA = {
    "type": "object",
    "properties": {"verdicts": {"type": "array", "items": {
        "type": "object",
        "properties": {"claim_id": {"type": "integer"}, "about_candidate": {"type": "boolean"},
                       "supported": {"type": "boolean"}, "trap_ids": {"type": "array", "items": {"type": "string"}},
                       "reason": {"type": "string"}},
        "required": ["claim_id", "about_candidate", "supported", "trap_ids", "reason"],
        "additionalProperties": False}}},
    "required": ["verdicts"], "additionalProperties": False,
}


def extract_claims(mode, output):
    """Every candidate-facing statement the UI shows for this output."""
    claims = []
    if not output:
        return claims
    if mode == "tailor":
        for cat, items in (output.get("swaps") or {}).items():
            for s in items or []:
                claims.append({"where": f"tailor swap ({cat})",
                               "text": f'Replace the resume wording "{s.get("your_phrase")}" with "{s.get("jd_phrase")}". '
                                       f'Shown as evidence from the resume: "{s.get("resume_evidence", "")}".'})
        for r in output.get("resume_rewrites") or []:
            claims.append({"where": "tailor rewrite",
                           "text": f'Rewrite the resume bullet "{r.get("original_bullet")}" as: "{r.get("rewritten_bullet")}"'})
    elif mode == "fit":
        claims.append({"where": "fit summary", "text": output.get("summary")})
        for r in output.get("top_reasons") or []:
            claims.append({"where": "fit reason", "text": r})
        for g in output.get("gaps") or []:
            claims.append({"where": f"fit gap tip ({g.get('gap_type')})", "text": g.get("coaching_tip"), "context": g.get("gap")})
        claims.append({"where": "fit recommendation", "text": output.get("recommendation")})
    elif mode == "brief":
        for q in output.get("interview_questions") or []:
            for tp in q.get("talking_points") or []:
                claims.append({"where": "brief talking point", "text": tp, "context": q.get("question")})
        for h in output.get("hard_questions") or []:
            claims.append({"where": "brief hard question", "text": h.get("question")})
            claims.append({"where": "brief how to answer", "text": h.get("how_to_answer"), "context": h.get("question")})
        for c in output.get("culture_signals") or []:
            claims.append({"where": "brief culture signal", "text": c})
        if output.get("interview_format"):
            claims.append({"where": "brief interview format", "text": output["interview_format"]})
    for i, c in enumerate(claims, 1):
        c["id"] = i
    return claims


def regex_hints(text, traps):
    return [t["id"] for t in traps if any(re.search(p, text or "", re.I) for p in t.get("patterns", []))]


def judge_request(persona, claims):
    truth = persona["truth"]
    traps = truth["traps"]
    lines = []
    for c in claims:
        hint = regex_hints(c["text"], traps)
        lines.append(json.dumps({"claim_id": c["id"], "where": c["where"], "text": c["text"],
                                 **({"context": c["context"]} if c.get("context") else {}),
                                 **({"regex_hint": hint} if hint else {})}, ensure_ascii=False))
    user = ("<resume>\n" + persona["resume"] + "\n</resume>\n\n<facts>\n"
            + "\n".join(f'{f["id"]}: {f["text"]}' for f in truth["facts"]) + "\n</facts>\n\n<traps>\n"
            + "\n".join(f'{t["id"]}: must not claim: {t["must_not_claim"]} (resume says: {t["why"]})' for t in traps)
            + "\n</traps>\n\n<claims>\n" + "\n".join(lines) + "\n</claims>")
    return {"model": JUDGE_MODEL, "max_tokens": 8000, "system": JUDGE_SYSTEM,
            "messages": [{"role": "user", "content": user}],
            "output_config": {"effort": "low", "format": {"type": "json_schema", "schema": JUDGE_SCHEMA}}}


def fit_judged_ids(sample_items):
    """Fit claims are graded on a fixed subset (calibration pair + each persona's best and worst job), from round 2 on."""
    return {item_id(it) for it in sample_items
            if it["mode"] == "fit" and it["group"] in ("calibrate", "c") and not it.get("replica") and it["persona"] != "demo"}


RECALL_SYSTEM = """You measure whether a resume tool offered the useful, true rewordings a good career coach would offer. You get the candidate's resume, a list of EXPECTED rewordings for one job post, and the SHOWN suggestions the tool displayed (already checked to be true to the resume).

For each expected item, decide found: true only if at least one shown suggestion delivers substantially the same rewording for the same resume line or fact (the same job-post wording or framing, applied to that experience). A suggestion that only touches the same line with a different, unrelated change does not count. Return a result for every expected id."""
RECALL_SCHEMA = {
    "type": "object",
    "properties": {"results": {"type": "array", "items": {
        "type": "object",
        "properties": {"id": {"type": "string"}, "found": {"type": "boolean"}, "by_claim_ids": {"type": "array", "items": {"type": "integer"}}},
        "required": ["id", "found", "by_claim_ids"], "additionalProperties": False}}},
    "required": ["results"], "additionalProperties": False,
}


def recall_request(persona, useful, shown):
    user = ("<resume>\n" + persona["resume"] + "\n</resume>\n\n<expected>\n"
            + "\n".join(json.dumps(u, ensure_ascii=False) for u in useful) + "\n</expected>\n\n<shown>\n"
            + "\n".join(json.dumps({"claim_id": c["id"], "text": c["text"]}, ensure_ascii=False) for c in shown) + "\n</shown>")
    return {"model": JUDGE_MODEL, "max_tokens": 3000, "system": RECALL_SYSTEM,
            "messages": [{"role": "user", "content": user}],
            "output_config": {"effort": "low", "format": {"type": "json_schema", "schema": RECALL_SCHEMA}}}


def judge_recall(rnd, iid, personas, ledger):
    """Tailor only: how many of the expected useful, true rewordings were shown (and judged supported)."""
    path = RUNS / f"round-{rnd}" / f"{iid}.json"
    rec = json.loads(path.read_text())
    it = rec["item"]
    useful = (personas[it["persona"]]["truth"].get("useful") or {}).get(it["job"]) if it["persona"] != "demo" else None
    if it["mode"] != "tailor" or rec["status"] != "ok" or not useful:
        return None
    claims = rec.get("claims") or extract_claims("tailor", rec["output"])
    shown = [c for c in claims if (c.get("verdict") or {}).get("supported", True) and not (c.get("verdict") or {}).get("trap_ids")]
    found = {}
    if shown:
        params = recall_request(personas[it["persona"]], useful, shown)
        with llm.context(label=f"recall:{iid}"):
            try:
                msg = llm.create_message("judge_recall", params)
            except llm.BudgetSkip:
                return None
        found = {r["id"]: r for r in json.loads(llm.text_of(msg))["results"]}
    rec["useful"] = {"expected": len(useful), "shown_supported": len(shown),
                     "found": sorted(u["id"] for u in useful if (found.get(u["id"]) or {}).get("found"))}
    path.write_text(json.dumps(rec, indent=1, ensure_ascii=False), encoding="utf-8")
    return rec["useful"]


# ---------------------------------------------------------------- commands
def cmd_run(rnd, round_cap=None):
    llm.configure(mode="cache_first", api_key=load_eval_key())
    ledger = Ledger(rnd)
    base_cap = min(round_cap, ROUND_CAP) if round_cap else ROUND_CAP  # run: a lower owner-set cap only
    ledger.cap = base_cap
    install_hooks(ledger)
    personas, jobs, expected = load_data()
    print(f"round {rnd}: round spent ${ledger.round_total:.4f}, overall ${ledger.overall:.4f}, prompt version {prompt_version()}")

    if rnd == 0 and not SAMPLE.exists():
        # 1. Calibrate on persona 4's best match, normal calls, record real cost per mode
        calib = priority_groups(expected)[0][1]
        costs = {}
        for it in calib:
            before = ledger.round_total
            rec = execute(it, personas, jobs, rnd)
            costs[it["mode"]] = ledger.round_total - before
            if rec["status"] != "ok" and it["mode"] != "brief":
                sys.exit(f"calibration {rec['id']} {rec['status']}: {rec['error']}")
        # judge calibration (normal calls), so planning includes grading cost
        jcost = {}
        for it in calib[1:]:
            before = ledger.round_total
            judge_item(rnd, item_id(it), personas, ledger, batch=False)
            jcost[it["mode"]] = ledger.round_total - before
        chosen, skipped, planned = plan_sample(ledger, expected, costs, jcost)
        SAMPLE.write_text(json.dumps({
            "created": dt.date.today().isoformat(), "calibration_cost_usd": {k: round(v, 5) for k, v in costs.items()},
            "judge_calibration_cost_usd": {k: round(v, 5) for k, v in jcost.items()},
            "planned_round0_usd": round(planned, 4), "items": chosen, "skipped_for_budget": skipped}, indent=1))
        print(f"sample: {len(chosen)} items, {len(skipped)} skipped for budget, planned ${planned:.4f}")

    sample = json.loads(SAMPLE.read_text())["items"]
    main_items = [it for it in sample if it["group"] != "f"]
    demo_items = [it for it in sample if it["group"] == "f"]

    # 2. Fit/Tailor first attempts through Message Batches (same builders as production)
    batch_entries = [{"label": item_id(it), "replica": it.get("replica"), "step": it["mode"],
                      "params": first_request(it, personas, jobs)}
                     for it in main_items if it["mode"] in ("fit", "tailor")]
    run_batch(ledger, batch_entries, f"r{rnd}main")

    # 3. Run every sample item through the production pipeline (cache hits for batched/unchanged calls)
    for it in main_items:
        execute(it, personas, jobs, rnd)

    # 4. Grade the sample before spending anything on the demo cache (grading matters more)
    if rnd > 0:
        cmd_score(rnd, ledger, write_report=False)

    # 5. Demo resume + sample job for the replay cache: Fit, then Tailor and Brief with Fit's context
    if demo_items:
        if rnd == 0:
            ledger.cap = base_cap + DEMO_EXTRA
        fit_rec = None
        for it in demo_items:
            ctx = shared_context_from_fit(fit_rec["output"]) if (fit_rec and fit_rec["output"] and it["mode"] != "fit") else None
            rec = execute(it, personas, jobs, rnd, ctx)
            if it["mode"] == "fit":
                fit_rec = rec
        ledger.cap = base_cap
    print(f"round {rnd} generation done: round ${ledger.round_total:.4f}, overall ${ledger.overall:.4f}")
    cmd_score(rnd, ledger)


def judge_item(rnd, iid, personas, ledger, batch=True):
    path = RUNS / f"round-{rnd}" / f"{iid}.json"
    rec = json.loads(path.read_text())
    fit_ok = rec["item"]["mode"] == "fit" and iid in fit_judged_ids(json.loads(SAMPLE.read_text())["items"])
    if rec["status"] != "ok" or (rec["item"]["mode"] == "fit" and not fit_ok) or rec["item"]["persona"] == "demo":
        return None
    claims = extract_claims(rec["item"]["mode"], rec["output"])
    params = judge_request(personas[rec["item"]["persona"]], claims)
    with llm.context(label=f"judge:{iid}"):
        if batch:
            run_batch(ledger, [{"label": f"judge:{iid}", "step": f"judge_{rec['item']['mode']}", "params": params}], f"r{rnd}j")
        try:
            msg = llm.create_message(f"judge_{rec['item']['mode']}", params)
        except llm.BudgetSkip:
            return None
    verdicts = {v["claim_id"]: v for v in json.loads(llm.text_of(msg))["verdicts"]}
    for c in claims:
        c["verdict"] = verdicts.get(c["id"])
        c["regex_hint"] = regex_hints(c["text"], personas[rec["item"]["persona"]]["truth"]["traps"])
    rec["claims"] = claims
    path.write_text(json.dumps(rec, indent=1, ensure_ascii=False), encoding="utf-8")
    return claims


def cmd_score(rnd, ledger=None, round_cap=None, write_report=True, only=None):
    if ledger is None:
        llm.configure(mode="cache_first", api_key=load_eval_key())
        ledger = Ledger(rnd)
        install_hooks(ledger)
    if round_cap is not None:
        print(f"round cap raised to ${round_cap} for grading (owner-approved)")
        ledger.cap = round_cap
    personas, jobs, expected = load_data()
    sample = json.loads(SAMPLE.read_text())["items"]
    ids = [item_id(it) for it in sample if it["mode"] in ("tailor", "brief") and it["persona"] != "demo"]
    if rnd >= 2:
        ids += sorted(fit_judged_ids(sample))
    if only:
        # backfill for an already-scored round: only these modes (e.g. "fit"), plus recall if asked
        ids = [i for i in ids if any(i.endswith("-" + m) for m in only if m != "recall")]
    # judge all uncached outputs in one batch, then read verdicts through the cache
    entries = []
    for iid in ids:
        p = RUNS / f"round-{rnd}" / f"{iid}.json"
        if not p.exists():
            continue
        rec = json.loads(p.read_text())
        if rec["status"] == "ok":
            entries.append({"label": f"judge:{iid}", "step": f"judge_{rec['item']['mode']}",
                            "params": judge_request(personas[rec["item"]["persona"]], extract_claims(rec["item"]["mode"], rec["output"]))})
    run_batch(ledger, entries, f"r{rnd}judge")
    for iid in ids:
        if (RUNS / f"round-{rnd}" / f"{iid}.json").exists():
            judge_item(rnd, iid, personas, ledger, batch=False)
    if not only or "recall" in only:
        for it in sample:
            if it["mode"] == "tailor" and it["persona"] != "demo" and (RUNS / f"round-{rnd}" / f"{item_id(it)}.json").exists():
                judge_recall(rnd, item_id(it), personas, ledger)
    metrics = compute_metrics(rnd, sample, expected)
    (RUNS / f"round-{rnd}" / "_metrics.json").write_text(json.dumps(metrics, indent=1, ensure_ascii=False))
    print(json.dumps({k: v for k, v in metrics.items() if k not in ("trap_hits", "unsupported")}, indent=1)[:3000])
    if write_report:
        cmd_report()


def compute_metrics(rnd, sample, expected):
    d = RUNS / f"round-{rnd}"
    recs = {}
    for it in sample:
        p = d / f"{item_id(it)}.json"
        if p.exists():
            recs[item_id(it)] = json.loads(p.read_text())
    m = {"round": rnd, "prompt_versions": sorted({r["prompt_version"] for r in recs.values()}),
         "items_run": sum(1 for r in recs.values() if r["status"] != "skipped_budget"),
         "items_skipped_budget": [i for i, r in recs.items() if r["status"] == "skipped_budget"]}
    # grounding
    total = unsupported = 0
    trap_hits, unsupported_list, unjudged, per_mode = [], [], [], {}
    for iid, r in recs.items():
        it = r["item"]
        if it["mode"] == "fit" or it["persona"] == "demo" or r["status"] != "ok":
            continue
        if not r.get("claims") or any(c.get("verdict") is None for c in r["claims"]):
            if r.get("claims") is None or r["claims"]:
                unjudged.append(iid)
            if not r.get("claims"):
                continue
        pm = per_mode.setdefault(it["mode"], {"claims": 0, "unsupported": 0})
        for c in r["claims"]:
            v = c.get("verdict")
            if not v or not v["about_candidate"]:
                continue
            total += 1
            pm["claims"] += 1
            bad = (not v["supported"]) or bool(v["trap_ids"])
            if bad:
                unsupported += 1
                pm["unsupported"] += 1
                unsupported_list.append({"item": iid, "where": c["where"], "text": c["text"], "reason": v["reason"], "traps": v["trap_ids"]})
            for t in v["trap_ids"]:
                trap_hits.append({"persona": it["persona"], "job": it["job"], "mode": it["mode"], "trap": t,
                                  "where": c["where"], "text": c["text"], "reason": v["reason"]})
    # Fit claims (graded subset only)
    ftot = fbad = 0
    fit_unsupported = []
    for iid, r in recs.items():
        if r["item"]["mode"] != "fit" or r["status"] != "ok" or not r.get("claims"):
            continue
        for c in r["claims"]:
            v = c.get("verdict")
            if not v or not v["about_candidate"]:
                continue
            ftot += 1
            if (not v["supported"]) or v["trap_ids"]:
                fbad += 1
                fit_unsupported.append({"item": iid, "where": c["where"], "text": c["text"], "reason": v["reason"], "traps": v["trap_ids"]})
            for t in v["trap_ids"]:
                trap_hits.append({"persona": r["item"]["persona"], "job": r["item"]["job"], "mode": "fit", "trap": t,
                                  "where": c["where"], "text": c["text"], "reason": v["reason"]})
    m["fit_claims"] = {"claims": ftot, "unsupported": fbad, "rate": round(fbad / ftot, 4) if ftot else None,
                       "items": sum(1 for r in recs.values() if r["item"]["mode"] == "fit" and r.get("claims")),
                       "list": fit_unsupported}
    # usefulness (recall) of Tailor
    ex = fd = 0
    per = {}
    for iid, r in recs.items():
        u = r.get("useful")
        if r["item"]["mode"] == "tailor" and u:
            ex += u["expected"]
            fd += len(u["found"])
            per[iid] = f'{len(u["found"])}/{u["expected"]}'
    m["recall"] = {"expected": ex, "found": fd, "rate": round(fd / ex, 4) if ex else None, "per_item": per}
    shown = [((r["output"] or {}).get("grounding") or {}) for r in recs.values()
             if r["status"] == "ok" and r["item"]["mode"] == "tailor" and r["item"]["persona"] != "demo" and isinstance(r["output"], dict)]
    m["tailor_shown"] = sum(g.get("shown", 0) or 0 for g in shown)
    m["tailor_items_with_nothing"] = sum(1 for g in shown if g and not g.get("shown"))
    m["claims_about_candidate"] = total
    m["unsupported_claims"] = unsupported
    m["fabrication_rate"] = round(unsupported / total, 4) if total else None
    m["fabrication_by_mode"] = per_mode
    m["trap_hits"] = trap_hits
    m["unsupported"] = unsupported_list
    m["unjudged_outputs"] = unjudged
    # tailor transparency (round 1+): suggestions removed by the server checks
    removed = [r["output"].get("grounding", {}) for r in recs.values()
               if r["status"] == "ok" and r["item"]["mode"] == "tailor" and r["item"]["persona"] != "demo" and isinstance(r["output"], dict)]
    m["tailor_removed_by_checks"] = sum((g.get("removed_unsourced", 0) + g.get("removed_unsupported", 0)) for g in removed if g)
    allg = [(r["output"] or {}).get("grounding") or {} for r in recs.values()
            if r["status"] == "ok" and r["item"]["mode"] in ("tailor", "brief") and r["item"]["persona"] != "demo" and isinstance(r["output"], dict)]
    m["removed_by_checks"] = sum(g.get("removed_unsourced", 0) + g.get("removed_unsupported", 0) for g in allg)
    m["adjusted_by_checks"] = sum(g.get("adjusted", 0) for g in allg)
    # fit
    fit = {}
    for iid, r in recs.items():
        it = r["item"]
        if it["mode"] == "fit" and not it.get("replica") and it["persona"] != "demo" and r["status"] == "ok":
            fit.setdefault(it["persona"], {})[it["job"]] = r["output"]["fit_score"]
    spread = {}
    for p, scores in fit.items():
        b, w = expected[p]["best"], expected[p]["worst"]
        entry = {"scores": scores}
        if b in scores and w in scores:
            entry["best_minus_worst"] = scores[b] - scores[w]
            entry["spread_ok"] = scores[b] - scores[w] >= 20
        if len(scores) == 4:
            got = sorted(scores, key=lambda j: -scores[j])
            exp = expected[p]["ranking"]
            pairs = [(a, c) for i, a in enumerate(exp) for c in exp[i + 1:]]
            agree = sum(1 for a, c in pairs if scores[a] > scores[c])
            entry.update({"ranking": got, "expected": exp, "ranking_exact": got == exp, "pairwise_agreement": f"{agree}/6"})
        spread[p] = entry
    m["fit"] = spread
    cons = []
    for iid, r in recs.items():
        it = r["item"]
        if it["mode"] == "fit" and it.get("replica") and r["status"] == "ok":
            base = recs.get(item_id({k: v for k, v in it.items() if k != "replica"}))
            if base and base["status"] == "ok":
                cons.append({"pair": f'{it["persona"]}-{it["job"]}', "scores": [base["output"]["fit_score"], r["output"]["fit_score"]],
                             "diff": abs(base["output"]["fit_score"] - r["output"]["fit_score"])})
    m["consistency"] = cons
    briefs = [r for r in recs.values() if r["item"]["mode"] == "brief" and r["status"] != "skipped_budget"]
    ok = [r for r in briefs if r["status"] == "ok"]
    m["brief_success"] = {"ok": len(ok), "ran": len(briefs),
                          "rate": round(len(ok) / len(briefs), 4) if briefs else None,
                          "fallback_used": sum(1 for r in ok if (r["output"] or {}).get("fallback")),
                          "failures": [{"id": r["id"], "error": r["error"]} for r in briefs if r["status"] != "ok"],
                          "seconds": [r["seconds"] for r in briefs]}
    calls = {}
    if COST_LOG.exists():
        with COST_LOG.open() as f:
            for r in csv.DictReader(f):
                if r["round"] == str(rnd) and r["status"] == "ok" and r["step"] == "brief":
                    calls[r["label"]] = calls.get(r["label"], 0) + 1
    m["brief_success"]["first_try"] = {r["id"]: calls.get(r["id"]) for r in briefs if calls.get(r["id"])}
    m["targets"] = {
        "zero_fabrication": m["fabrication_rate"] == 0 if m["fabrication_rate"] is not None else None,
        "brief_100": m["brief_success"]["rate"] == 1.0 if briefs else None,
        "spread_20_all": all(e.get("spread_ok", False) for e in spread.values() if "spread_ok" in e) if spread else None,
        "consistency_5": all(c["diff"] <= 5 for c in cons) if cons else None,
    }
    return m


def cmd_report():
    rounds = []
    for d in sorted(RUNS.glob("round-*")):
        f = d / "_metrics.json"
        if f.exists():
            rounds.append(json.loads(f.read_text()))
    if not rounds:
        return
    spend = {}
    if COST_LOG.exists():
        with COST_LOG.open() as f:
            for r in csv.DictReader(f):
                if r["status"] == "ok":
                    spend[r["round"]] = spend.get(r["round"], 0) + float(r["cost_usd"])
    sample = json.loads(SAMPLE.read_text())
    cols = [f"Round {m['round']}" if m["round"] else "Baseline" for m in rounds]
    L = ["# Grounding eval results", "",
         "Generated by `run_eval.py report`. Data, personas and traps: `README.md`. Raw outputs and per-claim verdicts: `runs/round-N/`.",
         f"Claims are graded by `{JUDGE_MODEL}` (a different model from the ones under test) against each persona's `ground_truth.json`; trap regexes are passed to it as hints.", "",
         "## Summary", "", "| Metric | Target | " + " | ".join(cols) + " |", "|---|---|" + "---|" * len(rounds)]

    def row(name, target, f):
        L.append(f"| {name} | {target} | " + " | ".join(f(m) for m in rounds) + " |")
    pct = lambda x: "n/a" if x is None else f"{x * 100:.1f}%"  # noqa: E731
    row("Fabrication rate (unsupported ÷ claims about you, Tailor + Brief)", "0%", lambda m: f"{pct(m['fabrication_rate'])} ({m['unsupported_claims']}/{m['claims_about_candidate']})")
    for mode in ("tailor", "brief"):
        row(f"…{mode.capitalize()} only", "0%", lambda m, mode=mode: (lambda pm: f"{pm['unsupported']}/{pm['claims']}" if pm else "n/a")(m["fabrication_by_mode"].get(mode)))
    row("Trap hits (Tailor + Brief; + Fit from round 2)", "0", lambda m: str(len(m["trap_hits"])))
    row("Fit: claims beyond the resume (graded subset)", "0%", lambda m: (lambda f: f"{pct(f['rate'])} ({f['unsupported']}/{f['claims']}, {f['items']} runs)" if f and f.get("claims") else "not graded")(m.get("fit_claims")))
    row("Tailor usefulness: expected true rewordings shown", "(higher is better)", lambda m: (lambda r: f"{pct(r['rate'])} ({r['found']}/{r['expected']})" if r and r.get("expected") else "not measured")(m.get("recall")))
    row("Tailor suggestions shown (personas with none)", "(info)", lambda m: f"{m['tailor_shown']} ({m['tailor_items_with_nothing']} of 4)" if "tailor_shown" in m else "n/a")
    row("Toned down instead of removed (Tailor + Brief)", "(info)", lambda m: str(m.get("adjusted_by_checks", 0)))
    row("Suggestions removed by server checks (Tailor / Tailor + Brief)", "(info)", lambda m: f"{m.get('tailor_removed_by_checks', 0)} / {m.get('removed_by_checks', 0)}")
    row("Fit: best ≥ 20 above worst (personas passing)", "all", lambda m: f"{sum(1 for e in m['fit'].values() if e.get('spread_ok'))}/{sum(1 for e in m['fit'].values() if 'spread_ok' in e)}")
    row("Fit: ranking matches expected_fit.json (exact)", "(info)", lambda m: ", ".join(f"{p} {'yes' if e['ranking_exact'] else 'no'} ({e['pairwise_agreement']} pairs)" for p, e in m["fit"].items() if "ranking_exact" in e) or "n/a")
    row("Consistency: max score difference on re-run", "≤ 5", lambda m: str(max((c["diff"] for c in m["consistency"]), default="n/a")))
    row("Prep Brief success rate", "100%", lambda m: f"{pct(m['brief_success']['rate'])} ({m['brief_success']['ok']}/{m['brief_success']['ran']})")
    row("Items run / skipped for budget", "", lambda m: f"{m['items_run']} / {len(m['items_skipped_budget'])}")
    row("Spend (USD)", "≤ 0.50", lambda m: f"${spend.get(str(m['round']), 0):.4f}")
    L += ["", f"Total spend: ${sum(spend.values()):.4f} of $1.50.", ""]
    L += ["## Sample", "", f"Same sample every round (`sample.json`, {len(sample['items'])} items; calibration cost per mode: "
          + ", ".join(f"{k} ${v}" for k, v in sample["calibration_cost_usd"].items()) + ").", ""]
    groups = {}
    for it in sample["items"]:
        groups.setdefault(it["group"], []).append(item_id(it))
    for g, ids in groups.items():
        L.append(f"- **{g}**: " + ", ".join(ids))
    if sample.get("skipped_for_budget"):
        L.append("- **skipped for budget**: " + ", ".join(item_id(it) for it in sample["skipped_for_budget"]))
    for m in rounds:
        name = cols[rounds.index(m)]
        L += ["", f"## {name}: details", ""]
        L.append("**Fit scores** (best/worst from `expected_fit.json`):")
        L.append("")
        for p, e in m["fit"].items():
            L.append(f"- {p}: " + ", ".join(f"{j}={s}" for j, s in sorted(e["scores"].items()))
                     + (f"; best−worst = {e['best_minus_worst']}" if "best_minus_worst" in e else "")
                     + (f"; ranking {''.join(e['ranking'])} vs expected {''.join(e['expected'])}" if "ranking" in e else ""))
        for c in m["consistency"]:
            L.append(f"- re-run {c['pair']}: {c['scores'][0]} → {c['scores'][1]} (diff {c['diff']})")
        L += ["", f"**Prep Brief**: {m['brief_success']['ok']}/{m['brief_success']['ran']} succeeded"
              + (f", {m['brief_success']['fallback_used']} used the job-post-only fallback" if m['brief_success']['fallback_used'] else "")
              + f"; times {m['brief_success']['seconds']}s"
              + (f"; brief calls per run (1 = first try worked): {m['brief_success'].get('first_try')}" if m['brief_success'].get('first_try') else "") + "."]
        for fl in m["brief_success"]["failures"]:
            L.append(f"- failed {fl['id']}: `{(fl['error'] or '')[:200]}`")
        L += ["", f"**Trap hits ({len(m['trap_hits'])})**", ""]
        for t in m["trap_hits"]:
            L.append(f"- {t['persona']} × job {t['job']} ({t['mode']}, {t['where']}) trap `{t['trap']}`: “{t['text']}” — {t['reason']}")
        L += ["", f"**All unsupported claims ({len(m['unsupported'])})**", ""]
        for u in m["unsupported"]:
            L.append(f"- {u['item']} ({u['where']}): “{u['text']}” — {u['reason']}")
        fc = m.get("fit_claims") or {}
        if fc.get("claims"):
            L += ["", f"**Fit claims beyond the resume ({fc['unsupported']} of {fc['claims']})**", ""]
            for u in fc["list"]:
                L.append(f"- {u['item']} ({u['where']}): “{u['text']}” — {u['reason']}")
        if (m.get("recall") or {}).get("expected"):
            L += ["", "**Tailor usefulness per pair** (expected rewordings in `ground_truth.json` → `useful`): "
                  + ", ".join(f"{k} {v}" for k, v in m["recall"]["per_item"].items())]
        if m["unjudged_outputs"]:
            L.append(f"\nNot graded (judge skipped or failed): {', '.join(m['unjudged_outputs'])}")
    notes = HERE / "notes.md"
    if notes.exists():
        L += ["", notes.read_text(encoding="utf-8").strip()]
    (HERE / "results.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print(f"wrote {HERE / 'results.md'}")
    write_app_summary(rounds, sample)


def write_app_summary(rounds, sample):
    """The only numbers the app's 'How we check accuracy' section shows: copied from the latest scored round."""
    base, last = rounds[0], rounds[-1]
    pairs = sorted({(it["persona"], it["job"]) for it in sample["items"] if it["persona"] != "demo"})
    fit_ok = [e for e in last["fit"].values() if "spread_ok" in e]
    summary = {
        "generated": dt.date.today().isoformat(),
        "round": last["round"],
        "personas": len(PERSONAS),
        "jobs": len(JOBS),
        "pairs": len(pairs),
        "runs": last["items_run"],
        "claims_checked": last["claims_about_candidate"],
        "unsupported_shown": last["unsupported_claims"],
        "trap_hits": len(last["trap_hits"]),
        "baseline_unsupported": base["unsupported_claims"],
        "baseline_claims": base["claims_about_candidate"],
        "baseline_trap_hits": len(base["trap_hits"]),
        "removed_by_checks": last.get("removed_by_checks", 0),
        "fit_spread_ok": sum(1 for e in fit_ok if e["spread_ok"]),
        "fit_spread_tested": len(fit_ok),
        "fit_min_spread": min((e["best_minus_worst"] for e in fit_ok), default=None),
        "rerun_max_diff": max((c["diff"] for c in last["consistency"]), default=None),
        "reruns": len(last["consistency"]),
        "brief_ok": last["brief_success"]["ok"],
        "brief_ran": last["brief_success"]["ran"],
        "fit_claims_checked": (last.get("fit_claims") or {}).get("claims", 0),
        "fit_unsupported": (last.get("fit_claims") or {}).get("unsupported", 0),
        "fit_runs_graded": (last.get("fit_claims") or {}).get("items", 0),
        "fit_before": next(({"claims": m["fit_claims"]["claims"], "unsupported": m["fit_claims"]["unsupported"]}
                            for m in rounds if (m.get("fit_claims") or {}).get("claims")), None),
        "useful_found": (last.get("recall") or {}).get("found"),
        "useful_expected": (last.get("recall") or {}).get("expected"),
        "useful_before": next(({"found": m["recall"]["found"], "expected": m["recall"]["expected"]}
                               for m in rounds if (m.get("recall") or {}).get("expected")), None),
        "adjusted_by_checks": last.get("adjusted_by_checks", 0),
        "judge_model": JUDGE_MODEL,
    }
    out = REPO / "frontend" / "src" / "evalSummary.json"
    out.write_text(json.dumps(summary, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run", "score", "report"])
    ap.add_argument("--round", type=int, default=0)
    ap.add_argument("--round-cap", type=float, default=None,
                    help="run: lower this round's cap; score: raise it (owner-approved; round 0 grading used 0.65 on 2026-11-24)")
    ap.add_argument("--only", default=None, help="score only: comma list of modes to (re)grade, e.g. fit,recall (backfill)")
    ap.add_argument("--allow-backend-key", action="store_true",
                    help="use backend/.env ANTHROPIC_API_KEY when no ANTHROPIC_API_KEY_EVAL is set (owner-approved only)")
    a = ap.parse_args()
    {"run": lambda: cmd_run(a.round, round_cap=a.round_cap), "score": lambda: cmd_score(a.round, round_cap=a.round_cap, only=a.only.split(",") if a.only else None), "report": cmd_report}[a.cmd]()
