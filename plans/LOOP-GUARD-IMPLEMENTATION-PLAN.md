# Implementation Plan — loop-guard (in-harness degeneration guard)

v1 — 2026-11-02. Plan of record (authoritative copy: this file).
Supersedes the external-daemon kill path in `plans/WATCHDOG-AUTO-KILL-PLAN.md`
(the daemon stays as process-level **backstop**, see §10).

Practice: `process-standards-export/` (02 planning loop, 10 verification,
11 lifecycle hazards). Tooling-first, deterministic, **proven before trusted**.

---

## Status (2026-11-02)

**PLAN v1 — awaiting plan audit / owner confirm-me flags (§13).**
No code exists. No lane config changes in this plan.

---

## 1. Mandate and evidence

Owner ruling (2026-11-02): auto-termination of degenerate lanes "belongs in the
pi harness itself"; external-daemon kill is "messy". Approved direction:
in-harness `loop-guard` extension (deterministic detection → `ctx.abort()` →
optional fresh-session handoff), watchdog retained as backstop.

Evidence base (all verified, see memory `1793645194615` for the upstream scan):

| # | fact | source |
|---|---|---|
| E1 | Gemma looped lane `c8194a23` (2026-10-31): one 735,498-char thinking turn, 212,884 output tokens, stop=length, ~59 min; second turn looped again; owner interrupted | session file |
| E2 | Gemma worker lane `69084ed1` (2026-11-02): 677 "Wait, I'll check X / Safe." lines = same 8 real handlers cycled ~85×; source has exactly 10 handlers/20 log lines, so a genuine sweep is 8–20 lines | session file + source grep |
| E3 | K2 production loops: stuck-state thinking (90–166k ctx) + action loop (same grep ~935×, ws06) | tuning log entries 8–11 |
| E4 | detect.py (deterministic, no LLM) verdicts all of the above DEGENERATE and the 16h/240k clean lane `e8a0bdcc` CLEAN | `tools/k2-loop-test/detect.py` + runs |
| E5 | Thresholds calibrated: real loops 10–50× attractor repetition; legitimate hard-suite h3 deliberation peaked at 4× → R1 threshold 5 separates cleanly | detect.py docstring |
| E6 | pi 1.4.0 extension API has everything needed: `turn_end` (event.message/toolResults/outcome), `message_start/update/end`, `tool_execution_end`, `ctx.abort()`, `ctx.newSession()`, official `handoff.ts` example (fresh session + generated prompt) | local `docs/extensions.md`, `examples/extensions/` |
| E7 | Upstream stance: content-filtering belongs in extensions (PR #10829 "demonstrate durable filtering of degenerate output"; no core hook added); upstream maintainers run such guards privately (issue #10017: "an extension guard that aborts a degenerate run mid-stream") | GitHub scan |
| E8 | Known API gap: `tool_call`/`tool_result` do NOT fire for truncation-failed calls → observe via `tool_execution_end` | issue #9561 |
| E9 | Residual class no in-process code can catch: wedged provider stream hangs the loop forever, Escape doesn't cancel (open upstream #8331) + dead processes → watchdog backstop | issue #8331 |
| E10 | Docs warning to honor: "an unconditional `continue: true` is evaluated again after the next response and can create an endless loop" | local `docs/extensions.md` |

## 2. Goals / non-goals

**Goals**
1. Deterministic in-harness detection of the three verified degeneration
   shapes (R1 verbatim attractor, R2 thinking-stall, R5 action loop) plus R4
   thinking-burn, in every pi session (lanes + interactive), no LLM in the loop.
2. On strong signal: stop the run (`ctx.abort()`) and leave an unambiguous log
   + signal artifact for post-mortem.
3. Optional (owner-gated) automatic recovery: fresh session + generated handoff
   prompt with anti-loop directive (our standing rule, mechanized).
4. Shadow mode first; promotion to acting modes only after measured
   zero-false-positive on real traffic.

**Non-goals**
- No model-side fix (sampling/thinking config already applied separately).
- No crash/restart-loop limiting (that is pi-durable's `restartLimit`;
  different failure class — content-degenerate turns are "successful"
  generations).
- No changes to llama.cpp, router, planner.
- No killing of *processes* (the extension cannot and will not; backstop does).

## 3. Design

### 3.1 Placement and load

- `~/.pi/agent/extensions/loop-guard/index.ts` — global extension, auto-loaded
  in every pi process (parent session, subagent lanes, headless runs).
- One extension instance per pi process ⇒ per-lane in-memory state, no shared
  mutable state, no IPC. (Matches how `guard`/`memory`/`monitor` are loaded.)
- Project-side tooling under `~/projects/pi/tools/loop-guard/` (fixtures,
  diff-test, probe, runbook README). Plan doc is the only cross-tree artifact.

### 3.2 Detection (behavior-identical port of detect.py)

| rule | shape | threshold (calibrated, E5) | action class |
|---|---|---|---|
| R1 | 30-char unit repeated inside ONE thinking block (>300 chars) | ≥ 5× | **strong** |
| R2 | thinking > N chars, no tool call, visible text < 50 | N = 8000 | **strong** |
| R4 | stopReason=length, thinking > 4000, text < 50 | — | **strong** (burn = the kill moment) |
| R5 | consecutive (near-identical command key, ratio ≥ 0.85) with byte-identical tool results | run ≥ 5 | **strong** |
| R3 | aborted thinking-only turn | — | report-only |

`cmd_key`: bash → first pipeline segment [:120]; other tools →
name + sorted-args JSON [:120] (same as detect.py).

Verdict: **DEGENERATE** = R1 ∨ R2 ∨ R4 ∨ R5-run≥5 (R4 promoted from
report-only vs detect.py: in the daemon plan it was already part of the kill
trigger; a pure R4 burn is exactly the 59-minute shape in E1).

### 3.3 Observation points

- **`turn_end`** (primary): full assistant message + toolResults + outcome are
  persisted; evaluate R1/R2/R4 on `event.message`, update R5 rolling deque of
  `(cmd_key, result_hash)` from `event.toolResults`.
- **`message_end`** (mid-turn early cut, v1.1 if Phase-0 probe shows deltas
  arrive): streaming thinking accumulator; R1 sliding 30-char-unit counter +
  length-burn watch. Goal: cut an E1-style burn at ~8k chars + active attractor
  instead of at stop=length (59 min → ~1–2 min). **If `message_end`/
  `message_update` do not expose thinking deltas, v1 ships turn_end-only** —
  the 49,152-token output cap already bounds burns to minutes; no blocker.
- **`tool_execution_end`**: fallback/verification path for R5 pairs (E8:
  truncation-failed calls only appear here).

### 3.4 Action ladder (config `mode`, owner-gated promotions)

| mode | on strong signal |
|---|---|
| `shadow` (default at install) | log + signal file only. Never touches the run. |
| `abort` | + `ctx.abort()` if a run is active (stops the next turn from starting); log |
| `handoff` | + `ctx.newSession()` with generated handoff prompt (pattern of official `handoff.ts`): last clean messages summary + degeneration evidence + anti-loop directive ("stop re-verifying already-verified items; ship the report with the evidence you have — the AGENTS.md standing rule in the lane cwd") |

Action ladder invariants (process standards 04/11):
- **fail-open**: every handler body in try/catch; on internal error → log +
  pass through. A guard must never crash or slow a healthy lane.
- **anti-flap**: ≤ 1 action per session per 600 s (in-memory + state file
  `loop-guard-state.json` with ts+reason for post-mortem).
- **lineage**: the guard only acts on the session it is loaded in (no process
  discovery, no external kills — structurally satisfies "kill by recorded PID
  only").
- **no self-amplification**: guard never queues a follow-up that could itself
  degenerate; handoff prompt is fixed template + evidence, no free generation
  of instructions (E10 lesson).

### 3.5 Logging and artifacts

- `~/.pi/agent/extensions/loop-guard/loop-guard.log` — append-only JSONL:
  `{ts, mode, session, event, verdict, rules:{R1..}, stats, action, detail}`.
- `~/projects/pi/tools/k2-loop-test/loop-guard-signal.txt` — last-action block
  (same pickup convention as `watch-gemma-signal.txt`).
- Detector is pure: `evaluate(sessionLines) → verdict` exported separately so
  the diff-test can drive it directly without a pi process.

## 4. Workstreams and waves

Waves open on the previous wave's banked outputs (02). Briefs: mandate / file
set / oracle per workstream.

**Wave 0 — probes (no production code)**
- WS0 `probe-events`: pin exact event shapes on pi 1.4.0 (checklist: "a
  primitive's actual operation granularity was verified before the design
  relied on it").
  - Files: `tools/loop-guard/probe-events.ts` (tiny throwaway extension that
    logs raw `message_update`/`message_end`/`turn_end`/`tool_execution_end`
    payloads to a file), one short host-side pi session to run it.
  - Oracle: written `PROBE-RESULTS.md` stating (a) does streaming expose
    thinking deltas + when, (b) exact `turn_end` field names, (c) `ctx.abort()`
    mid-stream behavior, (d) `ctx.newSession(options?)` shape/cwd semantics.
    Design decisions D-a/D-b below close on this evidence.
- WS1 `port-detector`: TS port of detect.py (pure module, no pi imports).
  - Files: `~/.pi/agent/extensions/loop-guard/detector.ts`,
    `tools/loop-guard/diff-test.sh`, `tools/loop-guard/fixtures/` (5 files:
    `c8194a23` degenerate turns, `69084ed1` sweep turn, ws06 action-loop
    excerpt, `e8a0bdcc` clean excerpt, hard-suite h3 deliberation borderline).
  - Oracle: **differential test** — for every fixture, `detect.py` verdict ==
    TS detector verdict AND rule hits match. (A clean result from an
    unverified detector is evidence of nothing — 10.)

**Wave 1 — shadow extension (banked = acceptance A1)**
- WS2 `shadow`: extension wiring (config, logging, state, `turn_end` handler
  calling the pure detector), mode=shadow, fail-open guards.
  - Files: `~/.pi/agent/extensions/loop-guard/index.ts`, `config.json`.
  - Oracle: A1 below.

**Wave 2 — acting (owner gates each promotion)**
- WS3 `abort`: mode=abort behind config; mid-stream cut only if WS0 proved
  deltas (else turn_end abort — still stops the *next* turn).
  - Oracle: A2 (live bait + live clean, owner-run lane).
- WS4 `handoff`: mode=handoff with fixed-template handoff prompt.
  - Oracle: A3 (degenerate lane recovers into a fresh session that ships a
    coherent wrap-up; fresh session id ≠ degenerate id — the standing rule,
    mechanized).

**Wave 3 — hardening (optional, if traffic warrants)**
- WS5 `metrics`: weekly summary script over the log (hits by rule, FP
  incidents, mean time-to-cut) → informs threshold review. No code in lanes.

## 5. Acceptance tests (falsifiable)

- **A1 shadow correctness** (Wave 1 bank):
  1. Differential test green on all 5 fixtures (incl. borderline h3 = CLEAN).
  2. ≥ 3 real lanes run under shadow (mix of worker/review); log shows correct
     verdicts per lane (CLEAN lanes CLEAN; any degenerate lane flagged with the
     right rule); **zero actions, zero latency perturbation observable**
     (lane wall times normal).
  3. Kill-test of fail-open: a deliberately broken detector build (env flag)
     logs the error, lane completes normally.
- **A2 abort** (Wave 2 bank, owner-gated):
  1. Bait lane (prompt reproducing finalization, host-run): guard fires, run
     stopped, signal file written; total burn ≤ 2 min (vs 59 min, E1).
  2. Clean control lane (a normal small task): completes, **no** guard
     action in log (false positive = wave failure, not a note).
- **A3 handoff** (Wave 3 bank, owner-gated):
  1. Bait lane: fresh session spawned, handoff prompt contains evidence +
     anti-loop line, fresh lane ships a coherent report; no re-degeneration on
     the handoff (if it degenerates again, that is a model fact to record,
     not a guard bug — the guard must still cut it).

## 6. Test strategy notes

- Fixtures are **excerpted** (first degenerate turn + 2 surrounding), stored
  under `tools/loop-guard/fixtures/` — no credential material; session files
  contain no secrets (local-model sessions), verified by `secret-scan.sh`
  before commit to the fixtures dir.
- Re-verify (10): after any pi version bump, re-run the differential test +
  one shadow lane before trusting.
- The guard's own log lines are greppable by the existing watchdog script if
  ever wanted for correlation (no dependency either way).

## 7. Rollout sequence

1. Owner approves plan (confirm-me §13).
2. Wave 0 + Wave 1 built by me; A1 run; report with evidence.
3. **Owner gate 1**: promote to `abort` (config edit, one line). A2 run.
4. **Owner gate 2**: promote to `handoff`. A3 run.
5. Watchdog remains enabled as backstop (E9). Daemon kill plan remains filed,
   demoted to "backstop-of-the-backstop".

## 8. Rollback

- Any wave: set `mode: "shadow"` (or `enabled: false`) in `config.json`;
  extension reloads on next session start; zero state to clean (log/state files
  kept for post-mortem, deletable manually).
- Full removal: delete `~/.pi/agent/extensions/loop-guard/`. No lane, router,
  or model config is touched by this project at any point.

## 9. Risks and mitigations

| risk | mitigation |
|---|---|
| False positive kills good work | calibrated thresholds (E5); shadow-first; A2 clean-control is a hard gate; fail-open; 600 s anti-flap; every action logged with full rule detail |
| `message_update` lacks thinking deltas | v1 = turn_end-only (burns already bounded to minutes by the 49,152 cap); mid-stream cut deferred to WS3 if probe proves it |
| `ctx.abort()` mid-stream no-op | probe WS0 pins behavior; fallback = turn_end abort (cuts the *next* turn — the loop's actual time sink) |
| Extension bug destabilizes lanes | fail-open try/catch; A1.3 kill-test; extension is additive (no tool/prompt changes) |
| pi upgrade changes event API | differential test re-run on bump; extension logs pi version in each log line |
| Guard interacts with pi's own compaction of degenerate turns | independent, both logged; compaction operates on the session file, guard on the live loop — no shared state |
| Handoff prompt itself misleads the fresh lane | fixed template + evidence only (no free-form generation); anti-loop line identical to the proven AGENTS.md rule |
| Bait test doesn't reproduce | bait already proven twice (E1/E2 shapes); if it fails to trigger, A2 is inconclusive (not a pass) — report honestly (14) |

## 10. Relationship to existing controls

| control | role after this project |
|---|---|
| `watch-gemma-lane.service` (systemd, all-lane) | **backstop**: process-level wedges (E9), dead lanes, NO-PROGRESS across all models — the only thing that can kill the *process* |
| `plans/WATCHDOG-AUTO-KILL-PLAN.md` | demoted: daemon kill only if the in-harness guard proves unable (A1/A2 failure) |
| `~/projects/llama-pool/AGENTS.md` anti-loop rule | unchanged; quoted verbatim into the handoff prompt |
| Gemma card-sampling + 49,152 cap + thinking control | unchanged; orthogonal (cost-bounding + off-switch) |

## 11. File manifest (scope)

In scope:
- `~/.pi/agent/extensions/loop-guard/index.ts`
- `~/.pi/agent/extensions/loop-guard/detector.ts`
- `~/.pi/agent/extensions/loop-guard/config.json`
- `~/projects/pi/tools/loop-guard/{probe-events.ts, diff-test.sh, fixtures/*, PROBE-RESULTS.md, README.md}`

Explicitly out of scope: anything under `llama.cpp`, router/planner files,
`models.json`, the watchdog script (read-only correlation at most), other
extensions.

## 12. Decision register (decisions made on owner's behalf)

| decision | rationale | confirm-me? |
|---|---|---|
| D-a: turn_end-only in v1 (mid-stream cut deferred pending WS0 probe) | proven-before-trusted; cap already bounds burns | no |
| D-b: R4 promoted to strong (was report-only in detect.py) | E1 burn IS the 59-min cost; daemon plan already treated it as kill trigger | **yes — confirm** |
| D-c: guard applies to the interactive parent session too (not just lanes) | consistency; a degenerate parent is the worst case to be unguarded | **yes — confirm** |
| D-d: handoff prompt = fixed template + evidence, no free generation | E10 (self-amplification) | no |
| D-e: watchdog stays enabled throughout | E9 residual class | no (owner already ruled) |

## 13. confirm-me flags (owner)

1. **D-b**: R4 (stop=length thinking-burn) as a strong/acting rule — not just
   logged? (Recommended: yes.)
2. **D-c**: loop-guard loads in the interactive session (me) as well — a
   degenerate interactive session would be aborted by the guard too.
   (Recommended: yes.)
3. Gate order: shadow → abort → handoff, each an explicit owner action.
   (Recommended: yes; no auto-promotion.)
