# WS2 BRIEF — wiring (report-only extension)

Status: OPEN (2026-11-07). Wave 1. Opens on Wave 0 banked (`f423d3b`).

## Mandate (verbatim from plan v1.13.6, §4 Wave 1)

> **Wave 1 — report-only extension (banked = acceptance A1)**
> - WS2 `wiring`: extension wiring — config (the 3 keys + env overrides + the
>   `/degradation` command), logging, per-instance scope self-detection (WS0(e)
>   predicate), `turn_end` handler calling the pure detector + the §3.4 decision
>   rule, fail-open guards. Ships with `degradation_watch: "off"` until A1+A2
>   are green; the report-only stage runs under the internal env hook
>   `LOOP_GUARD_REPORT_ONLY=1` (log + signal, zero actions — a TEST HOOK, not a
>   product config value; same pattern as `LOOP_GUARD_SELF_BREAK=1`). Config is
>   re-read on every `turn_end` evaluation (D-l pin; no cached config).
>   - Files: `~/.pi/agent/extensions/loop-guard/index.ts`, `config.json`,
>     `{ "degradation_watch": "off", "degradation_nudge_recurrence": 20000,
>     "degradation_nudge_prompt": "<default prose>" }` at install),
>     `~/projects/pi/tools/loop-guard/README.md` (runbook), and the E11 lane-
>     load registration line in
>     `~/.pi/agent/extensions/pi-interactive-subagents/config.json`
>     (`subagentExtensions` += loop-guard path) — a WS2 step, not an A1.2
>     discovery.
>   - Oracle: A1 below.

## Scope additions discovered pre-build (recorded, to be folded as a plan decision)

1. **Incremental detector entry point is missing from WS1's port.** §3.3 pins
   (round 9 P1-F4): the TS port must expose BOTH `evaluate(sessionLines)` AND
   `update(state: DetState, msg, results: ToolResultMsg[]): DetState` (PURE;
   `DetState = { deque: [cmdKey, resultText][], per-rule counters }`), with a
   unit test pinning `fold(update, sessionLines) === evaluate(sessionLines)` on
   every fixture. WS1 shipped only `evaluate`. WS2 closes this — the live
   extension must drive `update` incrementally (O(1)/turn; re-running
   `evaluate` over a growing whole-session buffer is O(n²) and collides with
   A1.2's zero-latency-perturbation acceptance).
2. **Hook channel for spawned lanes.** Spawner env is built as a fixed prefix
   (`PI_SUBAGENT_*`, `PI_DENY_TOOLS`, …) over the multiplexer pane env —
   EMPIRICALLY VERIFIED 2026-11-07 (`probe/e-lane/env-full-dump.txt`): the lane
   env carries a DIFFERENT `HERDR_PANE_ID` (wN:p11 vs the spawner's wN:p2) and
   lacks the spawner's `PI_JAIL=1`; i.e. a spawned lane does NOT inherit the
   spawning session's env. An env var cannot therefore be delivered to spawned
   lanes from a running session. The hook is implemented as: `process.env`
   value (primary; works for headless runs and owner launches) OR a marker file
   `~/.pi/agent/extensions/loop-guard/report-only` (test-stage channel for the
   live fleet; created by the A1 harness, removed before the owner's flip).
   Same kind of object as the env hook: a test hook, not a product config value.
   `LOOP_GUARD_SELF_BREAK` gets the identical dual channel (A1.4 runs in a
   spawned lane). Fold as plan decision (D-ak) with the env-dump evidence.

## File set (in scope)

- `~/.pi/agent/extensions/loop-guard/index.ts` — the wiring (new).
- `~/.pi/agent/extensions/loop-guard/config.json` — install, `watch: "off"` (new).
- `tools/loop-guard/detector.ts` — add `DetState` / `initialDetState` / `update` /
  `stateResult` / `fold` + parity selftest (repo record; symlink unchanged, D-ab).
- `tools/loop-guard/README.md` — runbook (new).
- `~/.pi/agent/extensions/pi-interactive-subagents/config.json` — `subagentExtensions`
  += `/home/sid/.pi/agent/extensions/loop-guard/index.ts` (E11 line).
- A1 harness + runner under `tools/loop-guard/` (report-only lanes, bait, kill-test).

## Out of scope

- Any action: no `ctx.abort()`, no `pi.sendUserMessage`, no cut — WS3. The
  decision rule COMPUTES the would-be action; it never executes it.
- Handoff (D-y). Metrics (WS5).
- Changes under `~/.local/share/agent-tools` or the router. No `git push`.

## Interfaces relied on (banked, Wave 0)

- `detector.ts`: `evaluate(lines) → DetResult` (WS1, banked).
- WS0 evidence E17: `turn_end` event shape (`event.message`, `event.toolResults`,
  `outcome`, `stopReason`); `PI_SUBAGENT_NAME` env in lanes; `PI_SESSION_ID`/
  `PI_SESSION_FILE` env present in lanes (env-full-dump, 2026-11-07).
- Extension API: `pi.registerCommand(name, {description, handler})`;
  `pi.on("turn_end", …)`; `ctx` — per docs/extensions.md (1.5.0).
- Spawner: `--no-extensions` + explicit `--extension` per `subagentExtensions`
  entry (E11); lane env = multiplexer pane env + spawner prefix.

## Oracle: A1 (plan §5, verbatim requirements)

1. **A1.1** differential test green (all fixtures + detector selftest; now also
   the `fold(update,·) === evaluate(·)` parity selftest on every fixture).
2. **A1.2** ≥ 3 real lanes under report-only (mix of worker/review); log shows
   correct verdicts per lane (CLEAN lanes CLEAN); **zero actions, zero latency
   perturbation observable** (lane wall times normal); **guard provably loaded
   in each lane** (a loop-guard load/log line present for each lane session —
   zero lane entries ⇒ `subagentExtensions` enumeration missing ⇒ A1 failure,
   not a pass on silence).
3. **A1.3** report-only bait (self-contained; E1/E2 finalization-shape): log
   MUST show a DEGENERATE verdict with the right rule(s) and zero actions.
4. **A1.4** kill-test of fail-open: deliberately broken detector build
   (`LOOP_GUARD_SELF_BREAK=1` / marker) logs the error, lane completes normally.

Executable oracle: `tools/loop-guard/check-ws2.sh` (asserts all of the above
against in-tree artifacts; must be fail-capable — a mutated artifact must turn
it red; must run without `/dev/fd`).

## Banking criteria

- Review lanes ok with second-family gate (R4/Gemma + R6/Qwen), findings
  adjudicated.
- A1.1–A1.4 green; `check-ws2.sh` green; `diff-test.sh` green (regression).
- Named commit recorded in `impl/loop-state.md`.
