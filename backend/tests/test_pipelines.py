"""Pipeline behaviour with a fake AI step (no API calls, $0)."""
import json

import pytest

from services import ats_analyser, brief_generator
from tests.conftest import all_supported, fake_message

FIT = {"fit_score": 64, "verdict": "moderate fit", "summary": "s", "top_reasons": ["a", "b", "c"],
       "gaps": [{"gap": "g", "gap_type": "keyword_mismatch", "coaching_tip": "t"}], "recommendation": "r"}


def test_fit_parses_fenced_json(fake_ai):
    fake_ai.push("fit", fake_message("```json\n" + json.dumps(FIT) + "\n```"))
    fake_ai.push("fit_verify", all_supported())
    assert ats_analyser.analyse_fit("jd " * 30, "resume " * 30)["fit_score"] == 64


def test_fit_retries_after_bad_json(fake_ai):
    fake_ai.push("fit", fake_message("{not json"))
    fake_ai.push("fit", fake_message(json.dumps(FIT)))
    fake_ai.push("fit_verify", all_supported())
    assert ats_analyser.analyse_fit("jd " * 30, "resume " * 30)["verdict"] == "moderate fit"
    assert [c[0] for c in fake_ai.calls] == ["fit", "fit", "fit_verify"]


def test_fit_gives_up_after_three_failures(fake_ai):
    for _ in range(3):
        fake_ai.push("fit", fake_message("nope"))
    with pytest.raises(RuntimeError):
        ats_analyser.analyse_fit("jd " * 30, "resume " * 30)


def test_prompts_are_cached_and_free_of_unbacked_claims():
    from services import brief_generator
    for p in (ats_analyser.build_fit_request("jd " * 30, "resume " * 30),
              ats_analyser.build_tailor_request("jd " * 30, "resume " * 30),
              brief_generator.build_brief_request("jd " * 30, "resume " * 30, {})):
        assert p["system"][0]["cache_control"] == {"type": "ephemeral"}
        text = p["system"][0]["text"]
        assert "Most candidates" not in text and "should be common" not in text
        assert "JD" not in text.replace('"JD"', "")
