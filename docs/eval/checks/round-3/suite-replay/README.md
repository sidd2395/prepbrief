# Replay suite, round 3 (2026-11-30)

Real recorded AI answers (REPLAY_MODE, $0), 5 devices. 103 checks pass, 10 hard failures, all from one cause:
the sample job's Prep Brief has no recorded answer for the new checks. That call (est. $0.032) was skipped
to stay under the owner-set $0.25 round-3 cap. Each device fails "brief: result shown" and then stops,
so later checks on that device didn't run here; they all pass in `../suite-mock` (226 PASS, 0 hard failures).
Fit and Tailor for the sample job replay with the new code.
