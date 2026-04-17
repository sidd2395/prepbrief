import os
import json
import logging
from typing import Optional

import anthropic

logger = logging.getLogger(__name__)

DEMO_RESUME = """Sarah Tan
Senior UI/UX Designer | Singapore
sarah.tan@example.com | linkedin.com/in/sarahtan | +65 9123 4567

EXPERIENCE

Senior UI/UX Designer | Finmo (Fintech) | Singapore | Jan 2022 - Present
- Led end-to-end design for Finmo's payment orchestration dashboard, reducing average task completion time by 34% across 3 major enterprise clients handling $800M+ in annual transactions
- Established and maintained a 200+ component design system in Figma, enabling 4 cross-functional product squads to ship features 40% faster with fewer design-to-dev handoff errors
- Conducted 80+ moderated user research sessions (in-depth interviews, usability tests, contextual inquiry) with SME finance managers and treasury ops teams across Singapore, Indonesia, and the Philippines
- Integrated AI-assisted design tools (Galileo AI, Uizard, Figma AI) into the team's sprint workflow, cutting initial wireframe production time from 2 days to under 4 hours per flow
- Partnered with engineering leads to co-define component APIs and token structures, reducing ambiguity in handoffs by an estimated 50% and eliminating an entire category of QA bug

UI/UX Designer | Validus Capital (Fintech) | Singapore | Mar 2019 - Dec 2021
- Owned redesign of the borrower-facing loan application flow from research through launch, improving end-to-end completion rate from 61% to 84% and reducing support tickets by 30%
- Built Validus's first formal design system from scratch, standardising typography, color, spacing, motion, and interactive states across web and iOS; adopted by 3 product teams within 6 months
- Ran fortnightly design reviews with C-suite and board stakeholders; iterated on the investor portal based on direct feedback gathered from 12 high-net-worth users in facilitated sessions
- Mentored 2 junior designers; introduced structured weekly design critique sessions that were later adopted as a standing ritual across the full product team
- Ran 40+ guerrilla usability tests with SME owners at co-working spaces to validate borrower journey assumptions before development began

Product Designer | Holmusk (Healthtech) | Singapore | Jul 2017 - Feb 2019
- Designed clinical decision support interfaces for mental health professionals deployed across 3 hospital systems in Singapore and the US, serving over 200 clinicians daily
- Conducted field research with psychiatrists, psychologists, and care coordinators; translated complex multi-step clinical workflows into accessible, error-resistant digital tools under strict time constraints
- Created high-fidelity interactive prototypes in Figma and InVision for Series B investor demos that contributed to securing SGD 18M in funding
- Worked closely with the regulatory affairs team to ensure all interface designs met US FDA digital health guidance and Singapore MOH requirements, including audit trail and consent flow specifications
- Ran accessibility audits to WCAG 2.1 AA standard across all clinical interfaces, identifying and resolving 47 accessibility issues before first hospital deployment

SKILLS
Design Practice: User Research, Usability Testing, Journey Mapping, Service Design, Information Architecture, Interaction Design, Visual Design, Design Systems, Accessibility (WCAG 2.1)
Tools: Figma (expert), ProtoPie, Framer, Maze, Lookback, Hotjar, Miro, FigJam, Notion, Jira, Confluence, Galileo AI, Uizard, Midjourney (for concept exploration)
Collaboration: Agile/Scrum, Design Sprints, Stakeholder Facilitation, Cross-functional Team Leadership, Design Critique Facilitation, OKR Planning

EDUCATION
Bachelor of Arts (Honours), Interactive & Digital Media | National University of Singapore | 2017
Graduated top 10% of cohort; final year thesis on trust signals in financial interfaces awarded Best Project.

CERTIFICATIONS
Nielsen Norman Group UX Certification (Master Level) | 2021
Google UX Design Certificate | 2020"""


def get_resume(resume_text: Optional[str]) -> str:
    if resume_text and resume_text.strip():
        return resume_text.strip()
    return DEMO_RESUME


