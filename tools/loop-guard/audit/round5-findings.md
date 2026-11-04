# Round 5 findings (adjudication record) — v1.5/v1.6 input

Run: 2026-11-04 ~03:05–07:05 UTC (111 min) + P3 re-run ~09:22–10:50 UTC
(79 min). Diff: a7d04c0..c143090 (v1.3→v1.4, D-q fold). Mapping: P2/P3/P4
Gemma, P1 Qwen (stable round-3 mapping).

**Outcome: round 5 = CLEAN FULL ROUND** (all 4 lanes reviewed, zero
high, second-family gate satisfied). The pair with round 6 (rotated pass)
then terminates the audit.

## Lanes

- P4 (Gemma): ok, 1 med. P2 (Gemma): ok, 1 med. P1 (Qwen): ok, 3m+2l.
- P3 (Gemma): DEGENERATED 2/2 (see E13 in the plan) → re-run on Qwen:
  **ok, 1 med**, detect.py CLEAN on the fresh session (no recurrence; one
  mid-session `Request timed out` recovered to `stopReason=stop`).

## P1 (Qwen, cold-read) — 3 med + 2 low, ALL APPLIED (D-r)

- F1: `handoff` row's "only records the pending handoff" excluded the
  `abort` row's behavior — in an R5 action loop `agent_settled` never fires
  unless the loop is first aborted, so handoff mode would never activate on
  its primary shape. Row now explicitly includes abort with the rationale.
- F2: WS0 probe never called `ctx.newSession()` — item (d) unobservable.
  Probe's `/probe-handoff` handler now pinned to call it and record
  result shape/cwd/new session file.
- F3: `result_hash` undefined; multi-call pairing and `tool_execution_end`
  merge unpinned; "turn_end handler calling the pure detector" admitted an
  O(n²) re-evaluation that would violate A1.2's zero-latency acceptance.
  All pinned: hash of detect.py's exact compared string; detect.py's
  last-toolCall pairing; incremental evaluation + replay-parity unit test.
- F4: excerpt "truncated to 2000 chars" — pinned to LAST 2000 chars (tail).
- F5: stale `## Status (2026-11-03)` heading — date fixed.

## P2 (Gemma, data-claims) — 1 med REJECTED (+ low wording applied)

- Third attack on E2's 677 count ("only 315 lines total, 26 matches").
  Same instrument class as round 2 (682 parsed) and round 3 (73 line-grep):
  line/string counts over single-line JSONL. The claim stands (verified
  twice); E2 wording now documents the measurement semantics to stop the
  recurrence.

## P4 (Gemma, tests/ops) — 1 med APPLIED, re-scoped (D-r)

- "A1.1 insufficient — no fixture triggers R1/R2/R5" — the 6-fixture set
  DOES cover all rules; what was unpinned was the per-fixture EXPECTED
  hits (coverage was unfalsifiable). WS1 now pins expected verdict+rules
  per fixture + re-excerpt-on-miss.

## P3 (Qwen re-run, mechanism) — 1 med APPLIED (D-s)

- §9/§10 said the handoff anti-loop line was "identical to" / "quoted
  verbatim" the proven AGENTS.md rule, contradicting §3.4 (pinned as a
  distinct fixed directive that references the rule). §9/§10 softened.

## Degeneration data point (E13, in plan)

P3 (Gemma) 2/2: thinking-burn attractor on the review-trailer text
(`END-OF-REVIEW status=clean…`), finalization phase (same phase as E1/E2).
detect.py: attempt 1 DEGENERATE (R1 23×, R2 [155134], R4 [155134]); attempt
2 DEGENERATE (R1 20×, R2 [181213], R4 [181213]). Both burns cap-bounded at
49,152 output tokens vs E1's 212,884 — the cap's cost-bound observed live.

## Tally (post-adjudication)

0 crit, 0 high; 5 med + 3 low applied (one med re-scoped), 1 med rejected;
+1 live degeneration data point (E13).

## Convergence

R2 1c/1h/8m/3l → R3 6m → R4 (post-adj) 0h/6m/4l → R5 (post-adj) 0h/5m/3l.
All class: wording/consistency/clarity. No mechanism finding survives
adjudication in 3 consecutive rounds.
