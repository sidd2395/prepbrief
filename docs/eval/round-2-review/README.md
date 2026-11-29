# Round 2 persona reviews

Two fresh evaluator agents. Neither had access to code, git history, docs or eval files. They drove the running app with Playwright, in REPLAY_MODE (pre-recorded real AI answers, $0).

- `persona-a/`: first-time user, ops executive, iPhone 390×844. 47 screenshots.
- `persona-b/`: sceptical Head of Product, phone then 1440 laptop. 45 screenshots.
- `copy/`: UI copy extract and readability score.

Screenshots were downscaled to JPEG (1400px max) to keep the repo small, so names in the reports that end `.png` are now `.jpg`.

Replay inputs available to them:
- The sample job with the demo resume (Fit, Tailor, Brief).
- The grounding eval personas and jobs from `../grounding/` (Fit for every pair, Tailor for 4 pairs, Brief for 2).

The full reports are summarised in `../prepbrief-eval-round-2.md`.
