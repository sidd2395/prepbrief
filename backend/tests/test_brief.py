"""Prep Brief reliability with a fake AI step: cut-off replies, bad JSON, and the job-post-only fallback."""
import json

import pytest

from services import brief_generator, web_researcher
from tests.conftest import fake_message

RESUME = "Jordan Testcase\nSenior Product Manager\n- Mentored 2 junior designers on user research\n- Ran 40 user interviews with nurses\n"
JD = "Senior PM at a made-up insurer. " * 10
RESEARCH = {"what_they_do": "Insurance.", "stage_and_size": "Series B", "recent_news": "None found.",
            "culture_signals": "Fast.", "news_recency": "background"}


def full_brief():
    tp = {"text": "You ran 40 user interviews with nurses.", "resume_line": "Ran 40 user interviews with nurses"}
    return {
        "company_context": {k: "x" for k in ("what_they_do", "stage_and_size", "recent_news", "culture_signals")},
        "interview_format": "Two rounds.",
        "interview_questions": [{"question": f"Q{i}", "rationale": "r", "talking_points": [tp]} for i in range(6)],
        "hard_questions": [{"question": "H", "why_they_ask": "w", "how_to_answer": "Say you ran 40 interviews.",
                            "resume_line": "Ran 40 user interviews with nurses"}] * 3,
        "questions_to_ask": ["a", "b", "c", "d"],
        "culture_signals": [{"signal": "Customer focus", "evidence": "You ran 40 user interviews.",
                             "resume_line": "Ran 40 user interviews with nurses"}] * 3,
    }


FALLBACK = {"interview_format": "Expect a case study.", "interview_questions": [{"question": "Why us?", "rationale": "r"}] * 5,
            "questions_to_ask": ["a", "b", "c"]}


def all_supported(n=40):
    return fake_message(json.dumps({"results": [{"id": i, "supported": True, "issue": ""} for i in range(n)]}))


def gen():
    return brief_generator.generate_brief(JD, "Shieldwise", "Singapore", "https://x.example", RESUME, RESEARCH)


def test_request_sends_whole_resume_and_enough_tokens():
    long_resume = RESUME + ("- another real bullet line\n" * 200)
    p = brief_generator.build_brief_request(JD, long_resume, RESEARCH)
    assert long_resume in p["messages"][0]["content"]
    assert p["max_tokens"] >= 8000
    assert p["output_config"]["format"]["type"] == "json_schema"


def test_cut_off_reply_is_retried(fake_ai):
    fake_ai.push("brief", fake_message(json.dumps(full_brief())[:500], stop_reason="max_tokens"))
    fake_ai.push("brief", fake_message(json.dumps(full_brief())))
    for _ in range(2):  # 16 checks: two verification chunks
        fake_ai.push("brief_verify", all_supported())
    out = gen()
    assert out["fallback"] is False
    assert len(out["interview_questions"]) == 6
    assert out["company_context"]["news_recency"] == "background"


def test_bad_json_twice_falls_back_to_job_post_brief(fake_ai):
    fake_ai.push("brief", fake_message('```json\n{"company_context": '))  # the old "substring not found" shape
    fake_ai.push("brief", fake_message("not json at all"))
    fake_ai.push("brief_fallback", fake_message(json.dumps(FALLBACK)))
    out = gen()
    assert out["fallback"] is True
    assert out["hard_questions"] == [] and out["culture_signals"] == []
    assert all(q["talking_points"] == [] for q in out["interview_questions"])
    assert out["company_context"]["what_they_do"] == "Insurance."


def test_fallback_failure_raises(fake_ai):
    for _ in range(2):
        fake_ai.push("brief", fake_message("nope"))
    for _ in range(2):
        fake_ai.push("brief_fallback", fake_message("{}", stop_reason="max_tokens"))
    with pytest.raises(RuntimeError):
        gen()


def test_research_parser_tolerates_preamble_and_unclosed_fence():
    data = {"what_they_do": "x", "stage_and_size": "y", "recent_news": "z", "culture_signals": "c", "news_recency": "dated"}
    assert web_researcher._extract_json("Here is what I found:\n" + json.dumps(data)) == data
    assert web_researcher._extract_json("```json\n" + json.dumps(data)) == data


