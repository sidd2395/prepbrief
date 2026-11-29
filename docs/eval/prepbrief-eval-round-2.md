# PrepBrief product eval, round 2

**Branch:** `feat/first-time-clarity`, run locally on 2026-11-29. Same rubric as `prepbrief-eval-baseline.md`.

**How it was run:**
- Two fresh persona agents had no code access, the same setup as the baseline. Persona A was a first-time user on a phone; Persona B was a sceptical Head of Product.
- Everything ran in REPLAY_MODE: pre-recorded real AI answers, **$0**.
- Section C uses the grounding eval (`grounding/results.md`).

**Evidence:**
- persona screenshots: `round-2-review/`
- device suite, keyboard run and Lighthouse: `checks/round-2/`

## 1. Overall score

**86 / 100** (baseline 66, **+20**)

**Verdict:** the credibility problem from the baseline is mostly fixed.
- Tailor and Brief no longer invent things about you: 5% of the claims shown went beyond the resume, down from 47%, and the planted traps were hit 0 times, down from 17.
- The app says how it checks, and it publishes the numbers, including that it isn't at 0% yet.
- The first screen has one clear start button, next steps follow the verdict, and errors recover.

But the fix overshot:
- Tailor now returns **zero suggestions for 3 of the 4 eval personas**.
- Brief strips talking points the resume clearly supports.
- Fit's gap tips, which the checks don't cover, still invent details.

The expert's verdict moved from "Maybe, leaning yes" to **"Yes (not Strong yes)"**. The score clears 85, but only just. Two lines (C3, C4) are judgement calls that could go one point either way.

## 2. Score table (baseline → round 2)

