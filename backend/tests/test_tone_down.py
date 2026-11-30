"""Toning down instead of deleting, Fit grounding, and the made-up sample company (fake AI, $0)."""
import json

from services import ats_analyser, brief_generator, grounding, web_researcher
from tests.conftest import all_supported, fake_message

RESUME = """Priya Placeholder
Operations Manager | Singapore
- Led the rollout of a new vendor-provided POS system across 4 outlets, coordinating go-live dates with the vendor and outlet managers
- Mentored 2 junior designers on user research methods
- Coordinated with the landlord and contractors during a 3-week outlet renovation
"""
POS = "Led the rollout of a new vendor-provided POS system across 4 outlets, coordinating go-live dates with the vendor and outlet managers"
JD = "Product Operations Associate. Roll out new tools to frontline teams. " * 3


def reply(*rows):
    return fake_message(json.dumps({"results": [
        {"id": i, "supported": ok, "issue": "" if ok else "upgrade", "corrected": fix} for i, ok, fix in rows]}))


def test_overreaching_rewrite_is_toned_down_and_rechecked(fake_ai):
    raw = {"swaps": [], "rewrites": [
        {"resume_line": POS, "rewritten": "Owned the end-to-end rollout strategy for a new system across 4 outlets", "reason": "Matches the job post."}]}
    fake_ai.push("tailor", fake_message(json.dumps(raw)))
    toned = "Led the rollout of a new system to frontline teams across 4 outlets, coordinating go-live dates with the vendor"
    fake_ai.push("tailor_verify", reply((0, False, toned)))
    fake_ai.push("tailor_verify_recheck", reply((0, True, "")))
    out = ats_analyser.analyse_ats(JD, RESUME)
    rw = out["resume_rewrites"]
    assert len(rw) == 1 and rw[0]["rewritten_bullet"] == toned and rw[0]["adjusted"] is True
    assert rw[0]["reason"].startswith("Toned down")
    assert out["grounding"]["adjusted"] == 1 and out["grounding"]["removed_unsupported"] == 0
    assert "1 suggestion was toned down" in out["important_note"]
    # the recheck saw the toned-down text against the same resume line
    step, params = fake_ai.calls[-1]
    sent = json.loads(params["messages"][0]["content"])
    assert step == "tailor_verify_recheck" and sent == [{"id": 0, "claim": toned, "source": POS}]


def test_overreaching_swap_becomes_a_toned_down_rewrite(fake_ai):
    raw = {"swaps": [{"category": "responsibilities", "resume_line": POS, "your_phrase": "Led the rollout",
                      "job_post_phrase": "Owned the rollout strategy", "reason": "Job post wording."}], "rewrites": []}
    fake_ai.push("tailor", fake_message(json.dumps(raw)))
    fake_ai.push("tailor_verify", reply((0, False, POS.replace("a new vendor-provided POS system", "a new system"))))
    fake_ai.push("tailor_verify_recheck", reply((0, True, "")))
    out = ats_analyser.analyse_ats(JD, RESUME)
    assert sum(len(v) for v in out["swaps"].values()) == 0
    assert out["resume_rewrites"][0]["original_bullet"] == POS and out["resume_rewrites"][0]["adjusted"]


def test_correction_that_fails_the_recheck_or_adds_numbers_is_removed(fake_ai):
    raw = {"swaps": [], "rewrites": [
        {"resume_line": "Mentored 2 junior designers on user research methods", "rewritten": "Managed 2 designers", "reason": "x"},
        {"resume_line": "Coordinated with the landlord and contractors during a 3-week outlet renovation",
         "rewritten": "Delivered a 3-week renovation on schedule", "reason": "x"}]}
    fake_ai.push("tailor", fake_message(json.dumps(raw)))
    fake_ai.push("tailor_verify", reply((0, False, "Mentored designers on research methods (mid-level)"),
                                        (1, False, "Coordinated a 5-week renovation")))  # adds a number: never rechecked
    fake_ai.push("tailor_verify_recheck", reply((0, False, "")))
    out = ats_analyser.analyse_ats(JD, RESUME)
    assert out["resume_rewrites"] == []
    assert out["grounding"]["removed_unsupported"] == 2 and len(out["removed"]) == 2
    sent = json.loads(fake_ai.calls[-1][1]["messages"][0]["content"])
    assert [i["id"] for i in sent] == [0]


