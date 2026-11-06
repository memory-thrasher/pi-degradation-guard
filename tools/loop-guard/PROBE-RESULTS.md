# PROBE-RESULTS.md — WS0 oracle

Probe: `probe-events.ts` (throwaway extension) + `run-probe.sh` (tmux TUI
host-side pi session, Gemma `llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K`,
`--no-extensions` + probe + built-in llama provider). pi 1.5.0, node v25.7.0.
Four runs (run-1 = pre-fix baseline; run-2/3/4 = the state-machine sequence).
All artifacts under `tools/loop-guard/probe/` (state.jsonl timeline + raw.jsonl
payloads + session files). Expectations stated up front; verdict per item.

## (a) Does streaming expose thinking deltas? — **YES**

Observed (runs 1 & 4): `message_update.assistantMessageEvent` types
`thinking_start`, then `thinking_delta` (each carrying `delta` text + the
growing `partial` message + `contentIndex`), plus `text_delta` for visible
text. Run-4: 619 message_updates before the cut (612 in run-2).
**Verdict: MATCH** (expectation: deltas exist — mid-stream cut is
implementable on delta events; the plan's deferral "regardless" stands — the
product cut thresholds stay at the pinned 4000-char / tile≥5 values).

## (a2) Exact shape of the ABORTED partial assistant message — **captured**

Run-4 session line 5 (and run-2 line 5): an `assistant` message persisted with
`stopReason: "aborted"`, `rawStopReason: null`, `errorMessage` key present
(null), **zeroed usage** (`input/output/cacheRead/totalTokens = 0`), content =
the single `thinking` block truncated at the cut point (2,521 chars in
run-2 / 2,504 in run-4 — the stream count at abort time). No text block, no
toolCall.
**Consequence for the post-hoc detector:** an aborted partial is just an
assistant message with `stopReason=aborted` and short thinking — it cannot
false-fire R1 (needs a ≥5-tile repeat; a 2.5k-char partial cannot contain 5
non-overlapping 30-char repeats of one unit unless the model was literally
looping) and cannot fire R3 (needs tlen > 4000). Safe.

## (b) Exact `turn_end` field names + stopReason values — **captured**

`turn_end` raw keys: `[type, turnIndex, message, toolResults, messageEntryId,
toolResultEntryIds, outcome, entries, continue, context]`.
`stopReason` values observed across runs: `"stop"` (run-1 natural end),
`"aborted"` (mid-stream cut), `"toolUse"` (turn ended with tool calls),
`"error"` (post-boundary-abort extra turn). `outcome` values: `"completed"`,
`"aborted"`, `"error"`.
**Verdict: MATCH** (expectation: fields exist and are readable at the
boundary — the guard's log schema (`event`/`outcome`/`stopReason`) is
satisfiable).

## (c) `ctx.abort()` from a `turn_end` boundary handler on a tool-call turn — **captured, as predicted**

Run-4: turn 2 ended with a bash tool call (stopReason=`toolUse`,
toolResults=1) → `ctx.abort()` in the turn_end handler (wall 0 ms) → the
agent loop's already-committed continuation fired ONE extra provider request,
which failed on the aborted signal:
- **exactly 1 extra `turn_end` event** (turnIndex 1): `outcome: "error"`,
  `stopReason: "error"`, message content EMPTY (no blocks), zeroed usage;
- then `agent_settled` with `aborted: true`; session idle.
**Verdict: MATCH** — the plan predicted "an extra `stopReason:
"aborted"/"error"` turn — verify, do not assume"; observed = `"error"`.
Recorded: extra turn_ends = 1.

## (c2) The recovery hinge — **WORKS; exact sequence pinned**

**Artifact locations (review round 1, F1):** positive-path artifacts =
`probe/runs/run-4/` (state.jsonl timeline, raw.jsonl payloads, sessions/,
cli-unknown-flag.out). The NEGATIVE CONTROL was originally run-2, whose
artifacts the old runner's `rm -rf` destroyed; it is REGENERATED in-tree as
`probe/runs/run-<ts>-negative/` (probe-negative.ts + run-probe-negative.sh)
and verified by `check-probe-artifacts.sh`. The executable oracle is
`check-probe-artifacts.sh` (F2): it asserts every pinned value below against
the committed artifacts and exits non-zero on drift.

Sequence that ships (run-4, all timings from state.jsonl):

```
1. mid-stream:  ctx.abort()            (at thinkingChars 2504; call wall 1 ms)
2. run settles: turn_end(outcome=aborted) → agent_settled(aborted=true)
3. nudge:       pi.sendUserMessage(prose)  FROM THE agent_settled HANDLER
                (3 ms after abort begin; message lands as a plain user line
                 in the same session file)