def test_endpoint_returns_fallback_instead_of_500(fake_ai, monkeypatch):
    from fastapi.testclient import TestClient
    import main
    monkeypatch.setattr(main.limiter, "enabled", False)
    monkeypatch.setattr(main, "research_company", lambda *a: RESEARCH)
    for _ in range(2):
        fake_ai.push("brief", fake_message("nope"))
    fake_ai.push("brief_fallback", fake_message(json.dumps(FALLBACK)))
    r = TestClient(main.app).post("/api/v1/generate-brief", data={
        "job_description": JD, "company_name": "Shieldwise", "company_location": "Singapore",
        "company_url": "https://x.example", "resume_text": RESUME * 3})
    assert r.status_code == 200, r.text
    assert r.json()["fallback"] is True


def test_brief_drops_resume_facts_that_are_not_on_the_resume(fake_ai):
    b = full_brief()
    b["interview_questions"][0]["talking_points"] = [
        {"text": "You managed 2 designers.", "resume_line": "Managed a design team of 2"},  # not a resume line
        {"text": "You mentored 2 junior designers.", "resume_line": "Mentored 2 junior designers on user research"},
        {"text": "You mentored 5 designers.", "resume_line": "Mentored 2 junior designers on user research"},  # new number
    ]
    b["hard_questions"][0] = {**b["hard_questions"][0], "resume_line": "Led the FDA submission"}  # not on resume
    fake_ai.push("brief", fake_message(json.dumps(b)))
    # ids follow check order: tp(q0) mentored=0, then q1..q5 tps 1..5, hard questions..., culture...
    res = [{"id": i, "supported": True, "issue": ""} for i in range(40)]
    res[0] = {"id": 0, "supported": False, "issue": "x"}
    for _ in range(2):  # 16 checks: two verification chunks, each takes only its own ids
        fake_ai.push("brief_verify", fake_message(json.dumps({"results": res})))
    out = gen()
    assert out["interview_questions"][0]["talking_points"] == []
    assert out["hard_questions"][0]["how_to_answer"].startswith("We removed the suggested answer")
    g = out["grounding"]
    assert g["removed_unsourced"] == 3 and g["removed_unsupported"] == 1
    assert "removed" in g["note"]


def test_interview_format_that_assumes_experience_is_replaced(fake_ai):
    b = full_brief()
    b["interview_format"] = "Prepare a presentation on the AI product you shipped."
    fake_ai.push("brief", fake_message(json.dumps(b)))
    # 15 sourced checks (6 talking points, 3 answers, 3 hard questions, 3 culture) pass; the format check (id 15) fails
    res = [{"id": i, "supported": True, "issue": ""} for i in range(15)] + [{"id": 15, "supported": False, "issue": "assumes a shipped AI product"}]
    for _ in range(2):  # 16 checks: two verification chunks, each takes only its own ids
        fake_ai.push("brief_verify", fake_message(json.dumps({"results": res})))
    out = gen()
    items = [i for step, params in fake_ai.calls if step == "brief_verify" for i in json.loads(params["messages"][0]["content"])]
    fmt = [i for i in items if i["source"] == "NONE"]
    assert len(items) == 16 and len(fmt) == 1 and "AI product you shipped" in fmt[0]["claim"]
    assert out["interview_format"] == brief_generator.NO_FORMAT


def test_failed_check_falls_back_without_paying_for_a_new_brief(fake_ai):
    """Live 2026-11-30: the check's reply was cut off twice, and each failure re-generated the whole brief."""
    fake_ai.push("brief", fake_message(json.dumps(full_brief())))
    for _ in range(4):
        fake_ai.push("brief_verify", fake_message('{"results": [{"id": 0, "supp', stop_reason="max_tokens"))
    fake_ai.push("brief_fallback", fake_message(json.dumps(FALLBACK)))
    out = gen()
    assert out["fallback"] is True
    assert [c[0] for c in fake_ai.calls].count("brief") == 1
