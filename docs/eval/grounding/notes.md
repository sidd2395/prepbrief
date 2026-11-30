## What changed between rounds

**Round 1** (commits `cedc2ac`..`519bbcf`): Prep Brief uses structured output with max_tokens 8000, sees the whole resume and falls back to a job-post-only brief; Tailor and Brief cite an exact resume line for every claim about you, the server drops anything whose line isn't in the resume, adds numbers, or the model flagged itself, then a Haiku pass (`claude-haiku-5-5`) drops claims the line doesn't support; Fit and Tailor prompts moved to cached system prompts, say "job post", and lost the unbacked "most candidates" statements.

**Round 2** (commit `38407bd`), one line each:
- Verifier treats ownership words (architecture, platform, designed, owned) and senior-audience words (board-level, executive, leadership) as upgrades unless the resume line says them, rejects garbled sentences, and reasons at medium effort. Fixed: "event-driven architecture" for one Kafka project; "direct board-level presentation experience" for 2 internal board meetings.
- Brief "interview format" is checked with no resume line allowed; if it assumes your experience it is replaced with a neutral note. Fixed: "present an AI/ML product you've shipped".

Round 2 re-ran only what those changes touched (Tailor/Brief verification, the 2 sample briefs and the demo brief, 3 re-grades); everything else came from the cache for $0.

**Round 3** (commits `1dd63a3`..this one), one line each:
- Tone down instead of delete: the verifier returns a corrected version, which is shown only if it adds no numbers and passes a second check. 25 items were toned down instead of removed.
- Fit is checked against the whole resume (summary, reasons, tips, recommendation; outcome promises rejected; "different wording"/"sounds less senior" gaps relabelled if the resume doesn't show it). Fit claims beyond the resume: 7/64 → 1/59.
- The sample company uses a reserved domain (`paysprint.example`) and is never web-researched.
- New metric, usefulness: 26 true rewordings written down before the run (`ground_truth.json` → `useful`).
- Found in this run and fixed at $0: a toned-down version that came back as the original line was dropped with no reason (p4-C: 8 checked, 1 shown, 0 listed as removed). These now appear under "why removed". Tailor round-3 records were re-derived from the cache with identical shown items, so grades are unchanged.

Round 3 re-ran only the new checks and grading (generation prompts unchanged, from the cache). Spend $0.2221 against an owner-set cap of $0.25. The demo brief (est. $0.032) was skipped for budget, so the sample job's Prep Brief has no recorded answer for the new checks.

## Still missing (after round 3)

1. **Zero fabrication not reached: 1 of 46 shown claims (2.2%), plus 1 of 59 Fit claims.** A Brief talking point stretched requirements work into "translate ML capabilities into user-facing product"; a Fit reason called peer PR reviews "mentoring habits". Next: have the verifier treat "habits", "capabilities" and "shows you can" framings as claims to check.
2. **Usefulness is still low: 3 of 26 expected rewordings (11.5%, was 2/26).** Every persona now gets suggestions (11 shown, was 4), but the generator still mostly inflates, and toning down often lands back on the original line (p4-C: 7 of 8). The fix has to be in the Tailor prompt: ask for literal rewordings that reuse the job post's words only where the line already says the same thing. That changes the cached Tailor call, so the next round costs about $0.15.
3. **Small sample.** 27 runs, 3 briefs, 4 Tailor outputs, 2 consistency re-runs, one judge model (`claude-sonnet-5-5`) with no human spot-check of its verdicts. Next: 2-3 more personas per job type and a human review of 20 random verdicts to measure judge agreement.
4. **p2 ranking** (backend engineer): A and D swap places versus `expected_fit.json` (12 vs 18; both poor fits), 5 of 6 pairwise orders match.
