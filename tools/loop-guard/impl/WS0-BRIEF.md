# WS0 BRIEF — probe-events

Wave 0. Parallel with WS1 (no dependency between their outputs).

## Mandate (verbatim from plan §4, v1.13 `c2c435e`)

> **Wave 0 — probes (no production code)**
> - WS0 `probe-events`: pin exact event shapes on the active pi install,
>   1.5.0 (v1 said 1.4.0; the cited surface is present in both) (checklist: "a
>   primitive's actual operation granularity was verified before the design
>   relied on it").
>   - Files: `tools/loop-guard/probe-events.ts` (tiny throwaway extension that
>     logs raw `message_update`/`message_end`/`turn_end`/`tool_execution_end`
>     payloads to a file; calls `ctx.abort()` from a `turn_end` handler AND,
>     if deltas arrive (items a/a2/c2), mid-stream; then calls
>     `pi.sendUserMessage(<prose>)` after the abort and from a `turn_end`
>     handler — **so every item below is OBSERVABLE in one headless run**; the
>     handoff-command probe items are REMOVED with handoff (D-y); plus one
>     spawned subagent lane for item (e)), one short host-side pi session to run
>     it.
>   - Oracle: written `PROBE-RESULTS.md` stating (a) does streaming expose
>     thinking deltas + when (the mid-stream cut remains deferred regardless),
>     (b) exact `turn_end` field names + the `stopReason` values observed,
>     (c) `ctx.abort()` behavior from a `turn_end` boundary handler on a turn
>     that ended with tool calls (the installed agent loop computes its
>     continuation flag before the finish-turn hooks, so a turn_end abort is
>     expected to surface as the next provider request failing on the aborted
>     signal with an extra `stopReason: "aborted"/"error"` turn — verify, do
>     not assume; record how many extra `turn_end` events fire and with what
>     `outcome`), (c2) **the recovery hinge (D-z) — source-verified (E16);
>     live-confirmation + mechanics pinning, prior = "it works"**: `ctx.abort()`
>     MID-STREAM, then `pi.sendUserMessage(prose)` — EXPECTED per E16 + the
>     owner's UI/parent precedent: a fresh turn starts in the SAME session and
>     the model responds to the prose; pin the exact sequence to ship
>     (abort-then-send vs `deliverAs: "followUp"` while still streaming), the
>     response shape, and the wall time from abort to the first token of the
>     reply. (If the live behavior contradicts the source reading: upstream
>     divergence — report; interim = cut + loud + the owner's manual prompt),
>     (a2) the exact shape of the ABORTED partial assistant message left in the
>     session file (truncated thinking block? `stopReason`? — for the post-hoc
>     detector and the residue analysis), (d) **nudge delivery**:
>     `pi.sendUserMessage(prose)` called from a `turn_end` handler — where it
>     lands in the session file (a new user message?), how the model's NEXT turn
>     looks in response; ALSO called during an active run — queued vs
>     interrupted (for the record; v1 only calls from turn_end), (e) **subagent
>     self-detection**: in a spawned subagent lane — is `PI_SUBAGENT_NAME`
>     present in the child env (spawner source line 1834) and absent in main; is
>     the session path under `~/.pi/subagent-sessions/` — pin the exact
>     predicate for `degradation_watch: "subagents"`, (f) (record) does the pi
>     CLI tolerate unknown `--flags` — for the env-var-vs-CLI-flag story (§3.4).
>     The decision rule's unproven primitives (abort observables, nudge
>     delivery, scope predicate) close on this evidence; D-x is owner-directed —
>     no owner gate remains in WS0.

## File set

In scope:
- `~/projects/pi/tools/loop-guard/probe-events.ts` — the probe extension
  (throwaway; it stays in the repo as the WS0 artifact under review, not as
  product code).
- `~/projects/pi/tools/loop-guard/PROBE-RESULTS.md` — the oracle document.
- `~/projects/pi/tools/loop-guard/run-probe.sh` (or equivalent) — the runner:
  one short host-side pi session + one spawned subagent lane (item e) + the
  CLI flag probe (item f).
- Probe log + session artifacts under `~/projects/pi/tools/loop-guard/probe/`.

Explicitly out of scope:
- Anything under `~/.pi/agent/extensions/loop-guard/` (that is WS2's product
  surface — the probe must not create it).
- `models.json`, router, planner, watchdog, any other extension's code/config.
- The `subagentExtensions` registration (WS2's line).

## Interfaces

- May rely on: installed pi **1.5.0** (re-verify `pi --version` at run time);
  the local llama router on the working env recipe
  (`env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy`); the
  `subagent` tool available in host-side sessions (pi-interactive-subagents
  auto-discovery); E16 source readings (agent-session.js:1928/1649/1989/2837;
  spawner line 1834) as the EXPECTATION to be confirmed, not the evidence.
- Not built yet: everything in WS1/WS2/WS3. The probe imports NOTHING from them.

## Oracle (banking criterion)

`PROBE-RESULTS.md` answers items (a), (b), (c), (c2), (a2), (d), (e), (f) —
each with the observed evidence (payload excerpts / counts / session-file
diffs), the expectation stated up front, and an explicit MATCH / DIVERGENCE
verdict per item. (c2) carries the exact sequence-to-ship decision. A DIVERGENCE
on any item is recorded honestly (it is a finding for adjudication, not a
failure of the workstream per se — the probe's job is to surface it).

## Review round (per loop protocol)

Audit (review lanes against this brief + artifacts) → adjudicate → apply →
re-audit until clean → oracle check (PROBE-RESULTS.md complete + all items
answered with evidence) → bank (named commit, recorded in loop-state.md).

## Notes

- The probe model: use the same local Gemma model the audit lanes used
  (thinking-capable; the E13/E15 class needs thinking deltas to be
  observable) — provider `llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K` on the router,
  49,152 per-turn cap already in effect.
- Keep the probe session SHORT (the plan: "one short host-side pi session").
  One burn-ish turn (for a/a2/c2), one tool-call turn (for c), one nudge
  delivery (d), done.
- The spawned subagent lane for (e) needs a trivial task (print its
  PI_SUBAGENT_NAME / PI_SUBAGENT_AGENT env + confirm its session path).
- Do not modify the router; do not kill processes; probe artifacts are
  local-only.
