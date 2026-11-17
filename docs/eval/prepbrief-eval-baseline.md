# PrepBrief baseline product eval

**Branch:** `feat/first-time-clarity`, run locally on 2026-11-17 (backend :8010 with real `.env`, frontend Vite :3000, Lighthouse against a production build served by `vite preview`).
**Real AI runs used:** 12 of 15: 5 by the orchestrator, 3 by Persona A, 4 by Persona B.
**Evidence:** everything referenced lives under `docs/eval/baseline/`. The scripts that produced it are in `docs/eval/scripts/`.

## 1. Overall score

**66 / 100**

**Verdict:** the plumbing is solid: mobile layout, accessibility, speed, a clear fit score that tells good and bad matches apart. But the one thing a sceptic will test, whether the AI tells the truth about your resume, fails. Tailor invented facts in both independent tests while claiming "Nothing has been fabricated". Prep Brief misstates the resume and failed 1 of 3 runs. The first screen on a phone also has no obvious place to start. The expert's verdict: "Maybe, leaning yes for a first screen".

## 2. Score table

| Line | Max | Score | Evidence |
|---|---|---|---|
| **A. First impression and clarity** | **12** | **6** | |
| A1 5-second test | 4 | 4 | Persona A, verbatim: "It checks how well my resume matches a job, helps me reword my resume for it, and preps me for the interview." That's correct. (`persona-a/01-first-screen.png`) |
| A2 Primary action above the fold at 375px | 4 | 0 | The first viewport contains only the hero, three non-tappable "how it works" cards and the mode tabs (`layout/375-landing-viewport.png`). The submit button is at y=1956px with an 844px viewport (`layout/layout-audit.json` → `aboveFold`). Persona A: "I don't see a big 'Start' button, so I'd probably scroll… the boxes look like buttons." |
| A3 "Why not just use ChatGPT?" | 4 | 2 | An answer exists ("Why not just use AI or existing tools?"), but it is collapsed at the bottom of the page and generic ("No structure, no validation, no memory"). Its claimed advantage (validation) is contradicted by the Tailor fabrications in C3. Expert: "the answer is a strawman… never says what PrepBrief does instead"; "a good ChatGPT Project with a saved prompt gets about 70% of the way." |
| **B. Task flow** | **13** | **7** | |
| B1 Taps to first result (demo) | 5 | 5 | Fit takes 3 taps: "Use a sample job posting", then "Try with demo resume", then submit. Tailor and Brief take 4 (plus the tab). Measured at all 4 widths (`layout/layout-audit.json` → `tapsToFirstResult`). |
| B2 Dead ends / unclear next steps | 4 | 0 | Five found:<br>(1) The Fit result says "Do not apply", but the primary button is "Next: tailor my resume to this job" (`persona-a/08-results.png`).<br>(2) "Next: tailor" only switches tab; you must scroll and press again (`persona-a/13`, `14`).<br>(3) "Start over" resets only the current tab; Brief still shows the old result (`persona-a/29`, `30`).<br>(4) The unreadable-file error says "paste your resume text instead", but the textarea is locked until you remove the file, and the remove button is off-screen (`errors-keyboard/error-unreadable-file.png`).<br>(5) "Copy the swaps… you agree with" appears when there are no valid swaps (`persona-a/18`). |
| B3 Moving between modes / start over | 4 | 2 | Tabs keep their results and inputs carry over (good). But start over is partial, and the Tracker splits one job into "Unknown / Unknown Role" and "Ninja Van" (`persona-a/28-track-tab.png`). |
| **C. Output quality** | **22** | **16** | |
| C1 Fit discrimination | 6 | 6 | Matching JD scored **91**; mismatched JD (Go/Kubernetes) scored **4**. The difference is **87** points (`ai-runs/fit-match-1.json`, `fit-mismatch.json`). |
| C2 Consistency | 4 | 4 | Matching JD scored 91 then **91** (difference 0). Persona B independently got 91 on the sample job. Caveat: 2 of the 3 gaps listed changed between runs (Malaysia vs FX/reconciliation). |
| C3 Grounding (Tailor, matching JD) | 6 | 0 | **3 clear fabrications + 3 unsupported embellishments** in 13 suggestions (table in appendix C). Examples:<br>• "Mentored 2 junior designers" becomes "Mentor two mid-level designers".<br>• "payment orchestration dashboard" becomes "payments and treasury dashboard".<br>• The resume metric is replaced with the employer's own "grow from two to five product squads".<br>The output then states "Nothing has been fabricated or added." In Persona A's run, a swap the model itself marked as not validated ("Coordinate with vendors…") was displayed as a bold "CHANGE IT TO" (`persona-a/16-tailor-result.png`). In Persona B's independent run (a PM job post), Tailor turned FDA/MOH healthtech compliance into "MAS regulatory requirements for AI in financial services", internal board reviews into "Present to C-suite customers", and design ownership into "Own the roadmap" (`persona-b/laptop-09-tailor.png`). It also leaked prompt text ("After applying the validation gate strictly…"). |
| C4 Actionability | 6 | 6 | **44 of 50 recommendations (88%) are specific** across Fit (8/8), Tailor (13/13) and Brief (23/29). Classification is in appendix D. |
| **D. Mobile** | **10** | **9** | |
| D1 No h-scroll, tap targets, input sizes (375/390) | 4 | 4 | At 375, 390 and 768 across landing, all 3 results and the Tracker: horizontal overflow 0, tap targets under 44px 0, inputs under 16px 0 (`layout/layout-audit.json`). |
| D2 Lighthouse mobile performance | 3 | 3 | Median **93** of 3 runs (62 / 93 / 93; the first was a cold start). Localhost production build, no CDN. |
| D3 Long results readable on a phone | 3 | 2 | No text under 12px and no overflow. But the Tailor result page is 8,437px and Brief is 8,980px at 375px (about 10 screens), with no section jump links. The hero and how-it-works cards stay above the results on every tab switch (Persona A, confusion #17). |
| **E. Speed and reliability** | **10** | **6** | |
| E1 Median time to result | 4 | 3 | Runs took 18.6s, 19.0s and 14.9s (Fit), 32.1s (Tailor) and 51.3s (Brief), a **median of 19.0s**. That earns 2, plus 1 because step-by-step loading with time estimates makes the wait acceptable (Persona A: "Good step-by-step loading"). |
| E2 Error states with message + recovery | 4 | 2 | Reliability note: Prep Brief failed 1 of 3 real runs (Persona B). It returned HTTP 500 after 2m44s because all 3 retries hit a JSON-fence parse error (`substring not found` in the backend log), and the user saw a generic "hiccup" with no fallback. 4 of 5 error states pass. Network down, AI failure, rate limit and JD too short each say what happened and what to do. Unreadable file fails: its instruction can't be followed without first finding the off-screen remove button, and the file isn't checked at upload (Persona A #18). No error box has a "Try again" control. (`errors-keyboard/`) |
| E3 No console errors + desktop perf ≥ 90 | 2 | 1 | Desktop performance is 99/99/100. App flows logged 0 console errors, but Lighthouse logs a `/favicon.ico` 404 (there's no icon link in `index.html`). |
| **F. Accessibility** | **6** | **6** | |
| F1 Lighthouse accessibility | 3 | 3 | 100 mobile and desktop (landing page only). |
| F2 Keyboard-only flow, visible focus | 3 | 3 | The full flow works by keyboard: sample job → demo preview (Esc closes, focus returns) → demo → Fit result → next-step → Tailor result. All 48 focus stops have a visible indicator (`errors-keyboard/keyboard-focus-next-step.png`). It takes 49 Tab presses and there's no skip link. |
| **G. Copy and guidance** | **10** | **7** | |
| G1 Reading grade | 4 | 4 | Flesch-Kincaid **4.9** over 92 UI prose strings (`copy/readability.txt`; heuristic syllable counter). The hardest string is the Culture Fit Signals subtext (grade 13.9). |
| G2 Unexplained jargon | 3 | 0 | **3 in UI copy:**<br>• "JD" (Culture Fit Signals subtext)<br>• "Anthropic API" (privacy line)<br>• "Seniority Signals" (Tailor category)<br>AI output also says "the JD…" throughout, plus "3PL" (Persona A #7). ATS is explained in both places it appears. |
| G3 Helper text / labels everywhere | 3 | 3 | Every input has a label, a required/optional marker and a tooltip or helper. Every score and section has a subtitle. One flaw: the gaps subtitle promises "a tip on what to do", but some cards contain verdicts (Persona A #7). |
| **H. Trust and privacy** | **7** | **5** | |
| H1 What happens to the uploaded resume | 3 | 2 | "Your data is sent to the Anthropic API and is never stored on our servers" and "Your resume is sent securely to the AI…". Not disclosed: pasted resume text and full results are saved in the browser (localStorage, Tracker), and there's no "clear my data" option. |
| H2 Reminds users to check AI output | 2 | 1 | Tailor says "Only change what is true for you" and "adjust them to sound like you". Fit and Brief have no reminder. Tailor's own note asserts "Nothing has been fabricated", which undermines the reminder. |
| H3 Demo clearly fake, no data leaks | 2 | 2 | "It's a made-up profile" (modal); "a made-up company" (sample job). Backend logs contained 0 resume strings; browser console had 0 errors. |
| **I. Portfolio signal** | **10** | **4** | |
| I1 Link preview (OG) | 3 | 0 | No `og:*` or `twitter:*` tags, and no image. Only `<title>` and a meta description. A shared link will show a bare URL or a generic card. |
| I2 Who built it and why | 3 | 2 | The footer says "Built by Siddarth Ramesh" (LinkedIn, 200) and "Product decision log on GitHub" (200). The *why* isn't stated anywhere in the product itself. |
| I3 Expert verdict | 4 | 2 | **"Maybe, leaning yes for a first screen."** For: "taste, scope discipline, a candid Fit model and attention to user confusion". Against: "shipped AI that makes things up while claiming otherwise, a broken headline feature, unsourced claims". "I'd screen him and ask 'how do you know Tailor doesn't hallucinate?' An eval set with numbers would make it a strong yes." (`persona-b/report.md`) |

## 3. Layman walkthrough (Persona A, 390px, no code access)

Full report: `baseline/persona-a/report.md` (32 screenshots).

| Task | Result |
|---|---|
| 1. 5-second test | With struggle. The purpose was correct; the starting point was unclear. |
| 2. Fit score (demo) | Easily: 4 taps + 2 scrolls with a pasted job, about 15s. |
| 3. Explain score and next step | With struggle. The score is understood, but "Do not apply" contradicts the "Next: tailor" button. |
| 4. Tailor | With struggle. A rejected swap is shown as a recommendation. |
| 5. Interview prep | With struggle. Company, location and URL are only required at this step. "The most useful part of the app." |
| 6. Switch modes / start over | With struggle. Start over is partial and the Tracker shows duplicates. |
| 7. Error and recovery | Easily (offline). The scanned PDF was accepted silently at upload. |

**Top confusion points**
1. **Blocker:** Tailor showed "CHANGE IT TO: Coordinate with vendors and resolve service issues" under a "1 suggestion" badge. The "cannot be validated" note is in small grey text below. "Stressed and skimming, I'd have copied it."
2. The Fit verdict "Do not apply" sits right above the primary "Next: tailor my resume to this job →" button.
3. On a phone, the first screen has two numbered sequences (how-it-works cards and Fit > Tailor > Brief), the cards look tappable, and there's no start button.
4. Brief suddenly demands company, location and an `https://` URL that Fit and Tailor never asked for.
5. "Start over" doesn't start over, and the Tracker splits one job into two rows.

## 4. Expert review (Persona B: Head of Product, 390px then 1440px, no code access)
Full review: `baseline/persona-b/report.md` (19 screenshots).

**Gut reaction (phone):** "Clean, doesn't look like a Bolt template. 'Know before you apply' plus the 3-step strip tells me what it does in five seconds… Then a 91/100 on a sample job obviously written to match the sample resume proves nothing. And 'Most candidates score below 70'? Says who?" Would keep looking: "Yes, but only just."

**Strengths**
1. **Willing to say no.** A trap PM job post scored 8/100 with "Do not apply", every gap correct, and "Sarah should not claim SQL proficiency she does not have".
2. **Thoughtful first-time UX.** One-tap sample job and demo resume, honest "made-up" labels, demo preview, step-by-step loading.
3. **Coherent scope.** Fit → Tailor → Brief → Tracker with shared state and CSV export.

**Weaknesses**
1. **Tailor fabricates under a "nothing fabricated" banner.** It invented MAS regulation, "C-suite customers", "Own the roadmap" and success metrics. Its "Found in your resume" quotes aren't word-for-word, and prompt text leaks into the page.
2. **Prep Brief failed** with a 500 after about 2.5 minutes and no fallback brief built from the job post alone.
3. **Unsupported claims and a contradictory flow.**
   - The fixed text "Most candidates score below 70" even appears next to a score of 8.
   - The main button is "Next: tailor" right after "Do not apply".
   - The "Why not just use AI" answer is a strawman.
   - There are three different time estimates.
   - On a laptop the result starts about 1,000px below the fold.

**Interview verdict:** Maybe, leaning yes. "The anti-fabrication rule lives in the prompt, not in a check." **One thing that would most improve the opinion:** enforce and *show* grounding in Tailor. Check every "after" against an exact resume line, block new facts, and publish an eval result in the product ("tested on 30 mismatched pairs; X% of unsupported swaps blocked").

## 5. Top 10 recommendations to reach 85+

Ranked by points per unit of effort. Current score: 66.

| # | Change | Rubric lines | Est. gain | Effort | Real AI to test? |
|---|---|---|---|---|---|
| 1 | **Add Open Graph tags, an og:image and a favicon** in `frontend/index.html` (title, one-line value prop, 1200×630 card). | I1 +3, E3 +1 | +4 | S | No |
| 2 | **Add a primary CTA in the hero at 375px:** "Try it with a sample job" loads the sample job and the demo resume, then scrolls to submit. Restyle the how-it-works cards so they don't look tappable, and match their order to the form (job first). | A2 +4 | +4 | S | No |
| 3 | **Remove jargon:** "JD" becomes "job post" in UI copy *and* in the prompts, "Seniority Signals" becomes "How senior you sound", "Anthropic API" becomes "Anthropic (the company behind Claude)". | G2 +3 | +3 | S | Yes (1–2 runs to confirm the prompt wording) |
| 4 | **Make next steps verdict-aware and complete:**<br>• If the Fit verdict is weak, the primary action becomes "Try a different job", not "tailor".<br>• "Next: tailor" runs Tailor directly (inputs are already filled).<br>• "Start over" clears all tabs.<br>• Tracker de-duplicates by job text, not by an optional company field. | B2 +2–4, B3 +2 | +4 | M | No (stub) |
| 5 | **Guard Tailor against fabrication:**<br>• Never render swaps the model marked as rejected or unvalidated.<br>• Server-side, drop swaps whose `your_phrase` isn't a substring of the resume, and rewrites that add numbers or nouns absent from the resume.<br>• Replace "Nothing has been fabricated" with a factual statement of what was checked. | C3 +6, H2 +1 | +7 | M | Yes (3–4 runs: match, mismatch, adjacent role) |
| 6 | **Surface differentiation:** one line under the hero ("Unlike pasting into ChatGPT: every suggestion is checked against your resume, and your score is calibrated like a recruiter's") plus the "Why not just use AI" section expanded by default on desktop. Only credible after #5. | A3 +2 | +2 | S | No |
| 7 | **Better errors:**<br>• A "Try again" button inside the error box.<br>• On RESUME_UNREADABLE, auto-remove the bad file and focus the textarea.<br>• Parse the file on upload (a cheap `/parse-resume` endpoint, no AI) so a scanned PDF is rejected before a run is spent. | E2 +2 | +2 | M | No |
| 8 | **Trust copy:**<br>• A "Check before you send: AI can be wrong" line on every result.<br>• Disclose that the resume and results are saved in this browser, with a "Clear my data" button. | H1 +1, H2 +1 | +2 | S | No |
| 9 | **Builder "why":** a one-line footer/about such as "Built by Sid, a PM exploring grounded AI for job seekers — read the decisions", linking to the decision log. | I2 +1 | +1 | S | No |
| 10 | **Results navigation on phones:** collapse the hero and how-it-works once a result exists, and add sticky section chips (Score · Gaps · Next) on long Tailor and Brief pages. | D3 +1 | +1 | S | No |

**Total estimated gain: +30, so 66 + 30 = 96. That's before any I3 upgrade:** per the expert, #5 plus a visible eval number would likely move I3 from 2 to 4. If the effort is cut, #1, #2, #4 and #5 alone (+19) reach 85.

**Also needed (not points in this rubric, but blocks credibility):**
- **Prep Brief reliability:** the JSON-fence parser throws `substring not found` on an unclosed fence, which is probably a truncated response, and the retries repeat the same failure. Make parsing tolerant, raise `max_tokens`, and fall back to a brief built from the job post alone when research fails. This also fixes the expert's weakness #2.
- **Remove the fixed text "Most candidates score below 70"** (unsourced), and reconcile the three time estimates.
- **Show a grounding eval in the product,** e.g. an "How we test this" link with numbers. This is the expert's single most important ask.
- Prep Brief makes the same class of errors as Tailor: "Your resume doesn't explicitly detail WCAG 2.1 AA work" (it does, in the Holmusk role), "At Finmo, you've worked with 15,000 SME customers" (that's the hiring company's number), and "roughly 2+ years at Finmo" (it's about 4.9). The missed WCAG work suggests the brief doesn't see the whole resume. Fix this alongside #5.
- Fit and Brief speak about the user in the third person ("Sarah should…", "this candidate") and mix in "you". Use the second person throughout.
- Fit run 2 merged two resume facts into "50% fewer handoff errors".

## 6. Raw data appendix

### A. Lighthouse (production build, `vite preview`, 3 runs each; JSON in `baseline/lighthouse/`)
| | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| Mobile (median) | 93 (62/93/93) | 100 | 96 | 91 | 2.6s | 0ms | 0.009 |
| Desktop (median) | 99 (99/99/100) | 100 | 96 | 91 | 0.7s | 0ms | 0 |

Failing audits:
- `errors-in-console` (`/favicon.ico` 404)
- `robots-txt` (the SPA fallback serves HTML at `/robots.txt`)
- Mobile FCP 2.6s

### B. Playwright layout audit (`baseline/layout/layout-audit.json`, screenshots `baseline/layout/`)
| Width | Horizontal overflow | Tap targets < 44px | Inputs < 16px | Min text | Console errors | Taps Fit / Tailor / Brief |
|---|---|---|---|---|---|---|
| 375 | 0 (all states) | 0 | 0 | 12px | 0 | 3 / 4 / 4 |
| 390 | 0 | 0 | 0 | 12px | 0 | 3 / 4 / 4 |
| 768 | 0 | 0 | 0 | 12px | 0 | 3 / 4 / 4 |
| 1440 | 0 | 1 (Tracker status select, 146×26) | 4 (intentional 14px on desktop) + 1 select | 12px | 0 | 3 / 4 / 4 |

Page heights at 375px:

| Page | Height |
|---|---|
| Landing | 2,410px |
| Fit result | 5,043px |
| Tailor result | 8,437px |
| Brief result | 8,980px |

### C. Real AI runs (`baseline/ai-runs/*.json` + screenshots; 390px, demo resume)
| Run | Result | Time |
|---|---|---|
| fit-match-1 | 91, strong fit | 18.6s |
| fit-match-2 | 91, strong fit | 19.0s |
| fit-mismatch | 4, weak fit, "Do not apply" | 14.9s |
| tailor-match | 9 swaps + 4 rewrites | 32.1s |
| brief-match (Lumio Pay, fictional) | complete; "No recent public news available" (handled honestly) | 51.3s |
| Persona A: Fit / Tailor / Brief (ops job) | 8 weak; Tailor showed an unvalidated swap as a recommendation; Brief OK | about 15s / – / about 45s |
| Persona B: Fit sample / Fit trap PM / Tailor / Brief | 91 / 8 / fabrications / **HTTP 500 after 2m44s** | – |

**Tailor grounding check (each suggestion vs the demo resume):**
| # | Suggestion | Verdict |
|---|---|---|
| S1 | "Accessibility (WCAG 2.1)" → "accessibility (WCAG 2.1 AA)" | Grounded (Holmusk WCAG 2.1 AA audits) |
| S2 | "Information Architecture, Interaction Design, Visual Design" → "complex B2B workflows" | Not fabricated, but a poor swap: removes three real keywords |
| S3 | "Figma (expert)" → "Expert in Figma" | Grounded |
| S4 | Finmo "payment orchestration dashboard" → "payments and **treasury** dashboard, from discovery to launch" | **Fabricated** (no treasury dashboard in resume) |
| S5 | Design system + component APIs/tokens merged | Grounded |
| S6 | "Conducted" → "Plan and run" research | Grounded (minor upgrade) |
| S7 | "Ran fortnightly design reviews with C-suite" → "Present **research findings** and design rationale to senior stakeholders" | Unsupported (research findings not stated; Fit run 1 flagged this as a gap) |
| S8 | "Mentored 2 **junior** designers" → "Mentor two **mid-level** designers…" | **Fabricated** (Fit flagged junior vs mid-level as a gap) |
| S9 | "4 squads… 40% faster" → "scale our design system as we grow from two to five product squads" | **Fabricated** (the employer's growth, not the candidate's) |
| R1 | "fewer handoff errors" → "**measurably** fewer handoff errors" | Unsupported |
| R2 | Research bullet reworded | Grounded |
| R3 | "Mentored 2 junior designers" → "Mentored 2 designers… directly supporting a cross-functional squad model" | Unsupported (drops "junior", adds context) |
| R4 | Finmo dashboard → "payments and **treasury** dashboard" | **Fabricated** (same as S4) |

Result: **3 distinct fabrications (S4/R4, S8, S9), 3 unsupported embellishments (S7, R1, R3), 6 grounded, 1 poor swap.** The model's own note claims "Nothing has been fabricated or added."

**Prep Brief factual errors vs the resume:**
- Hard question 3 claims the resume "doesn't explicitly call out accessibility work". It does: the Holmusk role includes WCAG 2.1 AA audits that resolved 47 issues.
- Hard question 1 says "At Finmo, you've worked with 15,000 SME customers across 4 markets". That is the hiring company's figure, not the candidate's.
- It says "roughly 2+ years at Finmo"; the resume shows Jan 2022 to present, about 4.9 years.
- Hard question 2 says "running design reviews across 4 squads" at Finmo, which isn't in the resume.

### D. Actionability classification
Specific means it names a skill, bullet, question or concrete action.

| Mode | Items | Specific | Generic items |
|---|---|---|---|
| Fit (match-1 + mismatch: 6 coaching tips + 2 recommendations) | 8 | 8 | — |
| Tailor (9 swaps + 4 rewrites) | 13 | 13 | — (specific by construction; fabrication is scored under C3) |
| Brief (18 talking points + 3 how-to-answers + 4 questions to ask + 3 culture signals + 1 interview format) | 29 | 23 | Q3-TP2, Q4-TP3, Q5-TP2 and Q6-TP3 ("speak to…/discuss whether…" with no resume anchor); interview format ("typical of Series B fintech"); hard question 3's how-to-answer (built on a false premise) |
| **Total** | **50** | **44 (88%)** | |

### E. Error states (`baseline/errors-keyboard/`)
| Error | How it was triggered | Message shown | Says what happened | Says what to do | Recovery works |
|---|---|---|---|---|---|
| Unreadable file | No-text PDF fixture, real backend | "We couldn't read text from that resume file. If it's a scanned PDF or an image, paste your resume text instead." | Yes | Yes | **Partly:** the textarea stays locked until the off-screen file chip is removed; not caught at upload |
| JD too short | 28-character JD, real frontend | "Please paste a job description (minimum 50 characters)" (inline) | Yes | Yes | Yes |
| Rate limit | Real backend body replayed | "You've hit the limit of 10 fit scores per hour. Please try again a little later." | Yes | Vague ("a little later") | Yes |
| AI failure | Real backend body replayed | "Our AI service had a hiccup and could not finish. Please try again in a moment." | Yes | Yes | Yes (no in-box button) |
| Network down | Browser offline | "We could not reach our servers. Check your connection and try again." | Yes | Yes | Yes (Persona A confirmed: inputs kept, retry worked) |

### F. Other checks
- **Keyboard:** 49 Tab presses for the full flow; 48 focus stops, all with a visible ring; modal traps focus, closes with Esc and returns focus.
- **Copy:** 189 unique UI strings, Flesch-Kincaid 4.9. The jargon scan is in `copy/readability.txt`.
- **OG / meta:** `<title>PrepBrief — Know before you apply</title>` and a meta description. No `og:*`, `twitter:*` or favicon.
- **Privacy:** described in the header (desktop), the page bottom (mobile) and the resume helper. Browser storage is not disclosed.
- **Logs:** backend logs from all runs contained no resume text, name, email or phone. There was one `web_researcher` JSON parse error, which recovered.
- **Builder:** the footer links to LinkedIn and GitHub (both 200); no statement of why it was built.
