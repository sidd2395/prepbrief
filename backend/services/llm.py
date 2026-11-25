"""Single gateway for every Claude call the backend makes.

Modes
- live (default): call the API with ANTHROPIC_API_KEY.
- cache_first (eval runner only): return a cached response for an identical request,
  otherwise call the API and store the response. Used so re-running the eval only
  pays for requests whose prompt, inputs or settings changed.
- replay (dev only, REPLAY_MODE=1): serve cached real responses for known inputs and
  raise ReplayMissError for anything else. Never calls the API.

The cache key is a hash of the full request (model, system, messages, tools, limits),
so any prompt change produces a new key automatically.
"""
import contextlib
import contextvars
import datetime as _dt
import hashlib
import json
import os
from pathlib import Path
from typing import Callable, Iterable, List, Optional

import anthropic
from anthropic._models import construct_type
from anthropic.types import Message

_REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CACHE_DIR = _REPO_ROOT / "docs" / "eval" / "grounding" / "cache"


class LLMControlFlow(Exception):
    """Base for errors that retry loops must re-raise instead of retrying."""


class ReplayMissError(LLMControlFlow):
    """REPLAY_MODE is on and this exact request has no cached response."""


class BudgetSkip(LLMControlFlow):
    """The eval runner's budget hook refused this call."""


_state = {
    "mode": "live",
    "cache_dir": DEFAULT_CACHE_DIR,
    "api_key": None,  # None = read ANTHROPIC_API_KEY at call time
    "before": [],  # callables(step, params) -> None; may raise BudgetSkip
    "after": [],  # callables(step, params, message, info: dict) -> None
}
_label = contextvars.ContextVar("llm_label", default=None)
_replica = contextvars.ContextVar("llm_replica", default=None)


def configure(mode: Optional[str] = None, cache_dir=None, api_key: Optional[str] = None) -> None:
    if mode is not None:
        if mode not in ("live", "cache_first", "replay"):
            raise ValueError(f"unknown llm mode {mode}")
        _state["mode"] = mode
    if cache_dir is not None:
        _state["cache_dir"] = Path(cache_dir)
    if api_key is not None:
        _state["api_key"] = api_key


def mode() -> str:
    return _state["mode"]


def add_hooks(before: Optional[Callable] = None, after: Optional[Callable] = None) -> None:
    if before:
        _state["before"].append(before)
    if after:
        _state["after"].append(after)


@contextlib.contextmanager
def context(label: Optional[str] = None, replica: Optional[str] = None):
    """Tag calls made inside this block (eval runner: persona/job/mode, re-run index)."""
    t1 = _label.set(label)
    t2 = _replica.set(replica)
    try:
        yield
    finally:
        _label.reset(t1)
        _replica.reset(t2)


def cache_key(params: dict, redact: Iterable[str] = (), replica: Optional[str] = None, attempt: int = 0) -> str:
    blob = json.dumps(params, sort_keys=True, ensure_ascii=False, default=str)
    for r in redact:
        if r:
            blob = blob.replace(r, "<REDACTED>")
    if replica is None:
        replica = _replica.get()
    if replica:
        blob += f"\n#replica={replica}"
    if attempt:
        # a retry is a fresh sample, not the cached failure again
        blob += f"\n#attempt={attempt}"
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def _cache_path(key: str) -> Path:
    return Path(_state["cache_dir"]) / f"{key}.json"


def load_cached(key: str) -> Optional[Message]:
    p = _cache_path(key)
    if not p.exists():
        return None
    data = json.loads(p.read_text(encoding="utf-8"))
    # Build it the way the SDK builds live responses (lenient), so block types newer than the
    # pinned SDK (e.g. web search results) load instead of failing validation.
    return construct_type(type_=Message, value=data["response"])


def store(key: str, step: str, params: dict, message: Message, batch: bool = False) -> None:
    p = _cache_path(key)
    p.parent.mkdir(parents=True, exist_ok=True)
    record = {
        "key": key,
        "step": step,
        "label": _label.get(),
        "replica": _replica.get(),
        "model": params.get("model"),
        "batch": batch,
        "created": _dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds"),
        "request": params,
        "response": message.model_dump(mode="json"),
    }
    p.write_text(json.dumps(record, indent=1, ensure_ascii=False), encoding="utf-8")