FIT_SCORE_PROMPT = """You are an experienced recruiter and hiring manager evaluating a candidate's fit for a role.

<job_description>
{job_description}
</job_description>

<resume>
{resume}
</resume>

Before scoring, reason through the following steps in order:
1. List every qualification the job description explicitly marks as required or mandatory.
2. For each required qualification, note whether the resume clearly demonstrates it, partially demonstrates it, or lacks it entirely.
3. Assess the overall match: consider skills alignment (tools, methodologies, domain knowledge), experience level and type, industry relevance, and any notable gaps or risks.
4. Only after completing steps 1-3, assign a score.

Return a JSON object with exactly this structure:
{{
  "fit_score": <integer 0-100>,
  "verdict": <"strong fit" | "moderate fit" | "weak fit">,
  "summary": "<2-3 sentences giving an honest overall read on the match>",
  "top_reasons": ["<specific reason 1>", "<specific reason 2>", "<specific reason 3>"],
  "gaps": [
    {{
      "gap": "<specific gap or risk area>",
      "gap_type": "<missing_experience | keyword_mismatch | seniority_signal>",
      "coaching_tip": "<2 sentences max. Reference the exact resume section and JD requirement. For keyword_mismatch: name the resume phrase and the JD phrase it should map to. For missing_experience: state whether the gap is critical and what the resume is missing relative to the JD requirement. For seniority_signal: name the specific bullet where ownership language is weak and how to reframe it.>"
    }},
    {{
      "gap": "...",
      "gap_type": "...",
      "coaching_tip": "..."
    }},
    {{
      "gap": "...",
      "gap_type": "...",
      "coaching_tip": "..."
    }}
  ],
  "recommendation": "<one direct sentence on whether and how confidently to apply>"
}}

Scoring guide: 70-100 = strong fit, 40-69 = moderate fit, 0-39 = weak fit.

Scoring calibration - apply these rules strictly:
- Score as a real recruiter would: critically and without generosity. Most candidates are not strong fits.
- A score of 70 or above means the candidate is genuinely competitive and likely to pass a recruiter screen - not merely thematically related to the role.
- Weight years of experience lightly. Minor gaps (1-2 years) should not significantly lower the score unless experience is explicitly a hard requirement.
- Hard-penalise missing mandatory qualifications. If the job description lists something as required and the resume lacks it, apply a meaningful score deduction.
- Scores below 50 should be common for weak matches. Do not cluster scores in the 55-70 range to soften the assessment - use the full scale.

Scoring anchors for calibration:
- A candidate with 80% of required skills, relevant industry experience, and matching seniority level = 75-85
- A candidate with 60% of required skills, adjacent industry experience, and one level below seniority = 50-65
- A candidate with 40% of required skills, unrelated industry, and significant seniority gap = 25-40
Apply these anchors consistently. Scores for the same resume and JD should not vary by more than 5 points across runs.

gaps: exactly 3 objects, each with gap (specific and honest), gap_type (one of missing_experience, keyword_mismatch, seniority_signal), and coaching_tip (2 sentences max referencing exact resume section and JD requirement — never generic).

Be honest and specific. Generic praise is not useful.
Return only valid JSON. No markdown fences, no extra text."""


ATS_PROMPT = """You are an ATS (Applicant Tracking System) specialist helping a candidate align their resume language with a job description.

<job_description>
{job_description}
</job_description>

<resume>
{resume}
</resume>

Your task is to find places where the candidate's resume uses different terminology from the job description to describe the same activity or experience. Every suggested swap must be a pure language change — the before and after must describe the exact same thing the candidate has already done.

Validation gate — apply this check before including any swap:
1. Read the AFTER phrase (the JD language).
2. Find explicit evidence in the resume that the candidate has performed exactly this activity.
3. If you cannot find clear evidence, skip the swap entirely. Do not include it.
4. If the AFTER phrase describes something the candidate has not done, it is fabrication — exclude it with no exceptions.

Rules you must follow:
- A swap is only valid if the before and after describe the exact same activity or experience
- Never suggest adding skills, tools, or responsibilities not demonstrated in the resume
- Return only swaps that pass the validation gate — never pad with questionable ones
- If only 2 honest swaps exist in a category, return 2. Do not force more.
- Keep each reason to one sentence maximum

Scan the job description section by section — requirements, responsibilities, qualifications, nice-to-haves, and any other sections present — before identifying swaps. Do not stop after scanning one section.

Group every swap into exactly one of these four categories:
- skills: hard skills, competencies, or methodologies
- tools: software, platforms, frameworks, or technologies
- responsibilities: duties, ownership areas, or deliverables
- seniority_signals: language indicating level, leadership, or scope

Also identify up to 4 resume bullets that would benefit from a full rewrite using JD language. A rewrite is valid only when:
- The original bullet describes genuine experience the candidate has
- The rewritten version is clearly stronger for this specific JD, not just different
- The same facts and achievements are preserved — nothing fabricated or added
- The tone and voice of the original are maintained

Return a JSON object with exactly this structure:
{{
  "swaps": {{
    "skills": [
      {{
        "your_phrase": "<exact phrase currently on resume>",
        "jd_phrase": "<equivalent phrase from the JD>",
        "reason": "<one sentence explaining why this swap helps with ATS matching>",
        "resume_evidence": "<short phrase quoting or paraphrasing the specific resume text that confirms the candidate has done this>"
      }}
    ],
    "tools": [],
    "responsibilities": [],
    "seniority_signals": []
  }},
  "resume_rewrites": [
    {{
      "original_bullet": "<exact bullet or sentence from the resume>",
      "rewritten_bullet": "<improved version using JD language, same experience, same tone>",
      "reason": "<one sentence explaining what changed and why it helps for this JD>"
    }}
  ],
  "important_note": "These suggestions only surface language differences for experience you already have. Nothing has been fabricated or added."
}}

Omit a category key entirely if it has no swaps. Omit resume_rewrites entirely if no bullets meet the bar. Return only valid JSON. No markdown fences, no extra text."""


