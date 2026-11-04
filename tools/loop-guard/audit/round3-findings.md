# Round 3 findings (adjudication record) — v1.3 input

Run: 2026-11-04 18:18–19:49 UTC (151 min). All 4 lanes ok; second-family gate
SATISFIED (P4 Gemma ok, P1 Qwen ok). **Zero crit/high in a full round** →
termination condition 1 MET (per process-standards 03: "a full round produces
zero high-severity findings, followed by one extra pass with rotated or
reframed lenses that also comes back clean").

## P1 (Qwen, cold-read) — 4 med + 4 low, ALL ADJUDICATED VALID → D-p

### P1-F1 (med) — sendUserMessage dispatch option missing [APPLIED]
- Plan pinned `pi.sendUserMessage("/loop-guard-handoff")` without
  `{ expandPromptTemplates: true }`. Orchestrator-verified in installed
  docs:315 ("pi.sendUserMessage() checks only with expandPromptTemplates:
  true"), :1559 (official pattern carries the option), :1563 ("Without it…
  the text reaches the model as a plain user message"). Without it: no
  command dispatch; the string becomes a user message in the degenerate
  session (extra turn, possible re-loop, no fresh session ever).
- This was an error in the v1.2 fold (the docs' own pattern was copied
  minus the option).
- Applied: option pinned in §3.4 and WS0(e); §7 "no fresh session" branch
  gains the dispatch-misfire cause.

### P1-F2 (med) — A2.1 "≤ 2 min" SLA unreachable; 49,152 cap undefined [APPLIED]
- E1's burn = single turn, 212,884 output tokens @ ~3,600 tok/min (59 min).
  A turn_end-only guard fires AFTER that turn; at E1's rate a 49,152-token
  capped burn ≈ 13–15 min, not 2. The cap was applied 2026-11-01, AFTER E1
  (2026-10-31) — the plan never said where/when it lives.
- Applied: A2.1 SLA conditional on WS0 outcome (mid-stream live → ≤ 2 min;
  turn_end-only → cap-bounded burn + next turn cut + recorded wall); cap
  defined in §3.3/§9/§10 (`maxTokens: 49152`, `~/.pi/agent/models.json`
  Gemma entry, post-E1); D-a rationale restated.

### P1-F3 (med) — loop-guard-state.json unpinned; flap cross-lane fork [APPLIED]
- §3.1 "no shared mutable state" vs the named state file; location/schema/
  consulted-or-not unpinned. Reading (a) — shared file consulted for flap —
  would suppress a genuine second degeneration 60 s after the first.
- Applied: flap decision = per-process in-memory only; state file =
  append-only post-mortem (`{ts, mode, rules, reason}`), never consulted;
  cross-lane coupling explicitly out; §3.1 wording reconciled.

### P1-F4 (med) — WS0 probe omits turn_end-abort behavior; probe can't observe (c)/(d)/(e) [APPLIED]
- v1's abort mode is turn_end-only, but the checklist probed abort mid-stream
  only. Lane traced the installed agent loop: continuation flag computed
  before the finish-turn hooks; Agent.abort() aborts the active run
  controller ⇒ turn_end abort surfaces as the next provider request failing
  on the aborted signal (extra `aborted`/`error` turn) — unverified
  assumption in the plan.
- Applied: WS0 item (c) covers BOTH lifecycle points with the expected
  mechanism stated as "verify, do not assume"; probe extension scoped to
  register the command, send the (optioned) user message, and trigger a
  real abort — one headless run observes everything.

### L1–L4 (low) [APPLIED]
- L1: E11 registration line added to WS2 file set (was discoverable only at
  A1.2 per §7).
- L2: "finalization" defined once (A1.2.3).
- L3: goal-3 edit artifact (duplicated "prompt") fixed.
- L4: audit-trail "(infra: Q4 latency, not 400s)" made parseable.

## P2 (Gemma, data-claims) — 2 med, BOTH REJECTED with evidence

### P2-E1 — "212,884 output tokens mathematically inconsistent" [REJECTED]
- Orchestrator re-verification: the session file records `usage.output =
  212,884` verbatim on the degenerate turn (server-reported token count —
  the plan cites it, it is not a character-derived estimate). 735,498
  thinking chars / 212,884 tokens = 3.45 chars/token — a normal ratio.
  The lane counted characters and never read the recorded usage.

### P2-E2 — "677 lines" vs "73 grep matches" [REJECTED]
- The plan's 677 = parsed sweep cycle-LINES ("Wait, I'll check X / Safe.")
  inside the degenerate thinking block — a structured count from the
  2026-11-02 loop analysis, independently re-verified in round 2 as 682
  cycle units (0.7% delta; "~85×" holds: 677/8 ≈ 84.6).
- P2's "73" is a line-based grep over a JSONL file whose thinking block is a
  single line — it counts lines containing the string, not occurrences
  (actual occurrence count of "Wait, I'll check" = 1,444, including
  non-cycle mentions). Different measurement, not a contradiction.

## P3 (Gemma, mechanism) — clean. P4 (Gemma, tests/ops) — clean.

## Round 3 process notes

- The cold-read lens (P1) produced 6 of 6 valid findings — consistent with
  process-standards 03 ("consistently our highest-yield single lens").
- P2's rejections show a data-claim lane can over-report when it measures
  with the wrong instrument; adjudication with direct re-verification is
  load-bearing (findings are testimony, not verdict).
- Rotated-lens round (round 4): per 03, rotate the lens↔model assignment —
  P1 (cold-read, highest yield) moves to Gemma; P2 (data-claims) moves to
  Qwen; P3/P4 keep lenses. Family gate: P2 (Qwen) + any Gemma.