def test_punctuation_only_rewrite_is_not_shown(fake_ai):
    line = "Mentored 2 junior designers on user research methods"
    raw = {"swaps": [], "rewrites": [{"resume_line": line, "rewritten": line + ".", "reason": "Tidier."}]}
    fake_ai.push("tailor", fake_message(json.dumps(raw)))
    out = ats_analyser.analyse_ats(JD, RESUME)
    assert out["resume_rewrites"] == [] and [c[0] for c in fake_ai.calls] == ["tailor"]



def test_tone_down_back_to_the_original_line_is_listed_as_removed(fake_ai):
    """Real round-3 case: the toned-down text was just the original line. It used to vanish with no reason."""
    raw = {"swaps": [{"category": "responsibilities", "resume_line": POS, "your_phrase": "Led the rollout",
                      "job_post_phrase": "Owned the rollout strategy", "reason": "Job post wording."}], "rewrites": []}
    fake_ai.push("tailor", fake_message(json.dumps(raw)))
    fake_ai.push("tailor_verify", fake_message(json.dumps({"results": [
        {"id": 0, "supported": False, "issue": "'Owned' is an ownership upgrade.", "corrected": POS}]})))
    fake_ai.push("tailor_verify_recheck", reply((0, True, "")))
    out = ats_analyser.analyse_ats(JD, RESUME)
    assert out["resume_rewrites"] == [] and sum(len(v) for v in out["swaps"].values()) == 0
    assert out["grounding"]["removed_unsupported"] == 1
    assert out["removed"] == [{"resume_line": POS, "reason": "'Owned' is an ownership upgrade. " + ats_analyser.REVERTED_REASON}]
    assert "1 was removed" in out["important_note"] or "1 suggestion was removed" in out["important_note"]

FIT = {"fit_score": 62, "verdict": "moderate fit", "summary": "You rolled out a POS system.",
       "top_reasons": ["You led a POS rollout across 4 outlets.", "You delivered a renovation on schedule.", "You mentored designers."],
       "gaps": [{"gap": "No Jira experience", "gap_type": "keyword_mismatch", "coaching_tip": "Say you used Jira."},
                {"gap": "Leadership wording", "gap_type": "seniority_signal", "coaching_tip": "Say you led the rollout."},
                {"gap": "No SQL", "gap_type": "missing_experience", "coaching_tip": "Be honest that you have not used SQL."}],
       "recommendation": "Apply: you should expect to pass the recruiter screen comfortably."}


def test_fit_is_checked_against_the_whole_resume(fake_ai):
    fake_ai.push("fit", fake_message(json.dumps(FIT)))
    # ids: 0 summary, 1 recommendation, 2-4 reasons, 5-7 tips, 8-9 label checks (only for the two non-missing gaps)
    fake_ai.push("fit_verify", reply(
        (0, True, ""), (1, False, ""), (2, True, ""), (3, False, "You coordinated a 3-week renovation."), (4, True, ""),
        (5, False, ""), (6, True, ""), (7, True, ""), (8, False, ""), (9, True, "")))
    fake_ai.push("fit_verify_recheck", reply((3, True, "")))
    out = ats_analyser.analyse_fit(JD, RESUME)
    step, params = fake_ai.calls[1]
    body = params["messages"][0]["content"]
    assert step == "fit_verify" and body.startswith("<resume>") and RESUME.strip() in body
    assert out["recommendation"] == ats_analyser.FIT_RECOMMENDATION_FALLBACK["moderate fit"]
    assert out["top_reasons"][1] == "You coordinated a 3-week renovation."
    assert out["gaps"][0]["coaching_tip"] == ats_analyser.FIT_TIP_FALLBACK
    assert out["gaps"][0]["gap_type"] == "missing_experience"  # resume doesn't show Jira: not a wording gap
    assert out["gaps"][1]["gap_type"] == "seniority_signal"
    assert out["fit_score"] == 62 and out["verdict"] == "moderate fit"  # the score is never touched
    assert out["grounding"] == {"checked": 8, "adjusted": 1, "removed_unsupported": 2, "relabelled": 1}