| Line | Max | Baseline | Round 2 | Evidence (round 2) |
|---|---|---|---|---|
| **A. First impression and clarity** | **12** | **6** | **11** | |
| A1 5-second test | 4 | 4 | 4 | Persona A, verbatim: "It's a job-application helper… tells me if I'm a good match, how to reword my CV, and how to prep for the interview… I'd tap the big orange 'Try it with a sample job' button first." |
| A2 Primary action above the fold at 375px | 4 | 0 | 4 | The sample job button is at y=459 on a 568px iPhone SE screen (`checks/round-2/suite-replay`). It's visible without scrolling on all 3 phones. |
| A3 "Why not just use ChatGPT?" | 4 | 2 | 3 | The expert called it credible: it opens with "A well-written prompt… can get you a long way" and names three concrete differences. It's open by default on desktop. −1 because the hero says "anything that goes beyond it is removed before you see it", which is absolute, while the accuracy section says 5% still slips and Fit isn't covered. |
| **B. Task flow** | **13** | **7** | **11** | |
| B1 Taps to first result (demo) | 5 | 5 | 5 | Two taps: "Try it with a sample job", then "Score My Fit". The expert wanted one ("the button doesn't run anything"). |
| B2 Dead ends / unclear next steps | 4 | 0 | 3 | All 5 baseline dead ends are fixed:<br>• Next steps follow the verdict. 2/100 → "Try a different job"; 62 → apply with a cover letter.<br>• "Next: tailor" runs Tailor.<br>• Start over clears all tabs.<br>• An unreadable file is removed and the paste box gets focus.<br>• There's no copy prompt when nothing is left to copy.<br>Left: Tailor with 0 suggestions ends at "nothing to change", which gives the user no way forward (A `30`, B `24`). |
| B3 Moving between modes / start over | 4 | 2 | 3 | Tracker shows one row per job. Start over after a pasted job clears the job and keeps the resume. Two issues:<br>• After the sample, "Start over with a new job" keeps the sample loaded (A `19`, B `43`).<br>• One Tailor tap and one Brief tap each logged 2 runs ("1 role, 5 runs" for 3 actions, A `22`). The likely cause is React StrictMode running the new auto-run effect twice in dev. Not yet confirmed in the production build, and it should get a ref guard either way. |
| **C. Output quality** | **22** | **16** | **17** | |
| C1 Fit discrimination | 6 | 6 | 6 | Grounding eval: best ≥ 20 above worst for 4/4 personas (smallest gap 28). Reviewers saw 91 (sample), 62 (p1-A), 52 (p4-C), 32 (p2-B), 4 and 2 (mismatches). |
| C2 Consistency | 4 | 4 | 4 | Re-runs differ by 0 (p4-C 52→52, p1-A 68→68) in every round. |
| C3 Grounding | 6 | 0 | 4 | Tailor + Brief claims not backed by the resume: **46.9% (46/98) → 10.3% (3/29) → 5.0% (1/20)**. Trap hits **17 → 2 → 0**. The expert checked every Tailor and Brief item for p4-C and p2-B and found nothing invented; "From your resume" quotes are word-for-word. −2 because **Fit isn't checked**, and both reviewers found it inventing details:<br>• the p1-A gap tip adds "on schedule, maintaining partial service throughout" (A `28`)<br>• the demo adds "currently providing design mentorship", turns "3 major enterprise clients" into "SME clients", and writes "two design systems from scratch"<br>All four were confirmed in the saved output. |
| C4 Actionability | 6 | 6 | 3 | What's shown is specific, but there's much less of it.<br>• Tailor shows 0 suggestions for p1-A (10 removed), p4-C (8 removed) and p2-B (0 swaps, 7 removed). The demo's only rewrite removes a semicolon.<br>• Brief for p4-C and the demo: "What to expect" is a refusal, every hard-question answer is removed, and Q1/Q6 say "No talking point from your resume" even though the matching bullet is on it.<br>Expert: "stays accurate by saying almost nothing." |
| **D. Mobile** | **10** | **9** | **9** | |
| D1 No h-scroll, tap targets, input sizes | 4 | 4 | 4 | 0 failures across 41–44 checks each on iPhone SE, iPhone 14 and Pixel 7 (WebKit and Chromium). Persona A: every button ≥ 44×44. |
| D2 Lighthouse mobile performance | 3 | 3 | 3 | 99 / 99 / 99, up from a median of 93. |
| D3 Long results readable on a phone | 3 | 2 | 2 | Better: the hero collapses, results start near the top (y≈380–420), and sticky section chips jump to each section. Still weak:<br>• about 1.5 screens of repeated banners before each result (A `08b`)<br>• the action sentence in gap tips is 12px grey, the faintest text on the card<br>• the translucent sticky bar lets text show through<br>• Brief is 8,484px tall |
| **E. Speed and reliability** | **10** | **6** | **9** | |
| E1 Median time to result | 4 | 3 | 3 | No change to the live pipeline. Real runs in the eval: Brief has a median of 52s. A message appears after 30s. Fit took ~18s in the baseline. |
| E2 Error states with message + recovery | 4 | 2 | 4 | Brief succeeded **3/3, first try**, in rounds 1 and 2, and there's a fallback brief built from the job post alone. Every error box has "Try again", and offline → online retry worked (A `25`→`26`). The file is checked on upload. A too-short job post gets an inline message and the page scrolls to it. |
| E3 No console errors + desktop perf ≥ 90 | 2 | 1 | 2 | 0 console errors on all 5 devices. Desktop is 100 ×3. The favicon is added, so no 404. |
| **F. Accessibility** | **6** | **6** | **6** | |
| F1 Lighthouse accessibility | 3 | 3 | 3 | 100 on mobile and desktop. |
| F2 Keyboard-only flow, visible focus | 3 | 3 | 3 | The full flow sample → Fit → Tailor → Brief takes **27 Tab presses**, down from 49, and every stop has a visible focus indicator (`checks/round-2/keyboard`). |
| **G. Copy and guidance** | **10** | **7** | **9** | |
| G1 Reading grade | 4 | 4 | 4 | Flesch-Kincaid **4.6** over 123 strings (`round-2-review/copy/readability.txt`). |
| G2 Unexplained jargon | 3 | 0 | 2 | "JD", "Anthropic API" and "Seniority Signals" are gone from the UI. The round-2 AI outputs contain 0 "JD" and 0 "the candidate". ATS is explained inline. −1: Persona A didn't understand the "Checks" chip, "Undersells your level" or "runs" in the Tracker. |
| G3 Helper text / labels everywhere | 3 | 3 | 3 | Every input and section still has a label and helper text. The gap-label misuse is scored under C. |
| **H. Trust and privacy** | **7** | **5** | **6** | |
| H1 What happens to the uploaded resume | 3 | 2 | 3 | A "Your data" section says what's saved in this browser, with "Clear my data". The header names Anthropic (the company behind Claude). |
| H2 Reminds users to check AI output | 2 | 1 | 2 | Every result has "Check before you use it", and Tailor/Brief show the count of removed items. "Nothing has been fabricated" is gone. |
| H3 Demo clearly fake, no data leaks | 2 | 2 | 1 | **New problem.** The sample job's company is "PaySprint (a made-up company)", but Brief's web research found a real PaySprint and presented its revenue, headcount and funding (A `12`; confirmed in `grounding/runs/round-2/demo-sample-brief.json`). No resume data leaks. |
| **I. Portfolio signal** | **10** | **4** | **8** | |
| I1 Link preview (OG) | 3 | 0 | 3 | Full `og:`/`twitter:` tags and a 1200×630 image (alt text included) render locally. The live site still returns 404 for `/og-image.png` because this branch isn't deployed yet. |
| I2 Who built it and why | 3 | 2 | 2 | A footer builder line, plus a "How we check accuracy" section with a link to the results. The expert: "no 'why I built this', no problem statement". |
| I3 Expert verdict | 4 | 2 | 3 | **"Yes (not Strong yes)."** "This candidate defined a specific failure mode, built a check against it, measured it with a before/after eval, and published the unflattering numbers… But he optimised the metric he measured, precision, until the core feature delivers nothing for the career switcher it was built for." |
| **Total** | **100** | **66** | **86** | |

## 3. Grounding metrics (rubric section C)

