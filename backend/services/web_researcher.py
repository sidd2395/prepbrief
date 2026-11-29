import os
import json
import logging
import time
from datetime import date, datetime
from urllib.parse import urlparse

import anthropic

from services import llm

logger = logging.getLogger(__name__)

RESEARCH_MODEL = "claude-haiku-4-5-20251001"

_CACHE: dict = {}
_CACHE_TTL_SECONDS = 24 * 60 * 60


def _cache_key(company_name: str, company_location: str) -> str:
    return f"{company_name.lower().strip()}::{company_location.lower().strip()}"

RESEARCH_PROMPT = """You are a business analyst researching a company for a job candidate preparing for an interview.

Research the following company using web search and extract structured information:

Company Name: {company_name}
Location: {company_location}
Website: {company_url}

Search for current information about this company. Today's date is {today}. Focus on:
1. What they do: their core product or service and business model in plain language
2. Stage and size: funding stage, approximate employee count, any known revenue or volume metrics
3. Recent news: prioritise developments from the past 6 months. Anything older than 6 months should be treated as background context, not current intelligence. Label developments older than 12 months as background context only if nothing more recent is available.
4. Culture signals: how they talk about their team and values publicly, what they seem to look for in people based on their careers page or press

You MUST include a news_recency field in your response. Assess the recency of the news you found and set it to exactly one of these three string values:
- "current" if the most significant news is within the past 6 months
- "dated" if the most significant news is 6-12 months old
- "background" if only news older than 12 months could be found
Do not omit this field. Do not use any other value.

Return a JSON object with exactly these keys:
{{
  "what_they_do": "<2-3 sentences describing their core business>",
  "stage_and_size": "<funding stage, approximate team size, any traction metrics>",
  "recent_news": "<2-3 notable developments, prioritising the past 6 months. Label anything older than 6 months as background context.>",
  "culture_signals": "<2-3 sentences on how they present their culture and what they appear to value in people>",
  "news_recency": "<current | dated | background>"
}}

Return only valid JSON. No markdown fences, no extra text."""


def _extract_json(text: str) -> dict:
    """Parse the research JSON, tolerating a sentence before it or an unclosed code fence."""
    text = text.strip()
    if "```" in text:
        start = text.index("```") + 3
        if text[start:start + 4] == "json":
            start += 4
        end = text.find("```", start)
        text = text[start:end if end != -1 else len(text)].strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        first, last = text.find("{"), text.rfind("}")
        if first != -1 and last > first:
            return json.loads(text[first:last + 1])
        raise


def _fallback_result(company_name: str, company_location: str) -> dict:
    return {
        "what_they_do": f"{company_name} is a company based in {company_location}. Detailed information could not be retrieved automatically.",
        "stage_and_size": "Stage and size information not publicly available.",
        "recent_news": "No recent public news found.",
        "culture_signals": "Culture information not publicly available. Review their careers page and LinkedIn for signals.",
        "news_recency": "background",
    }


# Reserved for examples and tests (RFC 2606/6761): never a real company, so never search the web for them.
_RESERVED_TLDS = (".example", ".test", ".invalid", ".localhost")


def is_made_up_company(company_url: str) -> bool:
    host = urlparse(company_url if "://" in (company_url or "") else f"https://{company_url}").hostname or ""
    return host.endswith(_RESERVED_TLDS) or host in ("example.com", "example.org", "example.net")


def made_up_company_result(company_name: str) -> dict:
    return {
        "what_they_do": f"{company_name} is a made-up company used for this sample, so there is nothing real to "
                        "research. Use only what the job post says about it.",
        "stage_and_size": "Only what the job post says (it is a made-up company).",
        "recent_news": "None: this is a made-up company.",
        "culture_signals": "Only what the job post says (it is a made-up company).",
        "news_recency": "background",
    }


def research_company(company_name: str, company_location: str, company_url: str) -> dict:
    if is_made_up_company(company_url):
        return made_up_company_result(company_name)
    key = _cache_key(company_name, company_location)
    cached = _CACHE.get(key)
    if cached and (datetime.utcnow() - cached["ts"]).total_seconds() < _CACHE_TTL_SECONDS:
        logger.info("Returning cached research for: %s", company_name)
        return cached["result"]

    today = date.today().isoformat()
    prompt = RESEARCH_PROMPT.format(
        company_name=company_name,
        company_location=company_location,
        company_url=company_url,
        today=today,
    )

    logger.info("Starting web research for company: %s", company_name)

    messages = [{"role": "user", "content": prompt}]
    rate_limit_retries = 0

    for iteration in range(6):
        try:
            response = llm.create_message(
                "research",
                {
                    "model": RESEARCH_MODEL,
                    "max_tokens": 2048,
                    "tools": [{"type": "web_search_20250305", "name": "web_search"}],
                    "messages": messages,
                },
                # the date changes daily; keep replay/eval cache hits stable across days
                redact=[today],
            )
        except llm.LLMControlFlow:
            raise
        except anthropic.RateLimitError as exc:
            if rate_limit_retries < 3:
                rate_limit_retries += 1
                logger.warning("Rate limit hit, waiting 60 seconds before retry")
                time.sleep(60)
                continue
            logger.error("Rate limit exceeded after 3 retries during web research")
            return _fallback_result(company_name, company_location)
        except anthropic.APIError as exc:
            logger.error("Anthropic API error during web research: %s", exc)
            return _fallback_result(company_name, company_location)

        text_parts = []
        tool_use_blocks = []

        for block in response.content:
            if hasattr(block, "text") and isinstance(block.text, str) and block.text.strip():
                text_parts.append(block.text.strip())
            if getattr(block, "type", None) == "tool_use":
                tool_use_blocks.append(block)

        if response.stop_reason == "end_turn":
            text_content = "\n".join(text_parts)
            if text_content:
                try:
                    result = _extract_json(text_content)
                    _CACHE[key] = {"result": result, "ts": datetime.utcnow()}
                    return result
                except (json.JSONDecodeError, ValueError, KeyError) as exc:
                    logger.error("Failed to parse research JSON on iteration %d: %s", iteration, exc)
            return _fallback_result(company_name, company_location)

        if tool_use_blocks:
            messages.append({"role": "assistant", "content": [b.model_dump(mode="json", exclude_none=True) for b in response.content]})
            tool_results = [
                {
                    "type": "tool_result",
                    "tool_use_id": block.id,
                    "content": "Search executed.",
                }
                for block in tool_use_blocks
            ]
            messages.append({"role": "user", "content": tool_results})
            continue

        break

    logger.warning("Web research loop exhausted for %s, using fallback", company_name)
    return _fallback_result(company_name, company_location)