def test_fit_fails_closed_when_the_check_cannot_run(fake_ai):
    import pytest
    fake_ai.push("fit", fake_message(json.dumps(FIT)))
    fake_ai.push("fit_verify", fake_message("not json"))
    fake_ai.push("fit_verify", fake_message("still not json"))
    with pytest.raises(RuntimeError):
        ats_analyser.analyse_fit(JD, RESUME)


def test_brief_format_is_toned_down_not_refused(fake_ai):
    data = {"company_context": {"what_they_do": "x", "stage_and_size": "x", "recent_news": "x", "culture_signals": "x"},
            "interview_format": "Expect a case round where you will walk through the POS platform you architected.",
            "interview_questions": [{"question": "Q", "rationale": "R", "talking_points": [{"text": "You led a POS rollout across 4 outlets.", "resume_line": POS}]}],
            "hard_questions": [], "questions_to_ask": ["a", "b"], "culture_signals": []}
    fake_ai.push("brief_verify", reply((0, True, ""), (1, False, "Expect a case round where you walk through a rollout you worked on.")))
    fake_ai.push("brief_verify_recheck", reply((1, True, "")))
    out = brief_generator.ground_brief(data, RESUME)
    assert out["interview_format"] == "Expect a case round where you walk through a rollout you worked on."
    assert out["interview_questions"][0]["talking_points"] == ["You led a POS rollout across 4 outlets."]


def test_made_up_company_is_never_researched(fake_ai):
    for url in ("https://paysprint.example", "paysprint.test", "https://example.com/jobs"):
        r = web_researcher.research_company("PaySprint", "Singapore", url)
        assert "made-up company" in r["what_they_do"]
    assert fake_ai.calls == []
    assert not web_researcher.is_made_up_company("https://paysprint.io")


def test_sample_job_uses_a_reserved_domain():
    from pathlib import Path
    src = (Path(__file__).resolve().parents[2] / "frontend" / "src" / "demoData.js").read_text()
    import re
    url = re.search(r"companyUrl:\s*'([^']*)'", src).group(1)
    assert web_researcher.is_made_up_company(url), url


def test_change_note_wording():
    assert grounding.change_note(0, 1) == "1 suggestion was removed because it went beyond what your resume says."
    assert grounding.change_note(2, 3) == ("2 suggestions were toned down to match what your resume says, and 3 were "
                                          "removed because they went beyond it.")
    assert grounding.change_note(0, 0) == ""


def test_large_batches_are_checked_in_chunks_that_only_accept_their_own_ids(fake_ai):
    items = [{"id": i, "claim": f"claim {i}", "source": "NONE"} for i in range(25)]
    # every reply covers all 25 ids plus a stray id 99: each chunk keeps only its own ids
    reply_all = {"results": [{"id": i, "supported": True, "issue": "", "corrected": ""} for i in range(25)]
                 + [{"id": 99, "supported": False, "issue": "stray", "corrected": ""}]}
    for _ in range(3):
        fake_ai.push("verify", fake_message(json.dumps(reply_all)))
    out = grounding.verify(items)
    sizes = sorted(len(json.loads(p["messages"][0]["content"])) for _, p in fake_ai.calls)
    assert sizes == [1, 12, 12] and len(out) == 25 and all(v["supported"] for v in out.values())


def test_cut_off_verification_reply_is_an_error_not_a_parse_failure(fake_ai):
    for _ in range(2):
        fake_ai.push("verify", fake_message('{"results": [', stop_reason="max_tokens"))
    try:
        grounding.verify([{"id": 0, "claim": "x", "source": "NONE"}])
        raise AssertionError("should fail closed")
    except RuntimeError as e:
        assert "cut off" in str(e)