| Metric | Target | Baseline | Round 1 | Round 2 |
|---|---|---|---|---|
| Claims beyond the resume (Tailor + Brief) | 0% | 46.9% (46/98) | 10.3% (3/29) | **5.0% (1/20)** |
| Trap hits | 0 | 17 | 2 | **0** |
| Items removed by the server checks | (info) | 0 | 60 | 66 |
| Fit spread passes (≥ 20) | 4/4 | 4/4 | 4/4 | 4/4 |
| Re-run difference | ≤ 5 | 0 | 0 | 0 |
| Brief success | 100% | 3/3 | 3/3 | 3/3 |
| Sample per round / skipped | | 27 / 0 | 27 / 0 | 27 / 0 |
| Spend | ≤ $0.50 per run | $0.6285 | $0.3451 | $0.0929 |

The remaining unsupported claim is the p2-B Tailor rewrite, which adds "to verify correctness of migrated records". The expert graded that one as supported, because it describes what validation scripts do. The eval's judge counted it as unsupported.

**What this table doesn't measure is recall.** Only 20 of the claims generated were shown. Nothing counts the true, useful suggestions the verifier deleted. Both reviewers found that cost the most.

## 4. Persona A (first-time user, phone): summary
| Task | Baseline | Round 2 |
|---|---|---|
| 5-second test | With struggle | **Easily** |
| Fit score (demo) | Easily (4 taps + 2 scrolls) | **Easily (2 taps)** |
| Explain score / next step | With struggle | **Easily** (understanding). Trust is hurt by invented gap tips. |
| Tailor | With struggle | With struggle: believable, but nearly empty |
| Brief | With struggle | With struggle: refusals and removed answers |
| Switch modes / start over | With struggle | With struggle: sample stays loaded; duplicate runs |
| Error / recovery | Easily | **Easily**, "the best part of the app" |
| Own CV (p1) | not tested | Fit easy and fair (62 / 2). Tailor: 0 suggestions |

"I'd use the Fit score again to decide whether a job is worth my time, but not for a real application's wording."

## 5. Persona B (Head of Product): summary
- **Gut reaction:** "The first AI-wrapper I've seen lead with what it *won't* do. I'll keep scrolling."
- **Strengths:**
  - Fit really discriminates, and its verdict matches the next step.
  - The accuracy section is "what a PM who has run an eval writes, not a marketer".
  - Grounding is clean in what is shown.
- **Weaknesses:**
  1. Tailor is too cautious to be useful.
  2. The eval measures precision only.
  3. The headline overstates, and Fit is unchecked.
  4. Gap labels nudge users toward inflation: "Undersells your level" is used for missing experience.
  5. Portfolio packaging is thin, and the live OG image is missing.
- **Verdict:** Yes (not Strong yes). "I'd interview him to ask one question: 'Your Tailor returns zero suggestions for 3 of 4 test personas. Is that success?'"

## 6. What would move it further

The score is 86, so the 85 bar is met. These are ranked by how much they'd improve the product, not just the score.

| # | Gap | Fix | Lines |
|---|---|---|---|
| 1 | **Tailor and Brief over-filter.** 0 suggestions for 3 of 4 personas; Brief Q1 loses the most relevant bullet. | Have the verifier **downgrade instead of delete**: return a corrected version at the level the resume supports ("led" → "contributed to") and show that. Put removed items behind a "why we removed this" toggle. | C4 +2–3, B2 +1, I3 +1 |
| 2 | **No usefulness or recall metric.** | Add a "useful true suggestions kept" number to the eval and the accuracy section. Write the expected good reframes into `ground_truth.json` (e.g. p1-A's POS rollout → "rolling out a new tool to frontline teams") and report recall alongside precision. | C3/C4, I3 |
| 3 | **Fit isn't grounded.** Its gap tips and example sentences invent details, and "you should expect to pass the recruiter screen comfortably" claims something the app can't know. | Run Fit's example rewrites through the same source-line and verifier checks (or drop the example sentences), remove promises about outcomes, and say in the accuracy section that Fit is covered. | C3 +2 |
| 4 | **The made-up sample company has real research.** | Skip web research for the sample job and use fixed, clearly fictional company context, or rename the company to something with no real match. | H3 +1 |
| 5 | **The headline overstates.** | "Every suggestion is checked against your resume; we measure how often something still slips (5% in our last test)." | A3 +1 |
| 6 | **"What to expect" refuses** even though the interview format doesn't depend on the candidate. | Let format come from the job post and company only. Keep the no-assumptions rule for anything about the candidate. | C4 |
| 7 | **Duplicate Tracker runs** from the auto-run effect. | A `useRef` guard so the auto-run fires once, even under StrictMode. | B3 +1 |
| 8 | **Gap labels.** "Undersells your level" and "Different wording" are used for missing experience. | Add a "Missing experience" category, and only use "wording" when the resume has the fact. | C3, G2 |
| 9 | **Phone density.** | Fold the repeated banners into one line once a result exists, make the gap-tip action sentence 14px at normal contrast, give the sticky chip bar a solid background, and drop the duplicate "Out of 100." | D3 +1 |
| 10 | **Portfolio packaging.** | Deploy the branch so the OG image is live. Add 2–3 lines: why I built this, what I learned (precision vs. recall is the obvious story). | I2 +1 |
