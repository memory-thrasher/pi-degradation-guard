# Round 1 findings (input to round 2 — do NOT repeat; VERIFY the fixes)

## Lane P4 (Gemma, family B) — status ok, 3 findings, all ADJUDICATED and APPLIED in v1.1 (commit dd16030)

### P4-F1 — r4-only fixture missing from the differential test (med)
- Claim: the 5-fixture set has no turn where R4 is the ONLY strong rule; a port
  that detects R4 but drops it from the verdict OR would pass an ordinary
  verdict-match on the R1-bearing `c8194a23` fixture.
- Orchestrator verification: CONFIRMED and DEEPER than stated — detect.py's
  own verdict is R1∨R2∨R5 (R4 report-only), so a pure-R4 turn is also the
  expected-DEGENERATE case the old oracle could not express. No real pure-R4
  turn exists in the corpus (full scan of all subagent sessions + k2_loop*
  captures: the only stop=length burns carry R1, or R2+R4).
- APPLIED (D-f): 6th fixture `r4-only-b2696637` banked (real Gemma turn,
  lane b2696637, thinking truncated to 7,962 chars; detect.py on it: VERDICT
  CLEAN, R4 burn reported, max R1 repeat 3; secret-scan 0 hits); diff oracle
  re-stated promotion-aware (expected verdict = detect.py verdict with the
  documented R4 promotion applied; per-rule hit set incl. counted-rules must
  match).
- ROUND-2 JOB: verify the fixture behaves as documented (run
  `python3 tools/k2-loop-test/detect.py tools/loop-guard/fixtures/r4-only-b2696637.jsonl`
  from the worktree: expect `VERDICT: CLEAN`, one `R4 thinking-burn(s)` line,
  no R1/R2/R5 lines) and that the amended oracle text (§4 WS1, §5 A1.1) is
  internally consistent and implementable.

### P4-F2 — mode change does not apply to running lanes (med)
- Claim: flipping shadow→abort mid-lane has no effect on the running lane
  (extension reloads on next session start) — operator expectation trap.
- Orchestrator verification: CONFIRMED — §8 stated the reload fact for
  rollback but §3.4/§7 never warned the operator.
- APPLIED (D-g): §3.4 invariant "mode-change applicability" added: new
  sessions only; live intervention = manual interrupt (subagent_interrupt /
  watchdog), independent of mode.
- ROUND-2 JOB: verify the note is accurate (pi extensions load at session
  start — check docs/extensions.md) and consistent with §7/§8.

### P4-F3 — §7 rollout lacked a failure tree (med)
- Claim: happy path only; no documented operator response when an A-test
  fails / bait doesn't reproduce / control false-positives.
- Orchestrator verification: CONFIRMED.
- APPLIED (D-h): §7 item 6 failure tree (A1.1 port bug vs r4-only
  promotion-missing; A1.2/A2 FP = wave failure; A1.3 fail-open failure = wave
  failure; A2 bait non-repro = inconclusive, re-bait once, then report; A3
  re-degeneration = model fact, guard must still cut).
- ROUND-2 JOB: verify each branch is actionable (an operator can execute it
  without inventing policy) and consistent with §5/§9.

## Lanes P1 (cold-read), P2 (data-claims), P3 (mechanism) — status failed-transient
NOT a review result: the Q4 router instance was repeatedly
unloaded/respawned from outside (API-path `stopping model instance` log lines,
6× in one 80-minute router run, each followed by a respawn ~2–4 min later;
caller not identified — not our tooling, not the pool Go code, not cron).
P1 completed ~13 turns of real review work before the first gap; no salvageable
findings (died mid-generation). Round 2 re-runs them with a probe-before-each
and retry-after-400 policy, and re-reads the WHOLE v1.1 document (cold read),
so nothing from round 1 is lost.

## Orchestrator notes for round 2 (fold verification, per the 2026-10-06
calibration: "every fold gets next-round verification as adversarial as the
original review")
- The round-2 diff is v1→v1.1 (commit dd16030): amended text + new fixture.
  The worktree contains the full v1.1 document.
- Lenses are the SAME role files (P1–P4); rotation happens in the round that
  follows a clean round.
- If a lane finds the fold was applied WRONG (regression, inconsistency with
  an unamended section, or a new gap introduced by the edit), that is a
  round-2 finding — report it; do not waive it because round 1 asked for it.