def write_alias(alias: dict, key: str) -> None:
    ap = _alias_path(alias)
    ap.parent.mkdir(parents=True, exist_ok=True)
    ap.write_text(json.dumps({"key": key, "alias": alias}, ensure_ascii=False), encoding="utf-8")


# Request fields newer than the pinned SDK's create() signature go in the body as-is.
_EXTRA_BODY_KEYS = ("output_config",)


def sdk_kwargs(params: dict) -> dict:
    kw = {k: v for k, v in params.items() if k not in _EXTRA_BODY_KEYS}
    extra = {k: params[k] for k in _EXTRA_BODY_KEYS if k in params}
    if extra:
        kw["extra_body"] = extra
    return kw


def client() -> anthropic.Anthropic:
    key = _state["api_key"] or os.environ.get("ANTHROPIC_API_KEY")
    return anthropic.Anthropic(api_key=key)


def _alias_path(alias: dict) -> Path:
    blob = json.dumps(alias, sort_keys=True, ensure_ascii=False)
    return Path(_state["cache_dir"]) / f"alias-{hashlib.sha256(blob.encode('utf-8')).hexdigest()}.json"


def create_message(step: str, params: dict, redact: Iterable[str] = (), attempt: int = 0,
                   alias: Optional[dict] = None) -> Message:
    """Make (or replay) one Messages API call. `step` names the pipeline step for logs;
    `attempt` > 0 marks a retry of the same request (a separate cache entry).

    `alias` (optional) names the request by its user-visible inputs only (e.g. step +
    resume + job, without the optional Fit context). Replay falls back to it when the
    exact request isn't cached, so the demo works whichever tab the user opens first.
    """
    m = _state["mode"]
    key = cache_key(params, redact, attempt=attempt)
    if m in ("replay", "cache_first"):
        cached = load_cached(key)
        if cached is None and m == "replay" and alias is not None and not attempt:
            ap = _alias_path(alias)
            if ap.exists():
                cached = load_cached(json.loads(ap.read_text(encoding="utf-8"))["key"])
        if cached is not None:
            for fn in _state["after"]:
                fn(step, params, cached, {"key": key, "cached": True, "batch": False})
            return cached
        if m == "replay":
            raise ReplayMissError(step)
    for fn in _state["before"]:
        fn(step, params)
    message = client().messages.create(**sdk_kwargs(params))
    if m == "cache_first":
        store(key, step, params, message)
        if alias is not None and not attempt:
            write_alias(alias, key)
    for fn in _state["after"]:
        fn(step, params, message, {"key": key, "cached": False, "batch": False})
    return message


def text_of(message: Message) -> str:
    """Concatenate the text blocks of a response."""
    return "\n".join(b.text for b in message.content if getattr(b, "type", None) == "text")


def tool_input(message: Message, name: str) -> Optional[dict]:
    for b in message.content:
        if getattr(b, "type", None) == "tool_use" and b.name == name:
            return b.input
    return None


def env_flag(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in ("1", "true", "yes", "on")


_PROD_MARKERS: List[str] = [
    "RAILWAY_ENVIRONMENT", "RENDER", "FLY_APP_NAME", "K_SERVICE", "DYNO",
    "VERCEL", "AWS_EXECUTION_ENV", "ECS_CONTAINER_METADATA_URI", "KUBERNETES_SERVICE_HOST",
]
_DEV_ENVS = ("development", "dev", "local", "test")


def check_replay_allowed(environ=None) -> bool:
    """Return True if REPLAY_MODE should be on. Raise if it is requested outside dev.

    REPLAY_MODE needs an explicit APP_ENV of development/dev/local/test and no sign of a
    hosting platform. Anything else (including APP_ENV unset) refuses to start, so a
    stray REPLAY_MODE=1 in production can never serve canned answers.
    """
    env = os.environ if environ is None else environ
    if env.get("REPLAY_MODE", "").strip().lower() not in ("1", "true", "yes", "on"):
        return False
    app_env = env.get("APP_ENV", "").strip().lower()
    markers = [m for m in _PROD_MARKERS if env.get(m)]
    if app_env not in _DEV_ENVS or markers:
        raise RuntimeError(
            "REPLAY_MODE is dev-only. Refusing to start: set APP_ENV=development on a local "
            f"machine to use it (APP_ENV={app_env or 'unset'}, platform markers={markers or 'none'})."
        )
    return True
