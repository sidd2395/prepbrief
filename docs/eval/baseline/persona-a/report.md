# Persona A — Layman usability walkthrough (ops executive, Singapore, iPhone 390px)

> Written by an independent evaluator agent that had no access to source code or commit history, only the running app at 390px. Its harness blocked file writes, so the report was returned as text and saved here unchanged by the orchestrating agent. Screenshots in this folder were captured by the persona agent.

Job used: an "Operations Executive – Regional Logistics" posting the persona pasted in, plus the demo resume (Sarah Tan, UX Designer), since "my own CV isn't on this phone".

**AI runs used: 3 of 3** (Fit Score, Tailor My Resume, Generate Brief after offline retry). The offline attempt never reached the server.

## 5-second test
**Verbatim answer before exploring:** "It checks how well my resume matches a job, helps me reword my resume for it, and preps me for the interview. Free, no sign-up — good. What would I tap first? Honestly not sure — the boxes 'Add your resume / Add the job / Pick a tool' look like buttons, so maybe 'Add your resume'? There's also a Fit / Tailor / Brief bar and a 'Track' thing. I don't see a big 'Start' button, so I'd probably scroll."

**Turned out right?** Mostly yes on *what it does*. *Where to start* was unclear:
- The three "how it works" cards look tappable but aren't.
- A second 1-2-3 sequence (Fit > Tailor > Brief) sits right under them and means something different.
- The first real input (job description) is below the fold (01).
- The cards say "resume first, then job", but the form asks for the job first and the resume last (02, 03).
- "Brief" and "Track" meant nothing to me.

## Task results
| # | Task | Rating | Taps | Notes |
|---|---|---|---|---|
| 1 | 5-second test | With struggle | – | Purpose clear immediately. First action unclear: no start button above the fold, cards that look tappable, two numbered sequences. |
| 2 | Fit score (demo resume) | Easily | 4 taps + 2 scrolls (tap job box, paste, "Try with demo resume", "Score My Fit") | The demo banner is clear ("results will be about her, not you"). Good step-by-step loading. About 15s. |
| 3 | Understand score / next step | With struggle | – | 8/100, Weak, and the legend are clear. But "Do not apply" contradicts the primary "Next: tailor my resume to this job" button (08). |
| 4 | Tailor | With struggle | 3 | "Next: tailor" doesn't run anything; I had to scroll and press "Tailor My Resume" (13, 14). A rejected swap is styled as a recommendation (16, 17). "Copy the swaps…" appears even though there are no valid swaps (18). |
| 5 | Interview prep | With struggle | – | Needs Company, Location and a URL. My posting had no company name, and the URL is rejected without https:// (20, 21). The output was the most useful part of the app: company news, likely and tough questions with sample answers (24–26). About 45s. |
| 6 | Switch modes / start over | With struggle | – | Tabs keep their results, which is nice. "Start over" only resets the current tab, so Brief still showed old results (29, 30). Tracker shows two rows for the same job (28). |
| 7 | Error / recovery | Easily (offline); scanned PDF not caught at upload | – | Offline: clear message, inputs kept, pressing the same button again worked. The scanned PDF was accepted with no warning. |

## Score interpretation (own words)
"The demo person scored 8 out of 100, which is a 'weak fit'. Under 40 is a long shot, and 70+ means you'd probably pass the recruiter check. She's a UX designer applying for a logistics ops job. She has none of the must-haves (supply chain, SAP, Excel reporting, vendor management), and changing words won't fix missing experience. So the honest next step is: don't apply to this one. Look for roles closer to your background or get the experience first. With a real ops CV, I'd fix the gaps I genuinely can, then re-check." The app's own "What to do next" pushes me to tailor and prep anyway, which muddies this.