def _extract_json(text: str) -> dict:
    text = text.strip()
    if "```json" in text:
        start = text.index("```json") + 7
        end = text.index("```", start)
        text = text[start:end].strip()
    elif "```" in text:
        start = text.index("```") + 3
        end = text.index("```", start)
        text = text[start:end].strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        # Fall back to extracting the outermost {...} block
        first = text.find("{")
        last = text.rfind("}")
        if first != -1 and last != -1 and last > first:
            return json.loads(text[first:last + 1])
        raise


def analyse_fit(job_description: str, resume_text: Optional[str]) -> dict:
    client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    resume = get_resume(resume_text)
    prompt = FIT_SCORE_PROMPT.format(job_description=job_description, resume=resume)

    logger.info("Starting fit score analysis")
    last_error = None

    for attempt in range(3):
        try:
            response = client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=1024,
                temperature=0.3,
                messages=[{"role": "user", "content": prompt}],
            )
            data = _extract_json(response.content[0].text)

            assert isinstance(data["fit_score"], int), "fit_score must be int"
            assert 0 <= data["fit_score"] <= 100, "fit_score out of range"
            assert data["verdict"] in ("strong fit", "moderate fit", "weak fit"), "invalid verdict"
            assert isinstance(data["top_reasons"], list) and len(data["top_reasons"]) == 3
            assert data.get("summary")
            assert data.get("recommendation")
            assert isinstance(data.get("gaps"), list) and len(data["gaps"]) >= 1
            for g in data["gaps"]:
                assert "gap" in g and "gap_type" in g and "coaching_tip" in g

            return data
        except Exception as exc:
            last_error = exc
            logger.error("Fit score attempt %d failed: %s", attempt + 1, exc)

    raise RuntimeError(f"Fit score failed after 3 attempts: {last_error}")


def analyse_ats(job_description: str, resume_text: Optional[str], shared_context: Optional[dict] = None) -> dict:
    client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    resume = get_resume(resume_text)
    prompt = ATS_PROMPT.format(job_description=job_description, resume=resume)

    if shared_context and shared_context.get("key_gaps"):
        gaps_str = ", ".join(shared_context["key_gaps"])
        prompt += f"\n\nFor consistency, the fit analysis identified these key gaps: {gaps_str}. Prioritise keyword swaps that address these gaps specifically."

    logger.info("Starting ATS analysis")
    last_error = None

    for attempt in range(3):
        try:
            response = client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=6000,
                messages=[{"role": "user", "content": prompt}],
            )
            raw = response.content[0].text
            logger.debug("ATS raw response attempt %d (first 500 chars): %s", attempt + 1, raw[:500])
            data = _extract_json(raw)

            assert "swaps" in data, "missing swaps key"
            swaps = data["swaps"]
            assert isinstance(swaps, dict) and len(swaps) >= 1, "swaps must be a non-empty object"
            for category, items in swaps.items():
                assert isinstance(items, list), f"swaps.{category} must be a list"
                for swap in items:
                    assert "your_phrase" in swap and "jd_phrase" in swap and "reason" in swap and "resume_evidence" in swap, \
                        f"swap in {category} missing required fields"
            rewrites = data.get("resume_rewrites", [])
            assert isinstance(rewrites, list), "resume_rewrites must be a list"
            for rw in rewrites:
                assert "original_bullet" in rw and "rewritten_bullet" in rw and "reason" in rw, \
                    "rewrite missing required fields"

            return data
        except Exception as exc:
            last_error = exc
            raw_preview = locals().get("raw", "")[:500]
            logger.error("ATS analysis attempt %d failed: %s | raw response: %s", attempt + 1, exc, raw_preview)

    raise RuntimeError(f"ATS analysis failed after 3 attempts: {last_error}")