4. fresh turn:  TURN_START in the SAME session; first token 608 ms after the
                send; model complies (thinking 7,065 chars → bash tool call
                → toolResult; run-3 variant: text-only reply)
```

**NEGATIVE CONTROL (run-2 original; REGENERATED in-tree as
run-<ts>-negative — review round 1, F1):** the same send issued from the
`turn_end` boundary handler of the aborted turn is **silently dropped** — no
session line, no turn; the original session idled 600 s to the watchdog.
Root cause (docs + behavior): `turn_end` runs *before* the run settles, so
the session is not yet idle; the send queues onto the (aborted) run and is
discarded with it. The documented boundary for starting runs is
`agent_settled` ("runs requested here start after all settled handlers
finish") — confirmed live. **Honesty note:** the original run-2 artifacts no
longer exist on disk (destroyed by the old runner's `rm -rf` before
per-run subdirectories existed); the claim survives via (a) the regeneration
run (fresh, in-tree, assertion-gated) and (b) this transcribed record. The
regeneration run is the standing evidence; if it ever prints
NEGATIVE-CONTROL-REFUTED, the behavior changed and the report goes to the
orchestrator — no silent re-fold.

**Wall time abort → first token of reply: ~610 ms** (send→token 608 ms;
abort→send 3 ms).

**Verdict: MATCH the owner's prior (D-aa) and the E16 source reading — with
one correction:** the send must go out at `agent_settled`, not `turn_end`.
The E16 reading "sendUserMessage → prompt() → _startRun when idle" was
correct; the unexamined assumption was that a turn_end-boundary send is
"when idle" — it is not. This is a silent-dependency closed to "tested"
(02).

## (d) Nudge delivery — **captured**

- From the `agent_settled` handler: lands as a **plain `user` message** with
  `content: [{type:"text", text: <exact prose>}]` in the session file
  (run-4 line 6). The model's next turn responds to it normally (thinking +
  tool calls per the prose).
- During an active run (`deliverAs: "followUp"`, sent before the cut in
  runs 2–4): the message is queued and then **discarded with the aborted
  run** — no session line, no later delivery (the queued marker
  "QUEUED-DELIVERED" never appeared). Record only; the product path
  never sends mid-run.
**Verdict: MATCH** (expectation: prose lands as a user message the model
responds to — the derived-state scan for the exact nudge prose in history
has a well-defined target).

## (e) Subagent self-detection — **captured; predicate pinned**

- Child lane (spawned 2026-11-05, lane `ws0-e-subagent-lane`): env contains
  `PI_SUBAGENT_NAME=ws0-e-subagent-lane` (plus `PI_SUBAGENT_ID`,
  `PI_SUBAGENT_SURFACE`, `PI_SUBAGENT_SESSION`, `PI_SUBAGENT_ACTIVITY_FILE`);
  session file under `~/.pi/subagent-sessions/--home-sid-projects-pi--/`.
- Main probe session (and this orchestrator session): `printenv | grep
  '^PI_SUBAGENT'` → **absent** (the probe's own nudge turn ran the check and
  got `MAIN-NO-SUBAGENT-ENV`).
- **Predicate for `degradation_watch: "subagents"`** (review round 1, F5:
  the single-signal predicate + the "spawner line 1834" anchor are unstable —
  a spawner refactor that also exports the var to the parent would silently
  invert the scope split): **dual signal** —
  `Boolean(process.env.PI_SUBAGENT_NAME) || sessionPath.startsWith("~/.pi/subagent-sessions/")`,
  with the fired signal logged (post-hoc diagnostics). The spawner-source
  anchor is replaced by an assertion in check-probe-artifacts.sh against the
  committed lane env dump.
- **Artifacts (review round 1, F5):** child-side env dump committed at
  `probe/e-lane/env-dump.txt` (from the spawned lane's own toolResult); the
  main-side absence is in the run-4 session's toolResult
  (`MAIN-NO-SUBAGENT-ENV`). Both asserted by check-probe-artifacts.sh.
**Verdict: MATCH** (expectation: env present in child, absent in main —
per-instance scope split is implementable without cross-process state).

## (f) CLI tolerance of unknown `--flags` — **captured (record)**

`pi --definitely-not-a-flag --print hi` → `Error: Unknown option:
--definitely-not-a-flag`, **exit 1**.
**Consequence (§3.4 wiring):** custom CLI flags are NOT an option — the
CLI-level override story is env vars (`DEGRADATION_WATCH` /
`DEGRADATION_NUDGE_RECURRENCE` / `DEGRADATION_NUDGE_PROMPT`) + the in-session
`/degradation` command, exactly as pinned in D-x.

## Unexercised branches (honest record — review round 1, F4)

The probe is throwaway by design, but its branch coverage has limits, and
the product inherits them:

- **The no-compliance path** (nudge answered with text only, no tool call —
  the `CAUTION-nudge-response-no-toolcall` branch) was exercised live in
  run-3 (the model pasted the expected command output as text); run-3's
  artifacts were destroyed by the old `rm -rf` and are not regenerated
  (model compliance is non-deterministic — re-rolling a 26B model is not a
  test). **Consequence for WS3 (pinned in the plan, D-ae):** the product's
  no-compliance behavior (nudge sent → model does not act → re-degeneration
  inside the window → cut + loud, no second nudge) must be verified by a
  DETERMINISTIC SCRIPTED-MODEL integration test in A2, not by re-rolling the
  probe. The derived-state design already defines the behavior; the test
  proves the wiring.
- **The `armNoTurnFallbacks` ladder** (NUDGE-B/C delayed sends, HINGE-FAILED
  + shutdown) never executed in any run (the settled send worked first try).
  It is probe-only scaffolding — the product ships a single send point
  (agent_settled) with no fallback ladder (E17: the settled send works; a
  failed send is HINGE-FAILED-class = cut + loud, per the fail-open
  contract). No product code inherits this branch.
- **The burn-phase boundary fallback** (thinking too short to arm the
  mid-stream cut → boundary abort) was exercised in no correctly-armed run.
  Same disposition as above: the product's no-delta/no-threshold fallback is
  a turn-boundary cut, covered by the R5-boundary fixtures (WS1) and the A2
  baits (WS3).

## Run log (honest record)

- **run-1**: state-machine authoring defect (the burn phase was never armed —
  the run completed naturally; no cut/nudge executed). Caught live; fixed
  (first assistant `message_start` arms the phase). Data kept: (a) deltas,
  (b) turn_end shape.
- **run-2**: cut + turn_end-boundary nudge. Nudge DROPPED (negative control
  above). 600 s idle → watchdog.
- **run-3**: cut + agent_settled nudge → fresh turn, but the model answered
  with text (pasted the expected command output) — no tool call → boundary
  abort not exercised. Nudge text revised (run-4).
- **run-4**: full chain: cut → settled nudge → compliant tool-call turn →
  boundary abort → extra error turn → settled(aborted) → clean shutdown.
  39.6 s wall. **THE banked positive datum** (pinned values in the sections
  above; artifacts now at `probe/runs/run-4/` after the D-ae/F1 rework).
- **run-5 (NEGATIVE ATTEMPT 1 — FAILED ITS OWN ASSERTIONS, honest record)**:
  the cut happened (session: aborted at thinking 2510, errorMessage
  "Operation aborted") and watchdog/DONE fired — but the state log was ZERO
  BYTES and the v2 send never happened. Root causes (both in
  probe-negative.ts, fixed with in-code comments): (1) `st()` used the 3-arg
  `appendFileSync(file, data, "\n")` form — 3rd arg is options/encoding, so
  every log call threw ERR_UNKNOWN_ENCODING, silently eaten by the catch
  (probe-events.ts concatenates `+ "\n"` to the data — the correct form);
  (2) `doCut()` omitted `phase = "await-aborted"`, so the neg-send branch
  never armed. Third trap the same hour: a tmux pane does NOT inherit
  `export`ed vars from the runner shell when a tmux server is already
  running — the env now rides in the pane command string
  (`LG_PROBE_DIR=... pi ...`), fixed in both runners. Lesson class: silent
  catch around logging + a runner that always exits 0 = invisible total
  failure while the interesting behavior kept working.
- **run-5b (NEGATIVE CONTROL — CONFIRMED)**: cut at thinking ≈ 2500 →
  `turn_end` outcome=aborted → NEG-SEND-FROM-TURN-END-BOUNDARY →
  `agent_settled` (no new turn) → 120 s observation →
  **NEGATIVE-CONTROL-CONFIRMED** (no turn, NO NEG-NUDGE line in the session
  file) → clean SHUTDOWN, 135.7 s. Artifacts:
  `probe/runs/run-20261105T230657Z-negative/` — this is now the STANDING
  evidence for the D-ac send-point decision (the original run-2 artifacts
  were destroyed by the old runner's `rm -rf`; F1).
- **run-6 (POSITIVE under the reworked runner — PASSED)**: reproducibility
  of the run-4 chain under per-run subdirectories + fail-capable post-run
  assertions. Cut at thinking 2,520 (643 delta updates) → nudge from
  `A-agent-settled-handler`, first token 612 ms after the send → nudge
  response was a **compliant bash tool-call turn** (toolResult:
  `MAIN-NO-SUBAGENT-ENV\nprobe-toolcall\n` — the full (e)-check in the main
  session) → boundary abort → exactly 1 post-boundary
  `turn_end` (outcome=error, empty content) → clean SHUTDOWN, 18.7 s wall.
  Runner sequence assertions OK; `check-probe-artifacts.sh` GREEN against it
  (24/24 with the negative control). Artifacts:
  `probe/runs/run-20261105T232021Z/`.

## Fold required in the plan (adjudication input)

The nudge send point moves from "turn_end boundary handler" (D-x/D-z
wording) to **`agent_settled` of the aborted run** — the only send point
proven live to start a fresh turn. Everything else in the D-z design
(cut mid-stream, prose at the reset point, derived state, window semantics)
is unchanged. The plan's WS0(c2) wording "abort-then-send" now reads:
abort (mid-stream) → settle → send (from agent_settled) → fresh turn.

## Oracle hardening (D-ag, review round 2, 2026-11-06)

Both round-2 R6 lanes (WS0 scope and WS1 scope, independent) converged on
the same gate weaknesses; all applied:

- **Environment independence (F-1 / F-R6-1)**: the oracle used bash process
  substitution (`<(…)`), which requires `/dev/fd` — absent in the review-lane
  sandbox, where it REDD the oracle on the pristine tree (reproduced).
  Replaced with captured-variable form. The oracle must run green in ANY
  POSIX-ish environment.
- **Vacuous (d) assertion (F-2)**: `(d) queued send never delivered` grepped
  a state line the probe never writes — it could never fail. The real
  evidence is in the SESSION file: `QUEUED-DELIVERED` (model delivery
  marker) and `PROBE-QUEUED-FOLLOWUP` (the queued user line) must both be
  absent. Verified 0/0 in both banked positive sessions; now asserted.
- **Unimplemented (a2) comment (F-3 / F-R6-3)**: "later assistant lines must
  not also be aborted" was comment-only. Now counted: exactly ONE aborted
  assistant line required.
- **Missing negative invariants (F-R6-3)**: the oracle asserted the positive
  chain but not its load-bearing negations — a swapped-in watchdog-fired or
  CAUTION-diverged run would have stayed GREEN. Now asserted: no
  `WATCHDOG-FIRED`, no `CAUTION-`, clean shutdown label
  `agent_settled-post-boundary`.
- **Deterministic state-machine selftest (F-R6-2)**: `probe-selftest.mts`
  drives both probe extensions with a fake `pi` (faked timers, no model, no
  tmux, <2 s): NEG-CONFIRMED, NEG-REFUTED (the report-don't-refold branch),
  and the full POS chain (queued send → cut → NO send from turn_end →
  agent_settled nudge → fresh turn → first-token wall → compliant tool-call
  turn → boundary abort → exactly-1 post-boundary error turn → clean
  shutdown label, no HINGE-FAILED/CAUTION/watchdog). Both run-5 root causes
  are mutation-proven against it: the 3-arg `appendFileSync` form and the
  missing `phase = "await-aborted"` transition each FAIL the selftest;
  restore → GREEN. Wired into `check-probe-artifacts.sh` as a gate check.
- **Oracle fail-capability (seam note, both lanes)**: the oracle now
  asserts its own ability to go red — a mutated copy of the positive run
  (nudge `which` → `MUTATED`) must make it exit non-zero.
- **F-4 (plan)**: the dual-signal predicate's path form pinned to the
  resolved ABSOLUTE form (matching `probe/e-lane/env-dump.txt`); WS3 ships a
  2-vector predicate selftest (env-only / absolute-path-only / neither).

Oracle after fold: `PROBE-ARTIFACTS: GREEN` in the no-`/dev/fd` environment
(all banked-run assertions + the 5 new check groups).
