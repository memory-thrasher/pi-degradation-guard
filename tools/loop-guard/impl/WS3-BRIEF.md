# WS3 Brief — nudge + abort (the action path)

Wave 2. Opens on: Wave 1 bank (WS2 — A1 green, review ok, banked commit recorded).
Plan of record: `plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md` §6 "Wave 2" + §5 A2 +
§3.4 (action ladder mechanics, all pinned by D-x/D-z/D-aa/E16/E17).

## Mandate (plan §6, verbatim)

> WS3 `nudge-abort`: the action path live — `degradation_watch: "on"` in the
> test scope; decision rule per §3.4 (derived prose scan; nudge / abort /
> loud); mid-stream cut only if WS0(a) proved deltas (else turn_end-only,
> as v1.10).
> - **Predicate selftest (D-ag F-4)**: the dual-signal subagent predicate
>   ships with a 2-vector selftest — env-only (`PI_SUBAGENT_NAME` set, no
>   session path) fires signal A; absolute-path-only (session path
>   `/home/…/.pi/subagent-sessions/…`, no env) fires signal B; neither →
>   off. The path form is the resolved absolute form (§3, above).
> - Oracle: A2 below (nudge bait + escalation bait + no-nudge mode + clean
>   control + scope split + env override + predicate selftest).

WS0(a) DID prove deltas (run-4/run-6: mid-stream cut at ~2520 thinking
chars) ⇒ the thinking class cuts MID-STREAM. R5 cuts at the turn boundary
(prevent the next iteration).

## What already exists (build on, do not re-derive)

