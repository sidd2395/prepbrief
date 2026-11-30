# Evals

Start here:

1. **[grounding/results.md](grounding/results.md)**: the accuracy eval. Does the app claim more about a candidate than their resume says? Round-by-round numbers, every graded claim, and what changed between rounds.
2. **[prepbrief-eval-round-2.md](prepbrief-eval-round-2.md)**: whole-product review (first-time use, phone and laptop, accessibility, speed), scored against the same rubric as [the baseline](prepbrief-eval-baseline.md).
3. **[cost_log.csv](cost_log.csv)**: every paid AI call made by the evals, with the running total against a USD 1.50 cap.

| Folder | What it holds |
|---|---|
| `grounding/` | Made-up personas with their true facts and likely exaggerations (`personas/`), job posts (`jobs/`), the runner (`run_eval.py`), raw outputs and grader verdicts (`runs/`), and saved AI responses (`cache/`) so the eval and the local demo can replay for $0 |
| `baseline/`, `round-2-review/` | Reports from simulated first-time users who drove the app in a browser |
| `checks/` | Device suite, keyboard-only and Lighthouse results per round |
| `scripts/` | The Playwright and Lighthouse scripts that produced `checks/` |

The persona reports mention screenshots by file name. Those (about 200 MB) are kept out of the repo; a few current ones are in [`../screenshots/`](../screenshots/).
