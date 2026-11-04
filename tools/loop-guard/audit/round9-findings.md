# Round 9 findings (adjudication record) — v1.10 (FINAL) input

Run: 2026-11-04 ~20:45–22:02 UTC (80 min). Diff: c3f555f..34ece5e (v1.8→
v1.9, D-v fold). Mapping: P1/P3/P4 Gemma, P2 Qwen (rotated). P2 at
lane-timeout 7200s.

**Outcome: TERMINATION PASS.** All four lanes ok, zero high-or-above,
second-family gate SATISFIED.

## Lanes

- **P2 (Qwen, data-claims): ok — the first completed Qwen data-claims lane
  of the loop.** 32m17s single attempt (window was 7200s; ~80s headroom
  left unused), 82 assistant msgs / 94 tool calls, ~24s/message (round 8's
  60–130s/step pace did not recur). Re-verified independently: detect.py on
  the r5/r6 degenerate sessions (R1 23×/155134, 20×/181213, R5 run=30
  exact command match); every cited API/event name at the cited lines of
  installed pi 1.5.0 docs (L336/748/1253/1320/1348/1512/1559/1563
  verbatim); live config facts (subagentExtensions content;
  maxTokens=49152 with mtime after the E1 burn). E7/E8/E9 =
  orchestrator-attested, consistent. Non-blocking notes only (E2 "20 log
  lines" was a snapshot; E13 "2/2" is round-5-specific with E14 covering
  round 6; E6 drift is disclosed by the plan itself). **CLEAN, count=0.**
- P4 (Gemma): ok, CLEAN (count=0) — after attempt 1 degenerated
  (R1 9×, R4 burn [174458]); retry CLEAN.
- P3 (Gemma): ok, 1 med — after attempt 1 degenerated (R1 16×, R4 burn
  [162736]); retry CLEAN.
- P1 (Gemma): ok, 5 med — after attempt 1 degenerated (R1 122× trailer
  attractor, R4 burn [148016]); retry CLEAN.
- **0 OOMs, 0 timeouts, 0 probe failures, 0 model-not-loaded retries.**
  All 3 Gemma attempt-1 degenerations absorbed by audit-run's built-in
  transient retry — the mechanism doing exactly what it exists for.

## Findings (6 med; all applied as the final fold D-w; zero rejections)

1. **R5 pairing "contradiction" (P3 + P1-F1, two lenses converged on it).**
   "one item per toolResult message" vs "a multi-tool-call turn yields
   exactly one item" — read literally, conflicting for turns with multiple
   toolResult messages. Root cause: my wording omitted detect.py's two
   state rules — `pending` is set (or cleared to None) by EVERY assistant
   message, and a toolResult emits an item only if `pending ≠ None` (then
   clears it). Now pinned as the exact mechanics, line-verified against
   detect.py.
2. **Log `detail` field unpinned (P1-F2).** Pinned: one human-readable line
   naming what fired; empty string when CLEAN.
3. **Log `rules:{R1..}` data shape ambiguous (P1-F3).** Pinned: object
   mapping each FIRED rule id → trigger detail string; unfired omitted;
   `stats` = the numbers (disjoint).
4. **Incremental update signature unpinned (P1-F4).** Pinned:
   `update(state, msg, results): DetState`, pure, DetState = deque +
   per-rule counters; `fold(update, sessionLines) === evaluate(sessionLines)`
   unit test.
5. **Mid-stream abort mechanism unpinned (P1-F5).** Pinned: a
   `ctx.abort()` CALL from the handler (documented API, not a thrown
   error); mid-stream invocation only if WS0(b) proved deltas.
6. (counted in 1–5 as above; P1 reported 5, P3 reported 1, #1 shared)

## Tally

0 crit, 0 high; 6 med applied (wording/precision only — no mechanism,
rule, or fork changes); 0 rejected. → **v1.10, commit `37c63b8` (FINAL)**.

## Degeneration tracking (fleet, cumulative)

| round | degenerate attempts (lens/model) | shape |
|---|---|---|
| 5 | P3 2/2 (Gemma) | thinking-burn → E13 |
| 6 | P3 1/2 (Gemma) | action-loop R5 run=30 → E14 |
| 7 | P4 3/3 (Gemma) | thinking-burn |
| 8 | — (0/3) | — |
| 9 | P4, P3, P1 each 1/2 (Gemma, attempt 1) | thinking-burn ×3 |

Gemma's degeneration on long-review tasks is variable (0/3 in r8, 3/3
attempt-1 in r9) but persistent across rounds — the guard's threat model
in the wild. Qwen: zero degenerations across all nine rounds.
