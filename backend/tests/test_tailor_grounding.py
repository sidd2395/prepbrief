"""Tailor grounding: every shown suggestion cites a real resume line and passes verification (fake AI, $0)."""
import json

import pytest

from services import ats_analyser, grounding
from tests.conftest import fake_message

RESUME = """Wei Ming Example
Backend Engineer | Singapore
- Used Kafka on one project to publish payout status events to the notifications service
- Contributed to the MySQL to PostgreSQL migration for the ledger service
- Built payment APIs in Java and Spring Boot handling 2 million requests a day
"""
JD = "Senior Backend Engineer at a made-up fintech. Kafka, PostgreSQL, Java. " * 3


def swap(line, phrase, new, reason="Same work, job post wording.", cat="tools"):
    return {"category": cat, "resume_line": line, "your_phrase": phrase, "job_post_phrase": new, "reason": reason}


def verdicts(*ok):
    return fake_message(json.dumps({"results": [{"id": i, "supported": v, "issue": "" if v else "upgrade", "corrected": ""}
                                                for i, v in enumerate(ok)]}))


def run(fake_ai, raw, *ok):
    fake_ai.push("tailor", fake_message(json.dumps(raw)))
    if ok:
        fake_ai.push("tailor_verify", verdicts(*ok))
    return ats_analyser.analyse_ats(JD, RESUME)


def test_only_sourced_verified_suggestions_are_shown(fake_ai):
    raw = {"swaps": [
        swap("Built payment APIs in Java and Spring Boot handling 2 million requests a day", "payment APIs", "payment services"),  # ok
        swap("Led the Kafka platform team", "Kafka platform", "event streaming platform"),  # line not on resume
        swap("Contributed to the MySQL to PostgreSQL migration for the ledger service", "Led", "Led"),  # phrase not in line
        swap("Used Kafka on one project to publish payout status events to the notifications service", "one project", "5 projects"),  # adds a number
        swap("Used Kafka on one project to publish payout status events to the notifications service", "Used Kafka", "Designed Kafka event architecture", reason="This cannot be validated from the resume."),
        swap("Contributed to the MySQL to PostgreSQL migration for the ledger service", "Contributed to", "Led", cat="seniority"),  # verifier rejects
    ], "rewrites": [
        {"resume_line": "- Used Kafka on one project to publish payout status events to the notifications service",
         "rewritten": "Used Kafka on one project to publish payout status events for the notifications service", "reason": "Clearer."},
    ]}
    out = run(fake_ai, raw, True, False, True)  # candidates after free checks: swap0, swap5, rewrite0
    shown = [s["jd_phrase"] for v in out["swaps"].values() for s in v]
    assert shown == ["payment services"]
    assert len(out["resume_rewrites"]) == 1
    assert out["resume_rewrites"][0]["original_bullet"].startswith("Used Kafka on one project")
    g = out["grounding"]
    assert g == {"checked": 7, "shown": 2, "adjusted": 0, "removed_unsourced": 2, "removed_unsupported": 3}
    assert len(out["removed"]) == 3 and all(r["resume_line"] and r["reason"] for r in out["removed"])
    assert "Nothing has been fabricated" not in out["important_note"]
    assert out["important_note"].startswith("Every suggestion is checked against a line in your resume. 5 suggestions were removed")


def test_verifier_sees_the_resulting_line_and_its_source(fake_ai):
    raw = {"swaps": [swap("Built payment APIs in Java and Spring Boot handling 2 million requests a day", "payment APIs", "payment services")], "rewrites": []}
    run(fake_ai, raw, True)
    step, params = fake_ai.calls[-1]
    assert step == "tailor_verify"
    item = json.loads(params["messages"][0]["content"])[0]
    assert item["claim"] == "Built payment services in Java and Spring Boot handling 2 million requests a day"
    assert item["source"].startswith("Built payment APIs")


def test_fails_closed_when_verification_cannot_run(fake_ai):
    raw = {"swaps": [swap("Built payment APIs in Java and Spring Boot handling 2 million requests a day", "payment APIs", "payment services")], "rewrites": []}
    fake_ai.push("tailor", fake_message(json.dumps(raw)))
    fake_ai.push("tailor_verify", fake_message("not json"))
    fake_ai.push("tailor_verify", fake_message("still not json"))
    with pytest.raises(RuntimeError):
        ats_analyser.analyse_ats(JD, RESUME)


def test_no_verifier_call_when_nothing_survives_free_checks(fake_ai):
    raw = {"swaps": [swap("Invented line", "x", "y")], "rewrites": []}
    out = run(fake_ai, raw)
    assert [c[0] for c in fake_ai.calls] == ["tailor"]
    assert out["grounding"]["removed_unsourced"] == 1
    assert "1 suggestion was removed" in out["important_note"]


@pytest.mark.parametrize("cited, expected", [
    ("Used Kafka on one project to publish payout status events to the notifications service", True),
    ("- used kafka on one project to publish payout status events to the notifications service.", True),
    ("Used Kafka on one project to publish payout status events to the notification service", True),  # near-exact
    ("Contributed to the MySQL to PostgreSQL migration", True),  # exact part of a line
    ("Led the MySQL to PostgreSQL migration for the ledger service", False),
    ("Kafka", False),  # too short to count as a citation
])
def test_find_source_line(cited, expected):
    assert (grounding.find_source_line(cited, RESUME) is not None) is expected


def test_adds_numbers():
    assert grounding.adds_numbers("mentored five designers", "Mentored 2 junior designers")
    assert not grounding.adds_numbers("Mentored two junior designers", "Mentored 2 junior designers")


def test_phrase_must_match_whole_words():
    assert not grounding.contains_phrase("Contributed to the migration for the ledger service", "Led")
    assert grounding.contains_phrase("Contributed to the migration for the ledger service", "ledger service")


def test_verifier_prompt_treats_ownership_and_audience_words_as_upgrades():
    s = grounding.VERIFY_SYSTEM
    for w in ("architecture", "board-level", "leadership", "internal meetings stay internal", "NONE", "When in doubt",
              "toned down", "RESUME", "Predictions about hiring outcomes", "level of generality"):
        assert w in s
