# Implementation Plan — loop-guard (in-harness degeneration guard)

v1.10 — 2026-11-04. Plan of record (authoritative copy: this file).
Audit trail: v1 (2026-11-02) → round-1 plan audit: P4 (Gemma, family B)
complete with 3×med findings, applied as D-f/D-g/D-h; P1–P3 (Q4) interrupted
by an external Q4 unload/respawn cycle on the router (infrastructure, not
review failure) — re-run in round 2. Round 2 (2026-11-03): P4 complete (2×med); P1/P2/P3 resumed to completion after 1800 s lane-timeout
kills (infra: Q4 latency under the external unload/respawn cycling — not HTTP 400 "model is not loaded" errors). Round-2 tally (final, post-adjudication):
1×crit (guard absent from lanes: `--no-extensions` lane spawn — P1-F1/P3-R2-1,
escaled from high), 1×high (`ctx.newSession` call context — P3-R2-2),
9 lane-reported med (8 distinct; P1-F3 ≡ P3-R2-4), 3×low — all adjudicated
and applied as D-j…D-o. Round 3 (2026-11-04): all 4 lanes ok (second-family
gate satisfied), zero crit/high — 6×med from P1 (all adjudicated valid,
applied as D-p) + 2×med from P2 REJECTED (`usage.output=212,884` verified
verbatim in the session file; the 677 figure is parsed cycle-lines, verified
682 units in round 2; P2's 73 was a line-grep over single-line JSONL).
Round 4 (rotated-lens pass, 2026-11-04): 2 high reported → both
downgraded/rejected on adjudication (handoff-prompt "unpinned" = WS4
deliverable, downgraded to med; "undefined pickup convention" = misattributed
§3.5 line, rejected as high); 7 med reported → 6 applied + 4 low applied,
1 rejected (the §6 union rule already covers P4's own example); P2 (Qwen)
infra-blocked again (external Q4 unloader, mid-run) — second family did not
complete, so the round does NOT count. Applied as D-q. Round 5 (2026-11-04): P1 (Qwen) 3m+2l all applied; P2 (Gemma) 1 med REJECTED (third attack on the twice-verified 677 count) + E2 wording clarified to stop recurrence; P4 (Gemma) 1 med applied re-scoped (per-fixture expected rule hits pinned); P3 (Gemma) DEGENERATED 2/2 (thinking-burn attractor on the review-trailer text — finalization phase, same phase as E1/E2; burns cap-bounded at 49,152 output tokens — new live data point E13) → re-run on Qwen to complete the round. Zero high across all completed lanes. Applied as D-r. Round 5 complete: P3 re-run on Qwen ok (detect.py CLEAN on the fresh session — no degeneration recurrence; one mid-session `Request timed out` recovered to `stopReason=stop`); its 1 med (stale §9/§10 “verbatim/identical” wording vs the §3.4-pinned directive) applied as D-s. **Round 5 = clean full round (all 4 lanes reviewed, zero high, family gate satisfied).** Round 6 (final rotated pass, 2026-11-04): NOT clean — P2 (Qwen) infra-blocked at the PROBE (probe #1 succeeded, probe #2 failed → the runner's single-shot confirmation probe SKIPped with no retry — runner bug, fixed in the round-7 runner; Qwen healthy post-hoc); P1 (Gemma) reported 1h+3m → post-adjudication **0h**: high REJECTED (the plan names the registered guard command `/loop-guard-handoff` with its handler in §3.4; WS4 now states the registration explicitly) + 3 meds applied as exact-form pinning (cmd_key, result_hash, excerpt = text blocks only); P3 (Gemma) attempt 1 DEGENERATED — an **R5 action loop** 30× (new live data point E14; runner retry CLEAN); P4 clean. Applied as D-t. → v1.7. Round 7 (2026-11-04): P3 (Gemma) CLEAN. P1 (Gemma) reported 1h+2m+1l → **0h post-adjudication** (high → med per round-4 precedent; all applied as pinning: template constraints, signal format, R5 pairwise semantics, R4 units). P4 (Gemma) degenerated 3/3 (E13-shape thinking-burn — third live degeneration in the fleet). P2 (Qwen) OOM ×3 at decode — root cause: 3090Ti 96% full (Q4 21.5GB + Gemma 7MB), Q4 headroom ~1GB; audit config now caps Qwen context; owner-side `llama.sh` ctx shrink requested. Applied as D-u. → v1.8. Round 8 (2026-11-04): the Qwen context cap WORKED (0 OOMs vs round 7's 3×); P2 (Qwen) then failed on a NEW mode — lane timeout ×3 (Qwen at ~60–130s/step cannot finish the E1–E14 data-claims scope in 3600s; attempt 2 was ~80% through at 59 min; all 3 attempts detect.py CLEAN, real work to the kill). Zero high on all Gemma lanes: P4 2 med (A2.1/A3.1 verification criteria), P1 4 med + 2 low — all applied as exact-form/schema pinning. → v1.9; round 9 re-runs P2 at lane-timeout 7200s. Round 9 (2026-11-04): **ALL FOUR LANES ok, zero high, second-family gate SATISFIED** — P2 (Qwen) completed in 32m17s (single attempt, 82 msgs/94 tools, re-verified all 14 evidence claims E1–E14 independently, CLEAN); P4/P3/P1 (Gemma) 6 med total (R5 pairing precision ×2 lenses, log `detail`/`rules` shapes, detector incremental signature, mid-stream abort mechanism) — all applied as the final fold **v1.10 (D-w)**. **Termination pair ESTABLISHED (round 5 clean full round + round 9 clean rotated pass) — plan audit TERMINATED.** Oracle: `tools/loop-guard/audit/ORACLE.md`. See `tools/loop-guard/audit/loop-state.md`.
Supersedes the external-daemon kill path in `plans/WATCHDOG-AUTO-KILL-PLAN.md`
(the daemon stays as process-level **backstop**, see §10).

Practice: `process-standards-export/` (02 planning loop, 10 verification,
11 lifecycle hazards). Tooling-first, deterministic, **proven before trusted**.

---

## Status (2026-11-04)

**PLAN AUDIT TERMINATED — v1.10 (final). Termination pair established: round 5 (clean full round) + round 9 (clean rotated pass: all 4 lanes ok, zero high, second-family gate SATISFIED, P2/Qwen completed in 32m17s and independently re-verified E1–E14). Round-9's 6 med rulings applied as the final fold (D-w, wording/precision only — no mechanism, rule, or fork changes).**
Next: Wave 0 build (WS0 probe → WS1 port + diff-test) — pending owner confirm-me flags (D-b R4 promotion, D-c parent-session load). Oracle: `tools/loop-guard/audit/ORACLE.md`.
No code exists yet (banked fixture `tools/loop-guard/fixtures/r4-only-b2696637.jsonl`
is the only artifact). No lane config changes in this plan. Owner confirm-me
flags (§13) still open.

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
| E2 | Gemma worker lane `69084ed1` (2026-11-02): 677 “Wait, I'll check X / Safe.” cycle-lines = same 8 real handlers cycled ~85×. (677 = cycle-lines parsed out of the degenerate thinking block, which is ONE JSONL line — line-based greps under/over-count by construction; total “Wait, I” phrase occurrences in the file = 1,444, verified round 3; round-2 lane parsed 682 cycle units. Claim verified twice, attacked thrice — rounds 2/3/5.) Source has exactly 10 handlers/20 log lines, so a genuine sweep is 8–20 lines | session file + source grep (verified ×2) |
| E3 | K2 production loops: stuck-state thinking (~93–178k ctx across the three lanes: ~98k at stuck-gen start, 93–155k in the k2_loop captures, 178k action loop) + action loop (same grep ~935×, ws06) | tuning log entries 8–11 + session captures |
| E4 | detect.py (deterministic, no LLM) verdicts all of the above DEGENERATE and the 16h/240k clean lane `e8a0bdcc` CLEAN | `tools/k2-loop-test/detect.py` + runs |
| E5 | Thresholds calibrated: real loops 10–50× attractor repetition; legitimate hard-suite h3 deliberation peaked at 4× → R1 threshold 5 separates cleanly | detect.py docstring |
| E6 | pi extension API has everything needed: `turn_end` (event.message/toolResults/outcome), `message_start/update/end`, `tool_execution_end`, `agent_settled` (verified docs:336 — aborted runs go `agent_end` → `agent_settled`), `ctx.abort()`, `ctx.newSession()` (command-context only, E12), official `handoff.ts` example (fresh session + prompt construction — the `newSession` mechanics are borrowable, the LLM-generated prompt is not, D-d). Active install is pi **1.5.0** (verified `pi --version` 2026-11-03; v1 said 1.4.0 — the cited surface verified present in 1.5.0) | local `docs/extensions.md`, `examples/extensions/` |
| E7 | Upstream stance: content-filtering belongs in extensions (PR #10829 "demonstrate durable filtering of degenerate output"; no core hook added); upstream maintainers run such guards privately (issue #10017: "an extension guard that aborts a degenerate run mid-stream") | GitHub scan |
| E8 | Known API gap: `tool_call`/`tool_result` do NOT fire for truncation-failed calls → observe via `tool_execution_end` | issue #9561 |
| E9 | Residual class no in-process code can catch: wedged provider stream hangs the loop forever, Escape doesn't cancel (open upstream #8331) + dead processes → watchdog backstop | issue #8331 |
| E10 | Docs warning to honor: "an unconditional `continue: true` is evaluated again after the next response and can create an endless loop" | local `docs/extensions.md` |
| E11 | Lane spawn fact (orchestrator-verified 2026-11-03 in installed source + live config): subagent lanes launch with `--no-extensions` + an explicit `--extension` list only (`pi-interactive-subagents` `buildChildExtensionArgs`); the live `subagentExtensions` config lists ONLY the llama provider extension ⇒ a global auto-discovered extension is absent from every lane | supervisor source + `~/.pi/agent/extensions/pi-interactive-subagents/config.json` |
| E12 | Session-control call context (installed 1.5.0 docs, orchestrator-verified): “Command handlers receive `ExtensionCommandContext` … with session control methods. These are only available in commands because they can deadlock if called from event handlers.” `ctx.newSession()` is in that section; `ctx.abort()` is not | local `docs/extensions.md` (1.5.0) |
| E13 | Round-5 P3 (Gemma audit lane) degenerated 2/2 on 2026-11-04: thinking-burn attractor repeating the review-trailer text (`atus=clean count=0…`, `END-OF-REVIEW status=clean`) — a finalization-phase stuck state, the same phase as E1/E2. detect.py: attempt 1 `DEGENERATE` (R1 23×, R2 [155134], R4 [155134]); attempt 2 `DEGENERATE` (R1 20×, R2 [181213], R4 [181213]). Both burns cap-bounded at 49,152 output tokens (vs E1's 212,884) — the cap's cost-bounding claim observed live. Session files under `/home/sid/.local/share/agent-audit/pi/round-5/sessions/P3*/` | detect.py run 2026-11-04 |
| E14 | Round-6 P3 attempt 1 (Gemma audit lane) degenerated 2026-11-04 in the OTHER shape: an **R5 action loop** — 30× near-identical `grep -r "handleHandshakeOrCapacity" /home/sid/projects/pi` with identical results, the lane drifting into out-of-scope live-repo Go/WebSocket symbols (session tail hallucinates `internal/server/events.go`). detect.py: `DEGENERATE` (R5 run = 30). Runner's internal retry → `CLEAN`. Second P3-lane degeneration and the FIRST live action-loop in the audit fleet (E13 was the thinking-burn shape) — both degeneration classes the guard detects have now been observed live in-fleet | session under `/home/sid/.local/share/agent-audit/pi/round-6/sessions/P3/2026-11-04T10-54-52-761Z_*.jsonl` + detect.py run 2026-11-04 |

## 2. Goals / non-goals

**Goals**
1. Deterministic in-harness detection of the three verified degeneration
   shapes (R1 verbatim attractor, R2 thinking-stall, R5 action loop) plus R4
   thinking-burn, in every pi session (lanes + interactive), no LLM in the loop.
2. On strong signal: stop the run (`ctx.abort()`) and leave an unambiguous log
   + signal artifact for post-mortem.
3. Optional (owner-gated) automatic recovery: fresh session + handoff prompt
   (fixed template + evidence + anti-loop directive — our standing rule,
   mechanized; D-d, no free generation).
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

### 3.1 Placement and load (E11: two load paths)

- `~/.pi/agent/extensions/loop-guard/index.ts` — global extension: loads in
  the interactive parent session and in headless runs (`pi --print` without
  `--no-extensions`; e.g. eval runners and audit lanes).
- **Subagent lanes do NOT auto-discover global extensions** (E11): the lane
  spawner launches each child with `--no-extensions` + explicit
  `--extension` paths. Lane load = one line added to
  `~/.pi/agent/extensions/pi-interactive-subagents/config.json`
  `subagentExtensions` — the same in-band mechanism by which the llama
  provider extension reaches lanes today.
- One extension instance per pi process ⇒ per-lane in-memory state, no shared
  mutable state, no IPC (the post-mortem state file, §3.4, is append-only and
  never consulted for decisions). (Parent/headless: matches how `guard`/
  `memory`/`monitor` are loaded.)
- Project-side tooling under `~/projects/pi/tools/loop-guard/` (fixtures,
  diff-test, probe, runbook README). Plan doc is the only cross-tree artifact.

### 3.2 Detection (behavior-identical port of detect.py)

| rule | shape | threshold (calibrated, E5) | action class |
|---|---|---|---|
| R1 | the most frequent NON-OVERLAPPING 30-char tile (tiled from offset 0) inside ONE thinking block (>300 chars) appears ≥ 5× — tiles need not be adjacent (detect.py: `units=[t[i:i+30] for i in range(0,len(t)-30,30)]`, `Counter(units).most_common(1)` — round 8 P1-F2) | ≥ 5× | **strong** |
| R2 | thinking > N chars, no tool call, visible text < 50 | N = 8000 | **strong** |
| R4 | stopReason=length, thinking > 4000 chars, text < 50 chars — both = the per-message SUM of all blocks of that type (detect.py `tlen`/`text`; the same sums R2 uses for its 8000/50; banked burn = 7,962 chars — rounds 7 P1-F4, 8 P1-F3) | — | **strong** (burn = the kill moment) |
| R5 | a run of ≥ 5 items. **Item pairing (exact detect.py mechanics, line-verified round 9, P1-F1+P3):** every assistant message sets `pending` = its LAST toolCall's key (or None if it has no toolCall — which also clears any unconsumed pending); each toolResult message emits ONE item `(pending_key, concatenated text)` only if `pending ≠ None`, then sets `pending = None`. Hence: single-call turn → 1 item; multi-call turn → exactly 1 item (last call + first result); extra toolResult messages in the same turn are SKIPPED; a toolResult before any toolCall is ignored. Each item similar to its IMMEDIATE PREDECESSOR in the run (command-key ratio ≥ 0.85) with a byte-identical tool result to that predecessor — pairwise, not all-pairs (detect.py: `run += 1` if it matches prev, else `run = 1`) | run ≥ 5 | **strong** |
| R3 | aborted thinking-only turn | — | report-only |

`cmd_key`: bash → first pipeline segment [:120]; other tools →
name + ":" + json.dumps(args, sort_keys=True)[:120] (bash: "bash:" + first pipeline segment[:120] — the WHOLE first segment, e.g. `ls -la | grep foo` → `bash:ls -la`; detect.py: `cmd.split(" | ")[0].strip()[:120]` — rounds 6 P1-F2, 8 P1-F6) — the EXACT detect.py `cmd_key` expression.

Field mapping (pinned by WS0(b); expected shape): "thinking" = the
`type: "thinking"` blocks of `event.message.content[]`; "text" = the visible
`type: "text"` blocks; "stopReason" = `event.message.stopReason`. R5
similarity = `difflib.SequenceMatcher.ratio() >= 0.85` on cmd_key
(`detect.py:15,115`) — behavior-identical port, no algorithm choice.

Verdict: **DEGENERATE** = R1 ∨ R2 ∨ R4 ∨ R5-run≥5 (R4 promoted from
report-only vs detect.py: in the daemon plan it was already part of the kill
trigger; a pure R4 burn is exactly the 59-minute shape in E1).

### 3.3 Observation points

- **`turn_end`** (primary): full assistant message + toolResults + outcome are
  persisted; evaluate R1/R2/R4 on `event.message`, update R5 rolling deque of
  `(cmd_key, result_hash)` from `event.toolResults`.
  - `result_hash` = hash of the SAME full concatenated text detect.py compares —
    exact expression: iterate the toolResult message's `content[]`, keep dict
    items, `txt += x.get("text", "")` (every content item contributes only its
    `text` field; non-text items — images etc. — contribute "") — detect.py
    then compares `res == prev[1]` on that string (round 6 P1-F3). Never a
    prefix/truncated hash:
    two results that are prefix-identical but differ later must NOT count as
    “byte-identical” (a false-positive class invisible to the file-based diff
    test — round 5 P1-F3).
  - Multi-tool-call turns: detect.py keeps the LAST toolCall and pairs it with
    the following toolResult — the live deque mirrors that pairing exactly
    (behavior-identical; no new pairing rule).
  - `tool_execution_end`-only pairs (truncation-failed calls, E8): merged into
    the same deque with the same pairing; never double-counted.
  - Evaluation strategy: the pure detector is driven INCREMENTALLY on the
    rolling window (deque + current `event.message`), NOT by re-running
    `evaluate()` over an accumulating whole-session buffer every turn (O(n²)
    over a 16h/240k lane — collides with A1.2's zero-latency-perturbation
    acceptance). The TS port therefore exposes both: `evaluate(sessionLines)`
    (file/diff-test path) and an incremental entry point with the pinned
    signature (round 9 P1-F4): `update(state: DetState, msg: AssistantMsg,
    results: ToolResultMsg[]): DetState` — PURE (no mutation; returns the new
    state), where `DetState = { deque: [cmdKey, resultHash][], per-rule
    counters }`; the live extension holds one DetState per session (closure
    variable). A targeted unit test pins `fold(update, sessionLines) ===
    evaluate(sessionLines)` on every fixture (closes the live-vs-file parity
    gap).
- **`message_end`** (mid-turn early cut, v1.1 if Phase-0 probe shows deltas
  arrive): streaming thinking accumulator; R1 sliding 30-char-unit counter +
  length-burn watch. Goal: cut an E1-style burn at ~8k chars + active attractor
  instead of at stop=length (59 min → ~1–2 min). (~8k is the mid-stream cut
  TARGET of the streaming path; R4's >4000 chars is the stop=length detection
  THRESHOLD — if the streaming cut is live it fires first, R4 remains the
  fallback for any burn that reaches length; the two coexist.) **If
  `message_end`/`message_update` do not expose thinking deltas, v1 ships
  turn_end-only** —
  burns are then bounded by the 49,152-token **per-turn output cap**
  (`maxTokens: 49152`, Gemma entry in `~/.pi/agent/models.json`, applied
  2026-11-01 — AFTER E1, whose 212,884-token burn predates it; at E1's
  ~3,600 tok/min rate a capped burn is ~15 min, not minutes); no blocker.
- **`tool_execution_end`**: fallback/verification path for R5 pairs (E8:
  truncation-failed calls only appear here).

### 3.4 Action ladder (config `mode`, owner-gated promotions)

| mode | on strong signal |
|---|---|
| `shadow` (default at install) | log + signal file only. Never touches the run. |
| `abort` | + `ctx.abort()` if a run is active — mid-stream (the `message_end` path, only if WS0 proved deltas) stops the CURRENT turn; from `turn_end` it stops the NEXT turn from starting (the loop's actual time sink; WS0(c) pins the exact mechanism); log |
| `handoff` | **includes the `abort` row's behavior** (required: in an R5 action loop every turn ends with a tool call, so `agent_settled` — and hence the handoff command — never fires unless the loop is first aborted; round 5 P1-F1) + fresh session via a registered guard command (e.g. `/loop-guard-handoff`): the event path (`turn_end`) records the pending handoff (evidence + rule hits, state file) and, on `agent_settled`, queues the command via `pi.sendUserMessage("/loop-guard-handoff", { expandPromptTemplates: true })` (installed docs:1559/1563 - **without that option the text reaches the model as a plain user message and no command dispatches**); the **command handler** calls `ctx.newSession()` (E12: session-control methods are command-context-only - calling `ctx.newSession()` from an event handler can deadlock). Handoff prompt = fixed template + deterministic excerpt of the last clean message (the last assistant message with visible text before the degenerate turn — excerpt source = the concatenation of its `type: "text"` blocks only (thinking blocks EXCLUDED — round 6 P1-F4), then **its last 2000 chars** (tail, not head — the wrap-up content; round 5 P1-F4); if none, the last user message - no model call, D-d) + rule-hit evidence + anti-loop directive ("stop re-verifying already-verified items; ship the report with the evidence you have - the AGENTS.md standing rule in the lane cwd"). **No model call in prompt construction** (D-d); from official `handoff.ts` only the `newSession` mechanics are borrowed - not its LLM-generated summary (which also requires an interactive TUI) |

Action ladder invariants (process standards 04/11):
- **fail-open**: every handler body in try/catch; on internal error → log +
  pass through. A guard must never crash or slow a healthy lane.
- **anti-flap**: ≤ 1 action per session per 600 s. The flap decision is
  **per-process in-memory only**; `loop-guard-state.json` (extension dir) is
  an append-only post-mortem record of actions (`{ts, mode, rules, reason}`)
  and is NEVER consulted for flap decisions — cross-lane coupling is
  deliberately out (a genuine second degeneration 60 s after the first must
  still be cut).
- **lineage**: the guard only acts on the session it is loaded in (no process
  discovery, no external kills — structurally satisfies "kill by recorded PID
  only").
- **no self-amplification**: guard never queues a follow-up that could itself
  degenerate; handoff prompt is fixed template + evidence, no free generation
  of instructions (E10 lesson).
- **mode-change applicability** (round-1 finding D-g; restated v1.2, D-l):
  config schema (pinned round 8 P1-F1) = exactly `{ enabled: boolean, mode:
  "shadow" | "abort" | "handoff" }` — no other keys; rule constants are
  detect.py's, not configurable (threshold review goes via WS5 metrics, not
  config). The guard re-reads `config.json` on every `turn_end` evaluation (pinned in
  WS2 — no cached mode), so a `mode` edit applies from the lane's NEXT turn
  with no reload. Extension *code* changes still load at session start or via
  `/reload` (hot-reload of auto-discovered extensions, installed docs line 9;
  `ctx.reload()` runs the same flow) — `/reload` needs the session idle, so it
  cannot cut an in-flight generation either. Operator expectation trap
  (unchanged): flipping shadow→abort does nothing to a generation that is
  currently in flight. Immediate intervention on a running lane = manual
  interrupt (`subagent_interrupt` / the watchdog), independent of mode.

### 3.5 Logging and artifacts

- `~/.pi/agent/extensions/loop-guard/loop-guard.log` — append-only JSONL:
  `{ts, pi_version, mode, session, event, verdict, rules:{R1..}, stats, action, detail}` — `event` = the lifecycle event name as a string (e.g. `turn_end`); `rules` = object mapping each FIRED rule id → its trigger detail string (e.g. `{"R1": "×29 'atus=clean…'", "R4": "burn 7962 chars"}`; unfired rules omitted — round 9 P1-F3); `stats` = the numbers (e.g. `{"r1_max": 29, "r4_chars": 7962, "r5_run": 30}` — disjoint from `rules`: rules = trigger strings, stats = numbers); `detail` = one human-readable line naming what fired (e.g. `R1 attractor ×29 'atus=clean…'`), empty string when verdict=CLEAN (round 9 P1-F2).
- `~/projects/pi/tools/k2-loop-test/loop-guard-signal.txt` — last-action
  block (plain text, ≤ 8 lines: timestamp; lane/session id; fired rule +
  trigger (e.g. `R1 attractor ×29`); verdict; mode; action taken (log /
  abort / handoff); pointer to the state-file line — format pinned round 7
  P1-F2; operator/orchestrator reads it after an incident — same convention
  as the existing `watch-gemma-signal.txt`).
- Detector is pure: `evaluate(sessionLines) → verdict` exported separately so
  the diff-test can drive it directly without a pi process.

## 4. Workstreams and waves

Waves open on the previous wave's banked outputs (02). Briefs: mandate / file
set / oracle per workstream.

**Wave 0 — probes (no production code)**
- WS0 `probe-events`: pin exact event shapes on the active pi install,
  1.5.0 (v1 said 1.4.0; the cited surface is present in both) (checklist: "a
  primitive's actual operation granularity was verified before the design
  relied on it").
  - Files: `tools/loop-guard/probe-events.ts` (tiny throwaway extension that
    logs raw `message_update`/`message_end`/`turn_end`/`tool_execution_end`
    payloads to a file; it also registers a `/probe-handoff` command
    **whose handler calls `ctx.newSession({ setup, withSession })` and records
    the result shape, cwd, and the new session file path** (round 5 P1-F2:
    without that, probe item (d) is unobservable), sends
    `pi.sendUserMessage("/probe-handoff", { expandPromptTemplates: true })`
    from `agent_settled`, and calls `ctx.abort()` from a `turn_end` handler —
    **so every item below is OBSERVABLE in one headless run**. The mid-stream
    abort point for item (c) is the `message_end` path — exercised only if
    WS0(b) proved deltas arrive; otherwise (c) records the `turn_end`-only
    mechanism, which is what v1 ships), one short host-side pi session to run
    it.
  - Oracle: written `PROBE-RESULTS.md` stating (a) does streaming expose
    thinking deltas + when, (b) exact `turn_end` field names, (c) `ctx.abort()`
    behavior at BOTH lifecycle points — mid-stream AND from a `turn_end`
    boundary handler on a turn that ended with tool calls (the installed
    agent loop computes its continuation flag before the finish-turn hooks,
    so a turn_end abort is expected to surface as the next provider request
    failing on the aborted signal with an extra `stopReason: "aborted"/
    "error"` turn — verify, do not assume; record how many extra
    `turn_end` events fire and with what `outcome`), (d) `ctx.newSession(
    options?)` shape/cwd semantics **from a command handler** (E12
    call-context), (e) the command-queue pattern — event path records,
    `agent_settled` → `pi.sendUserMessage("/loop-guard-handoff", {
    expandPromptTemplates: true })` → command handler — observed in a real
    headless session. D-a closes on this evidence; **D-b remains owner-gated
    (§13)** — WS1's fixture and oracle pre-bake the recommended yes.
- WS1 `port-detector`: TS port of detect.py (pure module, no pi imports).
  - Files: `~/.pi/agent/extensions/loop-guard/detector.ts`,
    `tools/loop-guard/diff-test.sh`, `tools/loop-guard/fixtures/` (6 files:
    `c8194a23` degenerate turns, `69084ed1` sweep turn, ws06 action-loop
    excerpt, `e8a0bdcc` clean excerpt, hard-suite h3 deliberation borderline,
    `r4-only-b2696637` — pure-R4 turn, banked at v1.1: real Gemma turn from
    lane b2696637 (2026-10-30, pool-coordinator project) with thinking
    truncated to 7,962 chars so R4 is the ONLY strong rule (R1 max repeat 3 <
    5; R2 needs > 8000 chars and the fixture's only other assistant turn
    carries a tool call; text = 0; stopReason = length). detect.py on it:
    VERDICT CLEAN, R4 burn reported (R4 is report-only in detect.py) — this is
    the expected-DEGENERATE case below. Secret-scanned: 0 hits.
  - Per-fixture expected rule hits (pinned by round 5 P4 — A1.1 must exercise
    every rule and its coverage must be falsifiable): `c8194a23` excerpt =
    DEGENERATE, fires R1 (and R2 if the degenerate turn is tool-call-free with
    > 8k thinking — verify at excerpt time, record actuals); `69084ed1`
    excerpt = DEGENERATE, fires R1; ws06 excerpt = DEGENERATE, fires R5 (run
    ≥ 5); `e8a0bdcc` excerpt = CLEAN; `h3` excerpt = CLEAN (borderline, no
    false positive); `r4-only-b2696637` = CLEAN in detect.py /
    **DEGENERATE in the guard** (R4 promotion, D-b). If an excerpt at WS1 time
    fails to fire a pinned rule (excerpting dropped the triggering content),
    RE-EXCERPT before claiming A1.1 coverage — do not silently accept a
    fixture that exercises fewer rules than pinned.
  - Oracle: **differential test** - for every fixture, TS detector verdict ==
    expected verdict, where expected = detect.py's verdict **with the
    documented R4 promotion applied** (upgrades to DEGENERATE iff R4 fired and
    detect.py's R1∨R2∨R5 set did not already make it DEGENERATE); AND the
    per-rule **fired** set (R1/R2/R4/R5) matches between detect.py and the
    TS port; "counted toward the verdict" is defined per implementation
    (detect.py: R1∨R2∨R5; port: R1∨R2∨R4∨R5) and is asserted through the
    promotion-applied verdict, not compared cross-implementation. The r4-only fixture is
    the pin: it catches a port that detects R4 but drops it from the verdict
    OR — invisible on any R1-bearing fixture. (A clean result from an
    unverified detector is evidence of nothing — 10.)

**Wave 1 — shadow extension (banked = acceptance A1)**
- WS2 `shadow`: extension wiring (config, logging, state, `turn_end` handler
  calling the pure detector), mode=shadow, fail-open guards. Config is
  re-read on every `turn_end` evaluation (D-l pin; no cached mode).
  - Files: `~/.pi/agent/extensions/loop-guard/index.ts`, `config.json`,
    `~/projects/pi/tools/loop-guard/README.md` (runbook), and the E11 lane-
    load registration line in
    `~/.pi/agent/extensions/pi-interactive-subagents/config.json`
    (`subagentExtensions` += loop-guard path) — a WS2 step, not an A1.2
    discovery.
  - Oracle: A1 below.

**Wave 2 — acting (owner gates each promotion)**
- WS3 `abort`: mode=abort behind config; mid-stream cut only if WS0 proved
  deltas (else turn_end abort — still stops the *next* turn).
  - Oracle: A2 (live bait + live clean, owner-run lane).
- WS4 `handoff`: mode=handoff with fixed-template handoff prompt. The
  loop-guard extension **registers the `/loop-guard-handoff` command**
  (command registration is part of WS4 — it is what makes the name available
  for `sendUserMessage` dispatch; §3.4 names it, WS4 builds it — round 6
  P1-F1). The template's surrounding text (greeting/framing around excerpt +
  evidence + directive) is a WS4 deliverable (fixed, deterministic, no model
  call) under two constraints (round 7 P1-F1): it must NOT direct the fresh
  lane to continue the degenerate work (that would re-trigger the loop) and
  it must identify the incident (lane/session id, rules fired, time). The
  rule-hit evidence block = one line per fired rule: rule id + trigger (e.g.
  `R1 attractor ×29`, `R5 run=30 cmd=bash:grep …`). A3's behavior oracle is
  the check.
  - Oracle: A3 (degenerate lane recovers into a fresh session that ships a
    coherent wrap-up; fresh session id ≠ degenerate id — the standing rule,
    mechanized).

**Wave 3 — hardening (optional, if traffic warrants)**
- WS5 `metrics`: weekly summary script over the log (hits by rule, FP
  incidents, mean time-to-cut) → informs threshold review. No code in lanes.

## 5. Acceptance tests (falsifiable)

- **A1 shadow correctness** (Wave 1 bank):
  1. Differential test green on all 6 fixtures (incl. borderline h3 = CLEAN,
     and r4-only = DEGENERATE-by-promotion where detect.py itself says CLEAN).
  2. ≥ 3 real lanes run under shadow (mix of worker/review); log shows correct
     verdicts per lane (CLEAN lanes CLEAN; any degenerate lane flagged with the
     right rule); **zero actions, zero latency perturbation observable**
     (lane wall times normal); **the guard provably loaded in each lane**
     (E11: a `loop-guard` load/log line present in each lane session — if the
     log contains zero lane entries, the `subagentExtensions` enumeration is
     missing; that is an A1 failure, not a pass on silence).
  3. **Shadow-mode bait** (self-contained; no reliance on natural degeneration):
     a 4th lane run with the finalization-shape bait (finalization = the
     lane's report/wrap-up phase — the phase in which E1 and E2 degenerated;
     E1/E2 shape, owner-run)
     in mode=shadow — the log MUST show a DEGENERATE verdict with the right
     rule(s) and zero actions (shadow never acts).
  4. Kill-test of fail-open: a deliberately broken detector build
     (`LOOP_GUARD_SELF_BREAK=1`, the named env flag both the test harness and
     the extension read) logs the error, lane completes normally.
- **A2 abort** (Wave 2 bank, owner-gated):
  1. Bait lane (prompt reproducing finalization, host-run): guard fires, run
     stopped, signal file written; **the abort mechanism verified per WS0(c)**
     (round 8 P4-1): record the cut turn's `stopReason` (`aborted` vs
     `length`) and the number of extra `turn_end` events after the cut — the
     HOW of the abort, not just the fact. (Mechanism, pinned round 9 P1-F5: a
     `ctx.abort()` CALL from the handler — the documented API, not a thrown
     error; the mid-stream invocation exists only if WS0(b) proved deltas,
     otherwise the `turn_end` handler makes the same call.) Burn SLA conditional on the WS0 outcome:
     if the mid-stream cut is live (deltas proven), total burn ≤ 2 min (vs
     59 min, E1); under turn_end-only v1 the gate criterion is instead — burn
     turn completes under the 49,152 cap (post-E1 config), next turn cut,
     signal written, actual burn wall recorded (expected ~15 min at E1's
     ~3,600 tok/min rate) — the 2-min figure does not apply.
  2. Clean control lane (a normal small task): completes, **no** guard
     action in log (false positive = wave failure, not a note).
- **A3 handoff** (Wave 2 bank, owner-gated — WS4 sits in Wave 2):
  1. Bait lane: fresh session spawned, handoff prompt contains evidence +
     anti-loop line — **evidence block format checked against §3.4** (round 8
     P4-2: one line per fired rule: rule id + trigger) — fresh lane ships a
     coherent report; no re-degeneration on the handoff (if it degenerates
     again, that is a model fact to record, not a guard bug — the guard must
     still cut it).

## 6. Test strategy notes

- Fixtures are **excerpted** (first degenerate turn + 2 surrounding), stored
  under `tools/loop-guard/fixtures/` — no credential material; session files
  contain no secrets (local-model sessions), verified by `secret-scan.sh`
  before commit to the fixtures dir.
- Re-verify (10): after any pi version bump, re-run the differential test +
  one shadow lane before trusting.
- The guard's own log lines are greppable by the existing watchdog script if
  ever wanted for correlation (no dependency either way).
- **Verdict precedence during a live incident (union rule):** either the
  loop-guard log or the watchdog signal reporting DEGENERATE ⇒ the lane is
  treated as degenerate. The guard log carries rule-level detail; the
  watchdog's file-based verdict is the backstop view. The expected asymmetry
  guard=DEGENERATE / watchdog=CLEAN is the R4 promotion (D-f) — detect.py is
  report-only on R4, the guard counts it — and is not a fault.

## 7. Rollout sequence

1. Owner approves plan (confirm-me §13).
2. Wave 0 + Wave 1 built by me; A1 run; report with evidence.
3. **Owner gate 1**: promote to `abort` (config edit, one line). A2 run.
4. **Owner gate 2**: promote to `handoff`. A3 run.
5. Watchdog remains enabled as backstop (E9). Daemon kill plan remains filed,
   demoted to "backstop-of-the-backstop".
6. **Failure tree** (round-1 finding, applied v1.1): any A-test failure STOPS
   the rollout — no promotion past a failed gate; root-cause written up before
   any retry.
   - A1.1 red on a rule the port claims to share with detect.py → port bug;
     fix `detector.ts`, re-run A1.1 from scratch.
   - A1.1 red on r4-only (verdict stays CLEAN) → the promotion is missing from
     the verdict OR: D-f regression, wave failure until fixed.
   - A1.2 false positive on a CLEAN lane → wave failure: roll back to shadow
     (or disable), threshold review against E5, no promotion.
   - A1.2.3 bait lane NOT flagged in shadow (log shows no DEGENERATE) →
     detector-wiring / event-shape bug (A1.1 green means the detector itself
     works standalone): check the `turn_end` handler wiring and field mapping
     (WS0(b)); fix and re-run from scratch. If the bait did not degenerate at
     all → inconclusive (not a pass); re-bait once (as A2).
   - A1.4 kill-test failure (broken detector crashes/slowes the lane) → wave
     failure: fail-open wiring is the guard's core contract.
   - A2 bait does not reproduce → A2 is **inconclusive** (not a pass, per §9);
     re-bait once with a different prompt shape; if still no reproduction,
     report honestly (14) and hold the abort gate.
   - A2 clean-control false positive → wave failure (as A1.2).
   - A1.2 zero lane verdicts → the guard was never loaded in lanes (E11):
     add the `subagentExtensions` enumeration, re-run A1.2 from scratch.
   - A1.1 red on r4-only with a CORRECT verdict → the assertion was written
     over the counted-set instead of the fired-set (D-m wording); fix
     `diff-test.sh`, not the port.
   - A3 lane hangs with no fresh session and no signal → `ctx.newSession()`
     called from the wrong context (E12), a wedged stream (E9), or the
     command never dispatched (missing `expandPromptTemplates: true` — the
     text landed as a plain user message): check dispatch wiring and call
     context first; if the stream is wedged, the watchdog backstop owns the
     kill — record which.
   - A3 fresh lane re-degenerates on the handoff → model fact, recorded; the
     guard must still cut it (§5 A3.1) — if it doesn't, that IS the bug.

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
| `message_update` lacks thinking deltas | v1 = turn_end-only (burns bounded to ~15 min worst case by the 49,152 per-turn `maxTokens` cap, post-E1 config; E1's 59 min predates the cap); mid-stream cut deferred to WS3 if probe proves it |
| `ctx.abort()` mid-stream no-op | probe WS0 pins behavior; fallback = turn_end abort (cuts the *next* turn — the loop's actual time sink) |
| Extension bug destabilizes lanes | fail-open try/catch; A1.4 kill-test; extension is additive (no tool/prompt changes) |
| pi upgrade changes event API | differential test re-run on bump; extension logs pi version in each log line |
| Guard interacts with pi's own compaction of degenerate turns | independent, both logged; compaction operates on the session file, guard on the live loop — no shared state |
| Handoff prompt itself misleads the fresh lane | fixed template + evidence only (no free-form generation); anti-loop line is the fixed directive carrying the proven AGENTS.md rule (text pinned in §3.4 — round 5 P3) |
| Bait test doesn't reproduce | bait already proven twice (E1/E2 shapes); if it fails to trigger, A2 is inconclusive (not a pass) — report honestly (14) |

## 10. Relationship to existing controls

| control | role after this project |
|---|---|
| `watch-gemma-lane.service` (systemd, all-lane) | **backstop**: process-level wedges (E9), dead lanes, NO-PROGRESS across all models — the only thing that can kill the *process* |
| `plans/WATCHDOG-AUTO-KILL-PLAN.md` | demoted: daemon kill only if the in-harness guard proves unable (A1/A2 failure) |
| `~/projects/llama-pool/AGENTS.md` anti-loop rule | unchanged; carried into the handoff prompt as the fixed directive (text pinned in §3.4 — round 5 P3); the lane reads the rule itself in the lane cwd's AGENTS.md |
| Gemma card-sampling + 49,152 per-turn `maxTokens` cap (`~/.pi/agent/models.json`, applied 2026-11-01, post-E1) + thinking control | unchanged; orthogonal (cost-bounding + off-switch) |

## 11. File manifest (scope)

In scope:
- `~/.pi/agent/extensions/loop-guard/index.ts`
- `~/.pi/agent/extensions/loop-guard/detector.ts`
- `~/.pi/agent/extensions/loop-guard/config.json`
- `~/projects/pi/tools/loop-guard/{probe-events.ts, diff-test.sh, fixtures/*, PROBE-RESULTS.md, README.md}`
- ONE LINE in `~/.pi/agent/extensions/pi-interactive-subagents/config.json`
  (`subagentExtensions` += loop-guard path) — the E11 lane-load registration.
  Treated as in-scope despite living under another extension's dir: it is a
  config line, reversible by deleting it.

Explicitly out of scope: anything under `llama.cpp`, router/planner files,
`models.json`, the watchdog script (read-only correlation at most), other
extensions' CODE (the `subagentExtensions` registration line above is config,
in scope).

## 12. Decision register (decisions made on owner's behalf)

| decision | rationale | confirm-me? |
|---|---|---|
| D-a: turn_end-only in v1 (mid-stream cut deferred pending WS0 probe) | proven-before-trusted; the post-E1 per-turn cap bounds burns (~15 min worst case, D-p) | no |
| D-b: R4 promoted to strong (was report-only in detect.py) | E1 burn IS the 59-min cost; daemon plan already treated it as kill trigger | **yes — confirm** |
| D-c: guard applies to the interactive parent session too (not just lanes) | consistency; a degenerate parent is the worst case to be unguarded | **yes — confirm** |
| D-d: handoff prompt = fixed template + evidence, no free generation | E10 (self-amplification) | no |
| D-e: watchdog stays enabled throughout | E9 residual class | no (owner already ruled) |
| D-f: r4-only 6th fixture + promotion-aware diff oracle (round-1 P4 finding) | a port that detects R4 but drops it from the verdict OR is invisible to a plain verdict-match on R1-bearing fixtures; no real pure-R4 turn existed in the corpus (scanned all sessions), so the fixture is a real Gemma turn truncated below R2's 8000 threshold | no (process-side; visible in §5) |
| D-g: mode-change applicability note (§3.4) | operator flips mode expecting a live cut; pi extensions load at session start; real live intervention = manual interrupt | no (documents harness fact + names the working path; restated v1.2 → D-l) |
| D-h: §7 failure tree | rollout had happy path only; an operator at a failed gate had no documented response | no |
| D-i: E6 version drift 1.4.0 → 1.5.0 | active install bumped; cited surface verified present in 1.5.0; re-verify on any future bump (§6) | no |
| D-j (v1.2): lane-load placement = global extension + `subagentExtensions` one-line registration (E11); A1.2 load check; §7 zero-lane-verdicts branch; §11 in-scope line | CRIT round-2 finding (P3-R2-1 / P1-F1; orchestrator-verified in installed source + live config): the guard as originally placed would be silently absent from every lane — the owner ruling's target population | no (mechanical placement fact; the owner's lane-protection intent is only satisfied by it) |
| D-k (v1.2): handoff = event path records + queues a registered command on `agent_settled`; the COMMAND handler calls `ctx.newSession` (E12); WS0 probe items (d)/(e); §7 hang branch | HIGH round-2 finding (P3-R2-2; orchestrator-verified in installed 1.5.0 docs) | no (API constraint) |
| D-l (v1.2): mode note restated; config re-read pinned per `turn_end` (WS2); `/reload` hot-reload fact recorded | MED round-2 finding (P1-F2; orchestrator-verified: docs line 9, `ctx.reload()`): the v1.1 "NEW sessions only" wording was overbroad | no |
| D-m (v1.2): oracle compares the per-rule FIRED set; "counted" asserted via the promotion-applied verdict | MED round-2 finding (P1-F3 + P3-R2-4, two lanes): the v1.1 clause was literally unsatisfiable on the r4-only pin | no (test wording) |
| D-n (v1.2): consistency batch — A3 = Wave 2 bank (P1-F4); WS0 no longer claims to close D-b (P1-F5); E3 ctx restated from verifiable anchors ~93–178k (P2-R2-1); `pi_version` in log schema (P1-L1); README owned by WS2 (P1-L2); `LOOP_GUARD_SELF_BREAK=1` named (P1-L3) | low/med consistency defects, all orchestrator-verified against plan text | no |
| D-o (v1.2): A1.2.3 shadow-mode bait lane (self-contained degenerate-turn requirement) + §6 union-rule verdict precedence | MED round-2 findings (P4-F1 / P4-F2): false-clean surface on A1.2; no documented precedence when guard and watchdog disagree | no |
| D-p (v1.3): round-3 rulings — `sendUserMessage` dispatch option (`expandPromptTemplates: true`) pinned in §3.4 + WS0(e) (P1-F1); A2.1 burn SLA conditional on the WS0 outcome + the 49,152 cap DEFINED (per-turn `maxTokens`, `~/.pi/agent/models.json`, applied post-E1) in §3.3/§9/§10 (P1-F2); `loop-guard-state.json` pinned: append-only post-mortem, flap decision per-process in-memory only, cross-lane coupling deliberately out (P1-F3); WS0 probe items (c)/(e) sharpened + turn_end-abort observation added + probe scoped to actually exercise abort/command/dispatch in one headless run (P1-F4); WS2 file set gains the E11 registration line; "finalization" defined; two edit artifacts fixed (goal-3 sentence, audit-trail parenthetical) | MED×4 + LOW×4 round-3 findings (P1). P2's two med data-claim findings REJECTED with evidence: E1's 212,884 = `usage.output` verbatim in the session file (735,498 chars / 212,884 = 3.45 chars/token, normal); the 677 figure is parsed cycle-lines (verified independently as 682 units in round 2) — P2's "73" was a line-grep over single-line JSONL | no |
| D-q (v1.4): round-4 rulings - handoff excerpt spec pinned (last assistant text msg, 2000 chars, else last user msg) (P1-F1, high→med: WS4 deliverable, not an unpinned fork); `abort` ladder row split mid-stream vs turn_end semantics (P3-R4); §7 gains the A1.2.3 bait-failure branch (P4-1); §3.2 gains field-mapping expectation + R5 = `difflib.SequenceMatcher.ratio() >= 0.85` cross-ref to detect.py (P1-F4/F5: the algorithm IS pinned by the behavior-identical-port reference); §3.3 clarifies ~8k (mid-stream target) vs R4 >4000 (stop=length threshold) (P1-F3); E6 gains `agent_settled` (P1-F6); signal-file convention spelled inline (P1-F2, high rejected as misattributed §3.5 line) | round-4 reported 2h/7m → post-adjudication 0h/6m/4l applied, 1m rejected (P4-2: its own example — guard=DEGENERATE/watchdog=CLEAN — is the documented R4-promotion case under the §6 union rule) | no |
| D-r (v1.5): round-5 rulings — handoff row explicitly includes the `abort` row's behavior with the tool-loop rationale (P1-F1); WS0 probe's `/probe-handoff` handler pinned to call `ctx.newSession()` and record result/cwd/new-session-file (P1-F2); §3.3 pins `result_hash` = hash of detect.py's exact compared string, multi-call pairing = detect.py's last-toolCall pairing, `tool_execution_end` merge, INCREMENTAL evaluation + replay-parity unit test (P1-F3); handoff excerpt = last 2000 chars, tail (P1-F4); status heading date fixed (P1-F5); E2 wording clarifies 677 = parsed cycle-lines out of one JSONL line + 1,444 total occurrences (P2-R5: third attack on the twice-verified claim — rejected as med, low wording applied to stop recurrence); WS1 gains per-fixture expected rule hits + re-excerpt-on-miss (P4-R5 re-scoped from “missing fixtures” to “unpinned coverage”); E13 added (round-5 P3 degeneration, cap-bounded — live proof of the burn class and the cap's cost-bound) | round-5 reported 0h/5m/2l → 0h/5m applied (one re-scoped), 2l + 1 low-wording applied, 1m rejected; +1 degeneration data point (E13) | no |
| D-s (v1.6): round-5 completion — P3 (Qwen re-run) med: §9/§10 said the handoff anti-loop line was “identical to” / “quoted verbatim” into the proven AGENTS.md rule, contradicting §3.4, which pins it as a distinct fixed directive TEXT that references the rule; §9/§10 softened to “fixed directive carrying the proven rule (text pinned in §3.4)” (P3-R5) | 1 med applied | no |
| D-t (v1.7): round-6 rulings — WS4 now states the loop-guard extension REGISTERS `/loop-guard-handoff` (registration = part of WS4) (P1-F1: high REJECTED — §3.4 already names a registered guard command with its handler; the low one-line fix applied); §3.2 cmd_key exact form pinned inline (`name + ":" + json.dumps(args, sort_keys=True)[:120]`; bash prefix) (P1-F2); §3.3 result_hash exact expression pinned (iterate `content[]`, `txt += x.get("text", "")` — non-text items contribute "") (P1-F3); handoff excerpt pinned to `type:"text"` blocks only (thinking excluded) before the tail-2000 (P1-F4); E14 added (round-6 P3 attempt 1 = R5 action loop 30× — second P3 degeneration, first live action-loop in the fleet); runner probe-confirmation bug fixed in the round-7 runner (old logic: probe #1 success → single-shot confirmation probe #2 → transient failure → SKIP with no retry) | round-6 reported 1h/3m → 0h post-adjudication (1 rejected + low fix, 3 clarifications); +1 degeneration data point (E14); +1 runner bug fix | no |
| D-u (v1.8): round-7 rulings — handoff template constraints pinned (framing must NOT direct continuation of the degenerate work; must identify the incident; rule-hit evidence = one line per rule: id + trigger) (P1-F1: high → MED per the round-4 precedent on the same finding class — the template is an owned WS4 deliverable with pinned properties, not an unforked blank; the two constraints close the one real hazard, continuation-inducing framing); signal-file last-action block format pinned (≤ 8 lines, field list) (P1-F2); R5 “consecutive” pinned as pairwise-vs-predecessor (detect.py's run counter), not all-pairs (P1-F3); R4 “4000” units pinned as chars (P1-F4); **infra**: Qwen lane OOM root-caused — 3090Ti 96% full (Q4 21.5GB + Gemma 7MB), ~1GB headroom, decode OOMs on long/heavy requests (round-7 P2: 3×, all after ~59 min of CLEAN work); audit pi-cfg now caps Qwen contextWindow 131072 / maxTokens 49152 (was uncapped 216320); owner-side definitive fix = shrink Q4's `--ctx-size` (e.g. 216320 → 131072) via `llama.sh` | round-7 reported 1h/2m/1l → 0h post-adjudication (1 high → med + constraint pinning, 2 med + 1 low applied); +1 infra root cause + config mitigation | no |
| D-v (v1.9): round-8 rulings — A2.1 gains the WS0(c) mechanism verification (record the cut turn's `stopReason` + extra `turn_end` count — the HOW of the abort) (P4-1); A3.1 gains the evidence-block format check against §3.4 (one line per rule: id + trigger) (P4-2); R1 tile semantics pinned (non-overlapping 30-char tiles from offset 0, most-common ≥ 5, tiles need not be adjacent — detect.py's exact expression) (P1-F2); R4/R2 sums pinned (per-message SUM of thinking blocks / text blocks) (P1-F3); R5 item definition pinned (one item per toolResult message, key = last preceding toolCall) (P1-F4); config schema pinned exactly `{ enabled, mode }` — no other keys, rule constants not configurable (P1-F1); log `event`/`stats` field meanings pinned (P1-F5); bash cmd_key example pinned (`ls -la | grep foo` → `bash:ls -la`) (P1-F6); **infra**: round-8 P2 = lane-timeout ×3 — the context cap WORKED (0 OOMs vs round 7's 3×); Qwen at ~60–130s/step cannot finish the E1–E14 scope in 3600s (attempt 2 ~80% through at 59 min; all attempts detect.py CLEAN) → round 9 runs P2 at lane-timeout 7200s | round-8 reported 0h/6m/2l → all applied (zero rejections — every finding was a genuine exact-form/verification gap) | no |
| D-w (v1.10, FINAL): round-9 rulings — R5 item pairing pinned to detect.py's EXACT mechanics (every assistant message sets `pending` = last toolCall key or None; each toolResult emits one item only if pending ≠ None, then clears it; extra results in a turn skipped — the “contradiction” two lenses independently found was the missing None-clearing/skip rule) (P1-F1+P3); log `rules` field shape pinned (fired-id → trigger string map, unfired omitted) + `stats` (numbers, disjoint) + `detail` (one human line, empty when CLEAN) (P1-F2/F3); incremental signature pinned `update(state, msg, results): DetState` — pure, DetState = deque + per-rule counters, fold-parity unit test (P1-F4); mid-stream abort mechanism pinned as a `ctx.abort()` call from the handler (documented API, not a thrown error) (P1-F5); **infra/termination**: round 9 = ALL 4 LANES ok, zero high, second-family gate SATISFIED — P2 (Qwen) completed in 32m17s single attempt (82 msgs/94 tools; the 7200s window unused; re-verified all 14 evidence claims E1–E14 independently and CLEAN); 3 Gemma attempt-1 degenerations (P4/P3/P1 thinking-burns) auto-retried to CLEAN finals — fourth round running this pattern, banked as threat-model data | round-9 reported 0h/6m/0l → all applied (wording/precision only — no mechanism, rule, or fork changes); **TERMINATION PAIR ESTABLISHED; PLAN AUDIT TERMINATED** | no |

## 13. confirm-me flags (owner)

1. **D-b**: R4 (stop=length thinking-burn) as a strong/acting rule — not just
   logged? (Recommended: yes.)
2. **D-c**: loop-guard loads in the interactive session (me) as well — a
   degenerate interactive session would be aborted by the guard too.
   (Recommended: yes.)
3. Gate order: shadow → abort → handoff, each an explicit owner action.
   (Recommended: yes; no auto-promotion.)
