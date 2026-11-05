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

**NEGATIVE CONTROL (run-2, banked):** the same send issued from the
`turn_end` boundary handler of the aborted turn is **silently dropped** — no
session line, no turn; the session idled 600 s to the watchdog. Root cause
(docs + behavior): `turn_end` runs *before* the run settles, so the session
is not yet idle; the send queues onto the (aborted) run and is discarded with
it. The documented boundary for starting runs is `agent_settled` ("runs
requested here start after all settled handlers finish") — confirmed live.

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
- **Predicate for `degradation_watch: "subagents"`**: `Boolean(process.env.PI_SUBAGENT_NAME)`
  (spawner source line 1834 sets it in the child only). Session-dir check
  (`~/.pi/subagent-sessions/`) is redundant given the env var; the env var
  is the predicate.
**Verdict: MATCH** (expectation: env present in child, absent in main —
per-instance scope split is implementable without cross-process state).

## (f) CLI tolerance of unknown `--flags` — **captured (record)**

`pi --definitely-not-a-flag --print hi` → `Error: Unknown option:
--definitely-not-a-flag`, **exit 1**.
**Consequence (§3.4 wiring):** custom CLI flags are NOT an option — the
CLI-level override story is env vars (`DEGRADATION_WATCH` /
`DEGRADATION_NUDGE_RECURRENCE` / `DEGRADATION_NUDGE_PROMPT`) + the in-session
`/degradation` command, exactly as pinned in D-x.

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
  39.6 s wall.

## Fold required in the plan (adjudication input)

The nudge send point moves from "turn_end boundary handler" (D-x/D-z
wording) to **`agent_settled` of the aborted run** — the only send point
proven live to start a fresh turn. Everything else in the D-z design
(cut mid-stream, prose at the reset point, derived state, window semantics)
is unchanged. The plan's WS0(c2) wording "abort-then-send" now reads:
abort (mid-stream) → settle → send (from agent_settled) → fresh turn.
