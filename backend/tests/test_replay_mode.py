import json
import os
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from services import ats_analyser, llm
from services.ats_analyser import build_fit_request
from services.demo_resume import DEMO_RESUME
from tests.conftest import fake_message

BACKEND = Path(__file__).resolve().parents[1]
JD = "Senior Product Designer at a made-up fintech. " * 5


def test_replay_is_off_by_default():
    assert llm.check_replay_allowed({}) is False
    assert llm.check_replay_allowed({"REPLAY_MODE": "0", "APP_ENV": "development"}) is False


@pytest.mark.parametrize("env", [
    {"REPLAY_MODE": "1"},  # APP_ENV unset counts as not-dev
    {"REPLAY_MODE": "1", "APP_ENV": "production"},
    {"REPLAY_MODE": "true", "APP_ENV": "prod"},
    {"REPLAY_MODE": "1", "APP_ENV": "development", "RENDER": "true"},
    {"REPLAY_MODE": "1", "APP_ENV": "development", "RAILWAY_ENVIRONMENT": "production"},
])
def test_replay_refuses_outside_dev(env):
    with pytest.raises(RuntimeError, match="dev-only"):
        llm.check_replay_allowed(env)


def test_replay_allowed_in_dev():
    assert llm.check_replay_allowed({"REPLAY_MODE": "1", "APP_ENV": "development"}) is True


def _import_main(extra_env):
    env = {k: v for k, v in os.environ.items() if k not in ("REPLAY_MODE", "APP_ENV")}
    env.update(extra_env)
    return subprocess.run([sys.executable, "-c", "import main"], cwd=BACKEND, env=env,
                          capture_output=True, text=True)


def test_app_refuses_to_start_with_replay_in_production():
    r = _import_main({"REPLAY_MODE": "1", "APP_ENV": "production"})
    assert r.returncode != 0
    assert "REPLAY_MODE is dev-only" in r.stderr


def test_app_starts_normally_without_replay():
    assert _import_main({"APP_ENV": "production"}).returncode == 0


@pytest.fixture
def replay_client(tmp_path, monkeypatch):
    import main
    monkeypatch.setattr(main, "REPLAY_MODE", True)
    llm.configure(mode="replay", cache_dir=tmp_path)
    yield TestClient(main.app), tmp_path
    llm.configure(mode="live", cache_dir=llm.DEFAULT_CACHE_DIR)


def test_replay_miss_returns_clear_error(replay_client):
    client, _ = replay_client
    r = client.post("/api/v1/fit-score", data={"job_description": JD, "use_demo": "true"})
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "NOT_CACHED_IN_REPLAY_MODE"
    assert "replay mode" in r.json()["error"]["message"]


def test_replay_hit_serves_cached_output(replay_client, monkeypatch):
    client, cache_dir = replay_client
    monkeypatch.setattr(ats_analyser, "ground_fit", lambda data, resume: data)  # grounding is tested elsewhere
    fit = {"fit_score": 77, "verdict": "strong fit", "summary": "s", "top_reasons": ["a", "b", "c"],
           "gaps": [{"gap": "g", "gap_type": "keyword_mismatch", "coaching_tip": "t"}], "recommendation": "r"}
    params = build_fit_request(JD, DEMO_RESUME)
    llm.store(llm.cache_key(params), "fit", params, fake_message(json.dumps(fit)))
    r = client.post("/api/v1/fit-score", data={"job_description": JD, "use_demo": "true"})
    assert r.status_code == 200, r.text
    assert r.json()["fit_score"] == 77


def test_replay_never_calls_the_api(replay_client, monkeypatch):
    client, _ = replay_client
    def boom(*a, **k):
        raise AssertionError("API client must not be created in replay mode")
    monkeypatch.setattr(llm, "client", boom)
    r = client.post("/api/v1/tailor-resume", data={"job_description": JD, "use_demo": "true"})
    assert r.status_code == 409


def test_crlf_from_browser_forms_matches_cached_lf_request(replay_client, monkeypatch):
    client, _ = replay_client
    monkeypatch.setattr(ats_analyser, "ground_fit", lambda data, resume: data)
    jd = "Line one of a made-up job post.\nLine two with requirements and more words here."
    fit = {"fit_score": 50, "verdict": "moderate fit", "summary": "s", "top_reasons": ["a", "b", "c"],
           "gaps": [{"gap": "g", "gap_type": "keyword_mismatch", "coaching_tip": "t"}], "recommendation": "r"}
    params = build_fit_request(jd, DEMO_RESUME)
    llm.store(llm.cache_key(params), "fit", params, fake_message(json.dumps(fit)))
    r = client.post("/api/v1/fit-score", data={"job_description": jd.replace("\n", "\r\n"), "use_demo": "true"})
    assert r.status_code == 200, r.text


def test_parse_resume_rejects_scanned_pdf_without_ai(monkeypatch):
    import main
    monkeypatch.setattr(main.limiter, "enabled", False)
    pdf = (BACKEND.parent / "docs" / "eval" / "fixtures" / "resume-scanned-no-text.pdf").read_bytes()
    r = TestClient(main.app).post("/api/v1/parse-resume", files={"resume_file": ("scan.pdf", pdf, "application/pdf")})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "RESUME_UNREADABLE"