## Confusion log
1. **Two numbered sequences on the first screen; cards look like buttons; no Start button above the fold.** *Slowed me down.* `01-first-screen.png`
2. **The "how it works" order (resume, then job) is the reverse of the form's order.** *Minor.* `02-scroll-form.png`, `03-resume-section.png`
3. **"Try with demo resume" vs "Preview demo resume" side by side.** I hesitated over which one uses it. *Minor.* `03-resume-section.png`
4. **The demo is a UX designer.** For an ops user testing an ops job, the score is near zero, so I can't judge whether the tool works for me. *Slowed me down.* `06-after-wait.png`
5. **"Most candidates score below 70" reads as a stat about others, not guidance.** *Minor.* `06-after-wait.png`
6. **"Do not apply" vs a primary "Next: tailor my resume to this job →" button.** *Slowed me down.* `08-results.png`
7. **"Gaps… each with a tip on what to do about it", but the cards contain verdicts, not tips.** "JD" and "3PL" are used unexplained. *Minor.* `11-gaps.png`
8. **The tooltip covers the gap explanation text.** *Minor.* `12-tooltip.png`
9. **"Next: tailor" only switches tabs to a pre-filled form; I had to scroll and press again.** *Slowed me down.* `13-after-tailor-tap.png`, `14-tailor-form-bottom.png`
10. **A rejected swap is shown as a bold "CHANGE IT TO" recommendation under a "1 suggestion" badge.** "SWAP REJECTED" and "validation gate" appear only in small grey text. This invites fabrication. *Blocker.* `16-tailor-result.png`, `17-tailor-result-2.png`
11. **"Copy the swaps and rewrites you agree with" when there are none.** *Minor.* `18-tailor-result-3.png`
12. **Brief suddenly requires Company, Location and URL; "ninjavan.co" is rejected without https://.** *Slowed me down.* `20-brief-validation.png`, `21-url-or-offline.png`
13. **The same tool is called "Brief", "Prep Brief" and "Prep for the interview".** *Minor.* `19-brief-tab.png`
14. **The brief mixes "you" and "Sarah".** *Minor.* `26-brief-hard-questions.png`
15. **Tracker shows one job as two rows:** "Unknown / Unknown Role" (8, 2 runs) and "Ninja Van" (1 run). *Slowed me down.* `28-track-tab.png`
16. **"Start over with a new job" only resets the current tab.** Brief kept the old results, and there's no confirmation. *Slowed me down.* `29-start-over.png`, `30-brief-after-start-over.png`
17. **The how-it-works cards stay on top after results exist, so I scroll past them on every tab switch.** *Minor.* `27-switch-to-fit.png`
18. **The scanned PDF is accepted silently,** with an empty greyed box and "Using uploaded file". There is no "we can't read this file" warning before I spend a run. *Slowed me down.* `31-scanned-pdf-accepted-silently.png`

## Error and recovery
- **Triggered:** offline, then pressed "Generate Brief".
- **Message:** "We could not reach our servers. Check your connection and try again." (`22-offline-error.png`)
- **Knew what to do?** Yes. Plain language, and all fields were kept. I went back online and pressed the same button, and it worked (`23-brief-loading.png`, `24-brief-result.png`). A "Try again" button inside the error box would help.
- **Scanned PDF:** there was no error at upload (`31-scanned-pdf-accepted-silently.png`). I didn't submit it because the budget was spent.
- **Validation messages were clear:** "Please paste a job description (minimum 50 characters)" (`32-empty-jd-validation.png`), plus the company name, location and URL messages (`20-brief-validation.png`).

## Overall (in persona)
Honestly? The interview prep is genuinely good. It found real recent company news and gave me tough questions with sample answers I'd read on the MRT before an interview. The fit score is fast, clear and blunt, which I appreciate. But I wouldn't trust the resume tailoring. It showed me a bold "change it to" line that would have me claim vendor experience I don't have, and only said "rejected" in small grey text below. Stressed and skimming, I'd have copied it. The buttons keep pushing me forward ("Next: tailor", "Prep for the interview") right after the app says "do not apply", so I don't know whether to follow the advice or the buttons. Small phone annoyances add up too: the company URL is only asked for on the last step, the same job shows up twice in the tracker, and "Start over" doesn't really start over. I'd use it for interview prep and a quick fit check with my real CV. I wouldn't let it edit my resume without checking every line.
