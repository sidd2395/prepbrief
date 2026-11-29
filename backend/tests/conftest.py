import os
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
# Tests never call the real API: an unset or dummy key makes any accidental live call fail.
os.environ["ANTHROPIC_API_KEY"] = "test-key-not-real"

from anthropic.types import Message  # noqa: E402

from services import llm  # noqa: E402


def fake_message(text=None, tool=None, stop_reason="end_turn", model="claude-test"):
    """Build an anthropic Message the way the API would return it."""
    content = []
    if text is not None:
        content.append({"type": "text", "text": text})
    if tool is not None:
        name, data = tool
        content.append({"type": "tool_use", "id": "toolu_test", "name": name, "input": data})
    return Message.model_validate({
        "id": "msg_test", "type": "message", "role": "assistant", "model": model,
        "content": content, "stop_reason": stop_reason, "stop_sequence": None,
        "usage": {"input_tokens": 10, "output_tokens": 10},
    })


def all_supported(n=40):
    """A verifier reply that marks ids 0..n-1 as supported."""
    import json
    return fake_message(json.dumps({"results": [{"id": i, "supported": True, "issue": "", "corrected": ""} for i in range(n)]}))


@pytest.fixture
def fake_ai(monkeypatch):
    """Replace every Claude call with a scripted queue: fake_ai.push(step, message_or_exception).

    Each call pops the next entry queued for that step. Records calls in fake_ai.calls.
    """
    class Fake:
        def __init__(self):
            self.queues = {}
            self.calls = []

        def push(self, step, item):
            self.queues.setdefault(step, []).append(item)

        def __call__(self, step, params, redact=(), attempt=0, alias=None):
            self.calls.append((step, params))
            q = self.queues.get(step)
            if not q:
                raise AssertionError(f"unexpected AI call for step {step}")
            item = q.pop(0)
            if isinstance(item, BaseException):
                raise item
            return item

    fake = Fake()
    monkeypatch.setattr(llm, "create_message", fake)
    return fake
