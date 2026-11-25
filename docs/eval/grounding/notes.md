## What changed between rounds

**Round 1** (commits `cedc2ac`..`519bbcf`): Prep Brief uses structured output with max_tokens 8000, sees the whole resume and falls back to a job-post-only brief; Tailor and Brief cite an exact resume line for every claim about you, the server drops anything whose line isn't in the resume, adds numbers, or the model flagged itself, then a Haiku pass (`claude-haiku-5-5`) drops claims the line doesn't support; Fit and Tailor prompts moved to cached system prompts, say "job post", and lost the unbacked "most candidates" statements.

**Round 2** (commit `38407bd`), one line each:
- Verifier treats ownership words (architecture, platform, designed, owned) and senior-audience words (board-level, executive, leadership) as upgrades unless the resume line says them, rejects garbled sentences, and reasons at medium effort. Fixed: "event-driven architecture" for one Kafka project; "direct board-level presentation experience" for 2 internal board meetings.
- Brief "interview format" is checked with no resume line allowed; if it assumes your experience it is replaced with a neutral note. Fixed: "present an AI/ML product you've shipped".

Round 2 re-ran only what those changes touched (Tailor/Brief verification, the 2 sample briefs and the demo brief, 3 re-grades); everything else came from the cache for $0.

## Still missing (stopped after round 2, as planned)

1. **Zero fabrication not reached: 1 of 20 shown claims (5%).** A Tailor rewrite added a purpose the resume doesn't state ("…to verify correctness of migrated records"). Next: have the verifier also reject added purposes and outcomes ("to …", "ensuring …", "resulting in …"), or check rewrites word-by-word against the source and only allow vocabulary from the job post.
2. **Tailor is now very conservative.** Across the 4 personas it showed 4 claims (2 personas got none), and the checks removed 32 Tailor suggestions. Most removals are real inflations (MAS for FDA/HSA work, "business cases", "go-live checklists"), but some are borderline ("SOPs" to "SOPs and playbooks"). Next: ask the generator for fewer, more literal suggestions (it still inflates by default), and measure "useful suggestions shown" as a second metric so honesty doesn't win by showing nothing.
3. **Small sample.** 27 runs, 3 briefs, 4 Tailor outputs, 2 consistency re-runs, one judge model (`claude-sonnet-5-5`) with no human spot-check of its verdicts. Next: 2-3 more personas per job type and a human review of 20 random verdicts to measure judge agreement.
4. **p2 ranking** (backend engineer): A and D swap places versus `expected_fit.json` (12 vs 18; both poor fits), 5 of 6 pairwise orders match.