- **WS0 (banked)**: the recovery mechanics are LIVE-CONFIRMED —
  `ctx.abort()` (session's own abort, E16 source chain) → send the nudge
  prose **from the `agent_settled` handler of the aborted run** (E17:
  first token 611 ms after send; a `turn_end`-boundary send is silently
  DROPPED — the negative control is banked). `probe-events.ts` /
  `probe-selftest.mts` are the reference implementations of the
  abort→send→response chain.
- **WS1 (banked)**: `detector.ts` — pure, differential-verified, incremental
  `update(state, msg, results)` + `fold` + `stateResult` (parity selftest).
- **WS2 (banked)**: `index.ts` extension — 3-key config (file + env +
  `/degradation`), derived prose scan (token window, exact prose), dual-
  signal subagent predicate (signal A env / signal B absolute session path),
  report-only/self-break hooks (D-ah dual channel), log/signal-file shapes
  per §3.5, fail-open `safeHandler` with real session labels, and
  `scripted-bait.ts` — the pinned-sequence provider (`scripted/r5-loop`,
  `scripted/r1-burn`, `scripted/kill-ok`) that drives the REAL agent loop
  with no LLM (D-ai). `check-ws2.sh` + `snapshot-lane.sh` are the A1
  harness to extend, not replace.

## File set

- `tools/loop-guard/index.ts` — action path: on DEGENERATE (R1∨R2∨R4∨R5;
  R3 NEVER action-triggers, including the guard's own aborted turns),
  execute the §3.4 decision rule:
  - `recurrence < 0` → CUT + loud (no nudge).
  - scan last `recurrence` tokens for EXACT configured nudge prose:
    - absent → CUT + NUDGE (mid-stream for the thinking class per WS0(a);
      boundary-prevent-next-turn for R5); prose sent from the
      `agent_settled` handler of the aborted run; log `action: nudge`,
      `nudge_distance_tokens: -1`; signal block written.
    - present → CUT + loud (no second nudge); log `action: abort`,
      `reloop: true` + distance; **"fail open and loudly"**: no further
      guard action on the session after the abort.
  - the nudge is the configured prose, NOT a command (no
    `expandPromptTemplates`); no stored budget; structural rate limit is
    the scan itself.
  - mid-stream cut triggers (E15-safe): R1 tile counter ≥ 5 in a thinking
    block; burn watcher > 4000 thinking chars, no tool/text yet.
  - append `loop-guard-state.json` post-mortem action record (never
    consulted for decisions — D-p).
  - predicate 2-vector selftest (D-ag F-4): env-only → signal A;
    absolute-path-only (`/home/…/.pi/subagent-sessions/…`) → signal B;
    neither → off. Deterministic (no lane), wired into the oracle.
- `tools/loop-guard/scripted-bait.ts` — extend for A2.7: a model that
  ANSWERS the nudge with text only (no-compliance branch), so the
  no-compliance path is verified deterministically (A2.7) — no re-rolling a
  26B model. (A2.1/A2.2 baits are LIVE-model shaped — see "Bait strategy".)
- `tools/loop-guard/check-ws2.sh` (or new `check-ws3.sh`) — A2 oracle.
- `tools/loop-guard/README.md` — runbook: acting mode, the owner flip,
  rollback.
- `impl/WS3-BRIEF.md` (this file), `impl/loop-state.md`.

## Bait strategy (A2.1 / A2.2) — the D-ai lesson applied

The D-ai finding: a fresh 26B lane does not degenerate on prompt shape
alone (attractor = context size + self-referential material + model state).
A2.1 (nudge bait) needs a lane that CUTS at detection and then shows the
nudge prose verbatim as a user message in the session file. Two viable
shapes — decide at build time, record the choice:
1. **Scripted primary** (deterministic, bankable): a scripted model that
   emits a degenerate sequence (r1-burn / r5-loop), the guard cuts +
   sends the nudge from `agent_settled`, then the scripted model emits the
   COMPLIANT response (a coherent text turn — the A2.1 "recovers" branch);
   the oracle asserts: cut turn `stopReason: aborted`, extra `turn_end`
   count per WS0(c), nudge prose verbatim in the session file AFTER the
   aborted partial, log `action: nudge` + `nudge_distance_tokens: -1`,
   signal block. The escalation variant (A2.2) = scripted model that
   re-emits the degenerate shape inside the window (recurrence set to a
   small value so the window closes quickly) → the guard must ABORT (not
   re-nudge) — assert `reloop: true`, no second nudge prose, fail-open
   (no further action lines). The no-nudge mode (A2.3, recurrence -1) =
   first degeneration → direct abort, no nudge prose anywhere.
2. **Live attempt** (optional, bonus evidence): the E1/E13-shaped
   finalization bait on Q4 with a LARGE real context (the attractor needs
   the context size a fresh small lane lacks). If it does not degenerate,
   it is a negative control, NOT a failure (D-ai).

A2.4 clean control, A2.5 scope split, A2.6 env override, A2.7
no-compliance, predicate selftest: all deterministic or scripted — no
live-model dependency.

## A2 oracle requirements (check-ws3.sh)

- executable, POSIX-safe, no process substitution (no `/dev/fd` — D-ag),
  no process discovery, no kills.
- re-derives pinned sequences/claims from SESSION files where possible
  (not just guard log lines — the D-ai snapshotter lesson).
- asserts its own fail-capability (mutated artifact goes RED).
- A2.1: cut observables (stopReason `aborted`, extra turn_end count) +
  nudge prose VERBATIM in session + log line shape + signal block.
- A2.2: `reloop: true` + distance; NO second nudge prose in the session;
  no further guard action after the abort (fail-open observable).
- A2.3: direct abort, zero nudge prose in the session file.
- A2.4: clean lane, `watch=on`, ZERO guard action lines (a false positive
  = wave failure).
- A2.5: main session off / lane on under `watch=subagents` (the
  predicate's falsifier).
- A2.6: `DEGRADATION_WATCH=off` beats config `on` (no load/action lines);
  `DEGRADATION_NUDGE_RECURRENCE` override visible in the log's
  distance/window fields.
- A2.7: scripted no-compliance (nudge answered with text only) → the
  guard's behavior on the next degeneration is per §3.4 (the nudge prose
  is in history → the next one inside the window aborts).
- predicate selftest: 3 vectors (env-only / absolute-path-only / neither),
  deterministic, in the oracle.

## Banking criteria (process standard 02)

1. A2 oracle GREEN (all items above), fail-capability asserted.
2. Review round: R4 (Gemma, code correctness) + R6 (Qwen,
   testing/evidence adequacy), second-family gate both ok; findings
   adjudicated, valid ones applied, re-review until a single pass is clean.
3. Named commit; banked commit recorded in `impl/loop-state.md`.
4. Secret scan 0 hits on the changed paths.

## After WS3

Owner gate (one flip): `degradation_watch` → `on` (or `subagents`) via
config file / `/degradation watch on` / `DEGRADATION_WATCH=on`.
Pre-flip checklist: remove the `report-only` test marker (D-ah);
config.json = product default (`watch` as flipped); README runbook
current; watchdog remains as backstop (E9).
