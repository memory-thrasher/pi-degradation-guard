# Implementation Plan — loop-guard (in-harness degeneration guard)

v1.14.2 — 2026-12-04. Plan of record (authoritative copy: this file).
WS3 (nudge/abort action path) IMPLEMENTED; review round 2 (3 families, per
the expanded multi-family rule — owner direction 2026-12-02: DeepInfra as
subagent + `claude -p` binary from pi): R6 (Qwen, primary) 3 findings incl.
1 HIGH, R4 (DeepInfra draw) 1, R5 (Claude) 2 — the HIGH (scope gate bypass
on the midstream path) TRIPLE-CONVERGED, independently reproduced by all
three lanes AND by the orchestrator. ALL findings adjudicated, ALL applied
as D-at (0 rejected; A2 oracle now 17 lanes + 4 selftests + 11 fail-capability
mutations incl. 3 code-level). Round 3 (convergence pass over the fold) is
the gate to bank. Mechanics decisions folded as D-ar; review folds as D-as
(r1), D-at (r2) (see change history).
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

**PLAN AUDIT TERMINATED — v1.10 (final audit fold; termination pair: round 5 clean full round + round 9 clean rotated pass; P2/Qwen independently re-verified E1–E14; Oracle: `tools/loop-guard/audit/ORACLE.md`).**
**POST-AUDIT OWNER DIRECTION (2026-11-04, D-x/D-y)** reshapes the action layer:
product config = EXACTLY 3 keys (`degradation_watch` / `degradation_nudge_recurrence` /
`degradation_nudge_prompt`); action ladder = **nudge → abort** with DERIVED state (scan
history for the nudge prose — the session is its own state, no stored budget); the
owner's proven manual recovery prompt is the default nudge; **handoff deferred**; shadow
demoted from product mode to build-stage verification. Configuration is user preference,
not a product decision (owner's words) — file + env (CLI-level) + in-session wiring for all three.
**v1.11 = current plan of record.** Next: Wave 0 build (WS0 probes → WS1 port +
diff-test → WS2 report-only A1 → WS3 nudge/abort A2 → owner flips `degradation_watch: on`).
No code exists yet (banked fixture `tools/loop-guard/fixtures/r4-only-b2696637.jsonl`
is the only artifact). No lane config changes in this plan. No open confirm-mes (§13
resolved by the owner direction).
**OWNER SECOND DIRECTION (2026-11-05, D-z)**: the nudge must CUT the in-flight
turn at detection — "the presence of the past loop in the conversation history is
a strong trigger for further degradation" (owner). The cut point is the recovery
surface; the nudge lands first in the truncated context. This is the owner's actual
manual flow (interrupt → prompt), which my v1.11 pin misread as wait-for-completion.
**NUDGE = CUT + PROSE.** Mid-stream detection promoted from v1.1-optional to CORE
(gating on WS0(a) deltas). New verified data point **E15**: clean lane e8a0bdcc
(136 turns, 16h/240k) max thinking = 3,265 chars — 0 turns > 4000 ⇒ the mid-stream
cut thresholds are empirically safe.
**OWNER CORRECTION (2026-11-05, D-aa)**: the recovery hinge is NOT a
risk-with-fallback — interrupt-then-prompt is first-class in the product (owner's
UI flow: Escape → new prompt; parent turn interrupting a subagent then following
up), and the installed 1.5.0 source CONFIRMS the extension can express it (**E16**):
`ctx.abort()` IS the session's own `abort()` (the TUI Escape's chokepoint);
`sendUserMessage` → `prompt()` → fresh turn when idle (steer/followUp queues while
streaming). WS0(c2) re-characterized: live confirmation + mechanics pinning,
prior = "it works".

---

## 1. Mandate and evidence

Owner ruling (2026-11-02): auto-termination of degenerate lanes "belongs in the
pi harness itself"; external-daemon kill is "messy". Approved direction:
in-harness `loop-guard` extension (deterministic detection → nudge → abort;
fresh-session handoff deferred, D-y), watchdog retained as backstop. Owner
direction 2026-11-04 (D-x): the action layer is re-shaped around the owner's own
proven manual recovery prompt — "You seem to be stuck in a loop. Knock it off." (E2
recovered after a variant) — as a generic, user-configurable nudge with a
token-window recurrence rule (re-nudge after N clean tokens; abort + loud inside
the window), and "fail open and loudly" on recurrence.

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
| E15 | **Mid-stream cut safety datum** (verified 2026-11-05): clean lane `e8a0bdcc` (16h/240k, the no-false-positive corpus) — 136 assistant turns, **max thinking = 3,265 chars** (on a toolUse turn); **0 turns > 4000 chars, 0 > 8000**. Hence the mid-stream cut surfaces are empirically safe: R1 tile counter (E5: legit peaked at 4× vs threshold 5; monotonic within a block ⇒ any mid-stream fire implies a post-hoc fire) and the burn watcher at R4's 4000-char threshold (legit peak 27% below) | measured from the session file, 2026-11-05 |
| E16 | **Recovery-hinge mechanics, source-verified** (2026-11-05, installed pi 1.5.0 dist): the extension's `ctx.abort()` → `runner.abortFn` → the session's OWN `abort()` (agent-session.js:2837 `abort: () => { … void this.abort(); }` → :1989 `_agentRunAbortRequested = true; agent.abort(); await waitForIdle()`) — the same session-level chokepoint the TUI's Escape path uses; `pi.sendUserMessage(text, opts)` → `prompt(text, { streamingBehavior: opts.deliverAs, source: "extension" })` (agent-session.js:1928→1649) → when IDLE: `_startRun` (a fresh turn); when streaming: `deliverAs: "followUp"` queues delivery after the run, `"steer"` queues mid-run delivery. Hence the guard's sequence `ctx.abort(); pi.sendUserMessage(prose)` = the owner's UI flow (interrupt → new prompt) expressed from code; the owner's live observations (UI interrupt + prompt; parent turn interrupting a subagent then following up) are the behavioral evidence | installed source + owner observation |
| E17 | **WS0 probe run — LIVE, 2026-11-05 (probe runs 2–4, Gemma, pi 1.5.0)**; oracle = `tools/loop-guard/PROBE-RESULTS.md`: **(1) recovery hinge WORKS** — mid-stream `ctx.abort()` (at thinkingChars 2504, call wall 1 ms) → run settles (`turn_end` outcome=`aborted`) → `pi.sendUserMessage(prose)` **FROM THE `agent_settled` HANDLER** (3 ms after abort begin) → fresh turn in the SAME session; first token **608 ms** after the send; the model complies (thinking + tool call per the prose); abort→first-token wall ≈ 610 ms. **(2) NEGATIVE CONTROL**: the same send from the `turn_end` boundary handler is SILENTLY DROPPED — no session line, no turn (run-2 idled 600 s to the watchdog): `turn_end` runs before the run settles, so the send queues onto the aborted run and dies with it. **(3) boundary abort on a tool-call turn**: `ctx.abort()` in `turn_end` → exactly ONE extra `turn_end` event, `outcome: "error"`, `stopReason: "error"`, EMPTY content, zeroed usage, then `agent_settled(aborted: true)` — the plan's prediction ("an extra `aborted`/`error` turn") confirmed with observed value `error`. **(4) aborted partial message** = assistant line with `stopReason: "aborted"`, `rawStopReason: null`, zeroed usage, thinking truncated at the cut (2,504–2,521 chars). **(5) deltas exist**: `thinking_start`/`thinking_delta` (+`text_delta`) with `delta` + growing `partial`; 619 `message_update` events before the cut. **(6) `turn_end` raw keys**: `[type, turnIndex, message, toolResults, messageEntryId, toolResultEntryIds, outcome, entries, continue, context]`; stopReason values seen: `stop`, `aborted`, `toolUse`, `error`. **(7) subagent env**: child lanes have `PI_SUBAGENT_NAME` (+`ID`/`SURFACE`/`SESSION`/`ACTIVITY_FILE`), main sessions do NOT → the `degradation_watch: "subagents"` predicate is `Boolean(process.env.PI_SUBAGENT_NAME)`. **(8) CLI**: unknown `--flags` are REJECTED (`Error: Unknown option: …`, exit 1) → the CLI-level override story is env vars + `/degradation`, never custom flags. Honest record: run-1 missed the cut (state-machine authoring defect, caught live, fixed); run-3's nudge was answered with text instead of a tool call (nudge text revised for run-4) | probe artifacts under `tools/loop-guard/probe/` (state.jsonl + raw.jsonl + session files) |

## 2. Goals / non-goals

**Goals**
1. Deterministic in-harness detection of the verified degeneration shapes (R1
   verbatim attractor, R2 thinking-stall, R5 action loop, R4 thinking-burn), in
   every pi session (lanes + interactive, per `degradation_watch`), no LLM in
   the loop.
2. On strong signal: **CUT + nudge once per window** — the owner's proven
   manual recovery (interrupt → prompt), mechanized: stop the in-flight
   generation at detection, then deliver the user-configurable prose as the
   model's first input in the truncated context (D-z); on recurrence inside
   the window: **cut + loud** (no second nudge); unambiguous log + signal
   artifact for post-mortem.
3. Configuration as user preference, not product decision (owner 2026-11-04):
   exactly 3 keys (`degradation_watch` / `degradation_nudge_recurrence` /
   `degradation_nudge_prompt`), each overridable at CLI level (env) and in-session
   (`/degradation` command); precedence in-session > env > file > default.
4. Proven-before-trusted as BUILD-STAGE verification, not a product mode:
   differential test + report-only lane runs (internal hook) before the first
   enabled deployment (D-x).

**Non-goals**
- No model-side fix (sampling/thinking config already applied separately).
- No crash/restart-loop limiting (that is pi-durable's `restartLimit`;
  different failure class — content-degenerate turns are "successful"
  generations).
- No changes to llama.cpp, router, planner.
- No killing of *processes* (the extension cannot and will not; backstop does).
- **No fresh-session handoff — for now** (D-y, owner 2026-11-04): instruction
  quality may degrade after a few firings and cross-session tracking is an
  annoyance; deferred as a future wave behind a new owner gate. The verified
  facts (E12 command-context-only `ctx.newSession()`, `expandPromptTemplates`
  dispatch, template constraints) remain in the record for revival.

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
- **`message_end`/`message_update` — MID-STREAM CUT PATH (CORE since D-z;
  gating on WS0(a) proving deltas arrive)**: streaming thinking accumulator
  with two live cut triggers, both safe by E15 (clean-lane max thinking
  3,265 chars; 0 turns > 4000):
  - **R1 attractor**: sliding 30-char-tile counter over the in-flight thinking
    block; cut when the most-common tile reaches ≥ 5 (monotonic within a
    block ⇒ any mid-stream fire implies the post-hoc fire; E5 calibration
    holds for the cut: legit peaked at 4×).
  - **burn watcher** (R4/R2 class): thinking > 4000 chars, no toolCall yet,
    no visible text yet → cut (legit peak 27% below the threshold, E15).
  Cut = `ctx.abort()` mid-generation (WS0(b) mechanics), leaving a BOUNDED
  degenerate residue in history (a few thousand chars at the detection point —
  not the 212,884-token E1 burn) — the point of D-z: history is the trigger,
  so the cut point is the recovery surface.
  **If WS0(a) shows no thinking deltas**: the mid-stream path is unavailable
  and the thinking class cuts at the TURN BOUNDARY instead — the burn then
  completes under the 49,152 per-turn `maxTokens` cap (post-E1 config;
  ~15 min worst case at E1's ~3,600 tok/min) before cut + nudge. The design
  degrades gracefully; the plan states both outcomes and A2.1 adapts to the
  probe result.
- **`tool_execution_end`**: fallback/verification path for R5 pairs (E8:
  truncation-failed calls only appear here).

### 3.4 Action ladder: nudge → abort (owner-directed 2026-11-04, D-x; handoff deferred, D-y)

**Product config: EXACTLY 3 keys** (`~/.pi/agent/extensions/loop-guard/config.json`).
Vocabulary = the failure case ("degradation") and its solutions ("nudge" /
"abort") — no per-rule identifiers in config (owner item 1; the old D-b
per-rule question is subsumed: every strong rule goes through the same ladder):

| key | type | default | meaning |
|---|---|---|---|
| `degradation_watch` | `"on" \| "subagents" \| "off"` | `"on"` (owner's D-c yes) | `on` = watch every session (main + subagents); `subagents` = subagent instances only — the main/interactive session runs with the guard off (owner: "when subagents, main sets to off when starting the subagent instance"); `off` = nowhere. **Per-instance self-detection** (WS0(d) pins the exact predicate): the spawner sets `PI_SUBAGENT_NAME=<name>` in each child's env (verified in installed source, `pi-interactive-subagents` line 1834; session dir `~/.pi/subagent-sessions/…` corroborates). **Path form of signal B (D-ag F-4): the resolved ABSOLUTE form** — the committed evidence `probe/e-lane/env-dump.txt` records `PI_SUBAGENT_SESSION=/home/sid/.pi/subagent-sessions/…`; a literal `~`-prefixed match against a real (absolute) session path would silently kill signal B and collapse the dual-signal predicate to the single signal D-ae/F5 existed to eliminate; WS3's predicate selftest (below) makes the collapse catchable ⇒ the extension enables itself iff `watch=on`, or `watch=subagents` AND it is a subagent instance. No launch-time write needed — the value describes the split, the instance detects its side. |
| `degradation_nudge_recurrence` | integer tokens | `20000` (owner-confirmed) | the re-nudge window, in tokens. `< 0` = **no nudge at all** — every degradation goes straight to abort (the old hard-abort behavior, now a config value). |
| `degradation_nudge_prompt` | prose | `You seem to be caught in a loop. Reassess your task and methodology to pursue it directly.` | exact text sent as a user message on nudge. Owner-composed 2026-11-04 — deliberately GENERIC (owner item 3: not every loop is a finalization/re-verify shape; no flow-specific framing) and generalizing the proven manual line "You seem to be stuck in a loop. Knock it off." (E2 recovered after a variant). User preference, not a product decision. |

**Wiring for all three** (owner: config file, CLI override, in-session):
- **File**: `config.json` as above; re-read on every `turn_end` evaluation (D-l pin — no cached config), so any edit applies from the session's NEXT turn with no reload.
- **CLI level** = env vars `DEGRADATION_WATCH`, `DEGRADATION_NUDGE_RECURRENCE`, `DEGRADATION_NUDGE_PROMPT` — the honest CLI override (pi parses arguments before extensions load, so an extension cannot register real CLI flags; WS0(e) records whether the CLI even tolerates unknown `--flags`, for the record).
- **In-session**: registered command `/degradation` — `status` / `watch on|subagents|off` / `nudge-recurrence N` / `nudge-prompt "…"` — runtime-scoped by default, `persist` flag writes `config.json`.
- **Precedence**: in-session (runtime) > env > config file > built-in default.
- Rule constants (thresholds, window units) remain detect.py's, not configurable — threshold review goes via WS5 metrics, not config (round-8 pin, retained).

**Design principle (owner, D-z)**: the degenerate content accumulated in the
session is a STRONG TRIGGER for further degeneration (E13's attractor was
repeating the session's own text; E2 cycled on its own prior output) —
therefore **detect → cut at detection (minimize degenerate residue) → nudge
at the reset point** (the prose is the first new thing the model reads after
the cut). This is the owner's manual flow — interrupt, then prompt —
mechanized. (My v1.11 pin "the nudge does not stop the in-flight turn" is
SUPERSEDED: it had misread the manual flow as wait-for-completion.)

**Decision rule — derived, NO stored state** (owner item 2: the conversation
history is the state; my earlier stored nudge-budget state machine is
superseded as unnecessary):

On a DEGENERATE verdict (R1 ∨ R2 ∨ R4 ∨ R5 — R3 stays report-only and NEVER action-triggers; in particular a turn the guard itself aborted can match R3, and the guard's own abort must not re-trigger it):
1. `degradation_nudge_recurrence < 0` → **CUT** + loud (no nudge).
2. else: scan the last `degradation_nudge_recurrence` tokens of session history (the guard's existing rolling window — no new state) for an **EXACT copy of the currently-configured nudge prose** (a guard nudge appears in history as a user message it sent):
   - **absent** → **CUT + NUDGE**: first `ctx.abort()` the in-flight generation (mid-stream, per the §3.3 cut triggers) — or, when detection is at a turn boundary (R5; or the no-delta fallback), prevent the NEXT turn from starting — THEN the nudge is sent **from the `agent_settled` handler of the aborted run** (LIVE-VERIFIED, E17): `pi.sendUserMessage(nudge_prompt)` — prose, NOT a command (no `expandPromptTemplates`). The model's next turn starts with the nudge as first new content, in a context truncated at the detection point. **Recovery hinge — source-verified (E16), LIVE-CONFIRMED (E17)**: the extension's `ctx.abort()` IS the session's own `abort()` (E16: agent-session.js:2837→1989) — the same chokepoint the TUI's Escape uses — and a send from the settled (idle) boundary starts a fresh turn in the same session; E17 measured abort→first-token ≈ 610 ms. **The send point is pinned by live evidence, not source reading**: from the `turn_end` boundary the same send is silently dropped (E17 negative control — the send queues onto the aborted run and is discarded with it); the docs' boundary for starting runs is `agent_settled` ("runs requested here start after all settled handlers finish"), and that is the point that works. This is the owner's UI flow — interrupt, then new prompt — expressed from code (owner: "in the UI I can interrupt a turn and then provide a new prompt, and I have observed the main turn interrupting an agent too" — confirmed in the installed source, then confirmed live).
   - **present** (a nudge is still inside its window) → **CUT + loud** (fail open, no second nudge).
**Cut mechanics by shape**: thinking class (R1 attractor, burn watcher) = mid-stream when WS0(a) proves deltas (E15-safe thresholds); **R5** = inherently cross-turn, so detection is at the turn boundary and the cut prevents the next iteration from starting (one fewer near-identical command+result pair added to history — the owner's principle applied to the action-loop shape). **Residue**: the aborted partial message (truncated thinking, `stopReason: aborted`) stays in history — bounded by the cut thresholds (thousands of chars, not E1's 212,884 tokens); the same residue the owner's manual flow leaves; expected and acceptable (WS0(a2) records its exact shape for the post-hoc detector, which must treat it as the aborted turn, R3-report-only).
**Structural rate limit**: nudges are ≥ `degradation_nudge_recurrence` tokens apart — derived from the scan, never stored. A degeneration > N tokens after the last nudge → **re-nudge** (owner item 4: an endless >N-token nudge cycle is a minimal risk unless N is misconfigured low — user error; the log records every nudge for visibility). A HUMAN nudge with the same prose counts as a nudge (recurrence inside the window then aborts — the desired property). Accepted false positive (owner's call): the exact prose materializing in legit work would be an astronomically remote scan hit; the prose being user-configurable is the escape hatch.

**ABORT** = a `ctx.abort()` CALL from the handler (WS0(b)/(c) pin the observables: cut turn's `stopReason` + extra `turn_end` count + `outcome`).

**Loud** (every abort; nudges logged for visibility): distinct log line + the `loop-guard-signal.txt` last-action block carrying `action`, fired rule + trigger, `nudge_distance_tokens` (tokens since the last nudge prose in history; `-1` if none), `reloop: true|false`. **"Fail open and loudly"** (owner): beyond the abort the guard takes NO further action on that session — no re-nudge inside the window, no handoff, no retry loop; the human decides the next step (the owner's proven flow: abort → human looks → human prompt). The old 600 s anti-flap rule is **subsumed and removed**: a nudge cannot fire more than once per window by construction, and an abort fires at most once per degeneration verdict (i.e. once per turn boundary). `loop-guard-state.json` (extension dir) remains an append-only post-mortem action record (`{ts, watch, rules, action, nudge_distance_tokens, reason}`) — never consulted for decisions (D-p pin retained).

**Action ladder invariants** (process standards 04/11, retained):
- **fail-open**: every handler body in try/catch; on internal error → log + pass through. A guard must never crash or slow a healthy lane.
- **lineage**: the guard only acts on the session it is loaded in (no process discovery, no external kills — structurally satisfies "kill by recorded PID only").
- **no self-amplification**: the nudge is a fixed, user-configurable prose string — no generation of instructions (E10 lesson). The generic wording is itself the false-positive safety: "reassess your task and methodology" is harmless to a healthy agent mid-legit-work (owner item 3's point, adopted).
- **config-change applicability** (D-g/D-l, restated): config + env re-read per `turn_end`; extension *code* changes load at session start or via `/reload` (idle-only — cannot cut an in-flight generation). Immediate intervention on a running lane = manual interrupt (`subagent_interrupt` / the watchdog), independent of config.

**Deferred — HANDOFF (D-y, owner "for now")**: fresh-session handoff (registered command + `ctx.newSession()` + fixed-template prompt) is REMOVED from scope: "it's more complex than it seems because we might degrade the instruction quality after it fires a few times, and tracking it across sessions would be an annoyance" (owner). Verified facts stay in the record for revival: `ctx.newSession()` command-context-only (E12); `sendUserMessage` command dispatch needs `expandPromptTemplates: true` (D-p); the template must not direct continuation of the degenerate work and must identify the incident (D-u). Revival = future wave, new owner gate.

### 3.5 Logging and artifacts

- `~/.pi/agent/extensions/loop-guard/loop-guard.log` — append-only JSONL:
  `{ts, pi_version, watch, session, event, verdict, rules:{R1..}, stats, action, nudge_distance_tokens, detail}` — `watch` = the effective `degradation_watch` value (D-x); `event` = the lifecycle event name as a string (e.g. `turn_end`); `rules` = object mapping each FIRED rule id → its trigger detail string (e.g. `{"R1": "×29 'atus=clean…'", "R4": "burn 7962 chars"}`; unfired rules omitted — round 9 P1-F3); `stats` = the numbers (e.g. `{"r1_max": 29, "r4_chars": 7962, "r5_run": 30}` — disjoint from `rules`: rules = trigger strings, stats = numbers); `detail` = one human-readable line naming what fired (e.g. `R1 attractor ×29 'atus=clean…'`), empty string when verdict=CLEAN (round 9 P1-F2); `action` ∈ {`none` (log only), `nudge`, `abort`}; `nudge_distance_tokens` = tokens since the last nudge prose in history (`-1` if none) — the derived-state readout (D-x).
- `~/projects/pi/tools/k2-loop-test/loop-guard-signal.txt` — last-action
  block (plain text, ≤ 8 lines: timestamp; lane/session id; fired rule +
  trigger (e.g. `R1 attractor ×29`); verdict; watch value; action taken (log /
  nudge / abort) + `nudge_distance_tokens` + `reloop: true|false`; pointer to
  the state-file line — format pinned round 7 P1-F2, extended D-x;
  operator/orchestrator reads it after an incident — same convention as the
  existing `watch-gemma-signal.txt`).
- Detector is pure: `evaluate(sessionLines) → verdict` exported separately so
  the diff-test can drive it directly without a pi process.

## 4. Workstreams and waves

Waves open on the previous wave's banked outputs (02). Briefs: mandate / file
set / oracle per workstream.

**Wave 0 — probes (no production code)**
- WS0 `probe-events`: pin exact event shapes on the active pi install,
  1.5.0 (v1 said 1.4.0; the cited surface is present in both) (checklist: "a
  primitive's actual operation granularity was verified before the design
  relied on it"). **STATUS: COMPLETE (2026-11-05) — oracle =
  `tools/loop-guard/PROBE-RESULTS.md`, evidence banked as E17.** All items
  (a)(a2)(b)(c)(c2)(d)(e)(f) answered live over four probe runs; the one
  design correction folded from the probe: the nudge send point is
  `agent_settled`, not `turn_end` (negative control banked); the boundary-
  abort extra turn observes `stopReason: "error"`; the subagent predicate is
  `PI_SUBAGENT_NAME`; unknown CLI flags are rejected (env-var override story
  confirmed).
  - Files: `tools/loop-guard/probe-events.ts` (tiny throwaway extension that
    logs raw `message_update`/`message_end`/`turn_end`/`tool_execution_end`
    payloads to a file; calls `ctx.abort()` from a `turn_end` handler AND,
    if deltas arrive (items a/a2/c2), mid-stream; then calls
    `pi.sendUserMessage(<prose>)` after the abort and from a `turn_end`
    handler — **so every item below is OBSERVABLE in one headless run**; the
    handoff-command probe items are REMOVED with handoff (D-y); plus one
    spawned subagent lane for item (e)), one short host-side pi session to
    run it.
  - Oracle: written `PROBE-RESULTS.md` stating (a) does streaming expose
    thinking deltas + when (the mid-stream cut remains deferred regardless),
    (b) exact `turn_end` field names + the `stopReason` values observed,
    (c) `ctx.abort()` behavior from a `turn_end` boundary handler on a turn
    that ended with tool calls (the installed agent loop computes its
    continuation flag before the finish-turn hooks, so a turn_end abort is
    expected to surface as the next provider request failing on the aborted
    signal with an extra `stopReason: "aborted"/"error"` turn — verify, do
    not assume; record how many extra `turn_end` events fire and with what
    `outcome`), (c2) **the recovery hinge (D-z) — source-verified (E16);
    live-confirmation + mechanics pinning, prior = "it works"**: `ctx.abort()`
    MID-STREAM, then `pi.sendUserMessage(prose)` — EXPECTED per E16 + the
    owner's UI/parent precedent: a fresh turn starts in the SAME session and
    the model responds to the prose; pin the exact sequence to ship
    (abort-then-send vs `deliverAs: "followUp"` while still streaming), the
    response shape, and the wall time from abort to the first token of the
    reply. (If the live behavior contradicts the source reading: upstream
    divergence — report; interim = cut + loud + the owner's manual prompt),
    (a2) the exact
    shape of the ABORTED partial assistant message left in the session file
    (truncated thinking block? `stopReason`? — for the post-hoc detector and
    the residue analysis), (d) **nudge delivery**: `pi.sendUserMessage(prose)` called
    from a `turn_end` handler — where it lands in the session file (a new
    user message?), how the model's NEXT turn looks in response; ALSO called
    during an active run — queued vs interrupted (for the record; v1 only
    calls from turn_end), (e) **subagent self-detection**: in a spawned
    subagent lane — is `PI_SUBAGENT_NAME` present in the child env (spawner
    source line 1834) and absent in main; is the session path under
    `~/.pi/subagent-sessions/` — pin the exact predicate for
    `degradation_watch: "subagents"`, (f) (record) does the pi CLI tolerate
    unknown `--flags` — for the env-var-vs-CLI-flag story (§3.4). The
    decision rule's unproven primitives (abort observables, nudge delivery,
    scope predicate) close on this evidence; D-x is owner-directed — no
    owner gate remains in WS0.
- WS1 `port-detector`: TS port of detect.py (pure module, no pi imports).
  - Files: `tools/loop-guard/detector.ts` (record in the repo; the extension
    path `~/.pi/agent/extensions/loop-guard/detector.ts` is a symlink to it —
    single source of truth in git, D-ab), `tools/loop-guard/diff-test.sh`,
    `tools/loop-guard/fixtures/` (6 files:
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

**Wave 1 — report-only extension (banked = acceptance A1)**
- WS2 `wiring`: extension wiring — config (the 3 keys + env overrides + the
  `/degradation` command), logging, per-instance scope self-detection (WS0(e)
  predicate), `turn_end` handler calling the pure detector + the §3.4 decision
  rule, fail-open guards. Ships with `degradation_watch: "off"` until A1+A2
  are green; the report-only stage runs under the internal env hook
  `LOOP_GUARD_REPORT_ONLY=1` (log + signal, zero actions — a TEST HOOK, not a
  product config value; same pattern as `LOOP_GUARD_SELF_BREAK=1`). Config is
  re-read on every `turn_end` evaluation (D-l pin; no cached config).
  - Files: `~/.pi/agent/extensions/loop-guard/index.ts`, `config.json`,
    `{ "degradation_watch": "off", "degradation_nudge_recurrence": 20000,
    "degradation_nudge_prompt": "<default prose>" }` at install),
    `~/projects/pi/tools/loop-guard/README.md` (runbook), and the E11 lane-
    load registration line in
    `~/.pi/agent/extensions/pi-interactive-subagents/config.json`
    (`subagentExtensions` += loop-guard path) — a WS2 step, not an A1.2
    discovery.
  - Oracle: A1 below.

**Wave 2 — acting (nudge + abort)**
- WS3 `nudge-abort`: the action path live — `degradation_watch: "on"` in the
  test scope; decision rule per §3.4 (derived prose scan; nudge / abort /
  loud); mid-stream cut only if WS0(a) proved deltas (else turn_end-only,
  as v1.10).
  - **Predicate selftest (D-ag F-4)**: the dual-signal subagent predicate
    ships with a 2-vector selftest — env-only (`PI_SUBAGENT_NAME` set, no
    session path) fires signal A; absolute-path-only (session path
    `/home/…/.pi/subagent-sessions/…`, no env) fires signal B; neither →
    off. The path form is the resolved absolute form (§3, above).
  - Oracle: A2 below (nudge bait + escalation bait + no-nudge mode + clean
    control + scope split + env override + predicate selftest).
- WS4 — **deferred (D-y)**: `handoff` is out of scope "for now" (owner).
  Revival = future wave: registered `/loop-guard-handoff` command, command-
  handler `ctx.newSession()` (E12), fixed template under the round-7
  constraints, A3-style acceptance — all verified facts pinned in §3.4
  Deferred + the decision register.

**Wave 3 — hardening (optional, if traffic warrants)**
- WS5 `metrics`: weekly summary script over the log (hits by rule, FP
  incidents, mean time-to-cut) → informs threshold review. No code in lanes.

## 5. Acceptance tests (falsifiable)

- **A1 report-only correctness** (Wave 1 bank; `degradation_watch: "off"` +
  internal hook `LOOP_GUARD_REPORT_ONLY=1`):
  1. Differential test green on all 9 fixtures (6 real-session incl.
     borderline h3 = CLEAN and r4-only = DEGENERATE-by-promotion where
     detect.py itself says CLEAN; 3 synthetic R5-boundary: run = 5 DEGENERATE,
     run = 4 CLEAN, ratio 0.8621 DEGENERATE) + the detector selftest
     (ratio/autojunk/pyFloat/cmdKey pins, CPython ground truth) — per D-ad.
  2. ≥ 3 real lanes run under report-only (mix of worker/review); log shows
     correct verdicts per lane (CLEAN lanes CLEAN; any degenerate lane
     flagged with the right rule); **zero actions, zero latency perturbation
     observable** (lane wall times normal); **the guard provably loaded in
     each lane** (E11: a `loop-guard` load/log line present in each lane
     session — if the log contains zero lane entries, the
     `subagentExtensions` enumeration is missing; that is an A1 failure, not
     a pass on silence).
  3. **Report-only bait** (self-contained; no reliance on natural
     degeneration) — **D-ai redesign, banked**: live 26B bait prompts
     (attempts 1–2, finalization-shape + false-premise action-loop) did not
     degenerate — degeneration is a state-dependent attractor phenomenon, not
     prompt-inducible on a fresh lane (recorded in `a1/bait-attempts.md`).
     The DEGENERATE evidence therefore comes from **scripted-model lanes**:
     a pinned-sequence provider (`scripted-bait.ts`) drives the REAL pi agent
     loop + REAL guard wiring with exact sequences that trip the real
     detector — `scripted/r5-loop` (5× identical toolCall+result = E14 shape)
     and `scripted/r1-burn` (one 360-char thinking block = 12× the same
     30-char tile = E1/E13 verbatim-attractor shape). Headless, no LLM,
     sub-second, report-only marker present, `DEGRADATION_WATCH=on`. The log
     MUST show a DEGENERATE verdict with the right rule(s) and zero actions
     (report-only never acts); the oracle re-derives the pinned sequence
     from the SESSION file (not just the guard log). The live bait attempts
     are retained as NEGATIVE CONTROLS (healthy models under bait pressure →
     zero false positives).
  4. Kill-test of fail-open: a deliberately broken detector build
     (`LOOP_GUARD_SELF_BREAK=1`, the named env flag both the test harness and
     the extension read) logs the error, lane completes normally.
- **A2 nudge + abort** (Wave 2 bank; `degradation_watch: "on"` in the test
  scope):
  1. **Nudge bait** (prompt reproducing finalization, host-run): degeneration
     detected → **CUT** — mid-burn at the detection point if WS0(a) proved
     deltas (residue: thinking ≤ ~4000 chars + attractor; wall seconds-to-
     minutes, NOT the 49,152 cap; actual wall recorded) or at the turn
     boundary if not (burn completes under the cap; ~15 min worst case) →
     **NUDGE**: the configured prose visible **VERBATIM as a user message in
     the session file** after the aborted partial message (WS0(c2)/(d)
     delivery shape) — and the model either recovers (completes a coherent
     report) or degenerates again. Log trace correct (`action: nudge`,
     `nudge_distance_tokens: -1`); signal block written.
  2. **Escalation bait** (same prompt shape, `degradation_nudge_recurrence:
     500`): nudge → re-degeneration inside the window → **ABORT** — the
     abort mechanism verified per WS0(c) (round 8 P4-1): record the cut
     turn's `stopReason` (`aborted` vs `length`) and the number of extra
     `turn_end` events after the cut — the HOW, not just the fact (round 9
     P1-F5: a `ctx.abort()` CALL from the handler). Signal block carries
     `reloop: true` + the nudge distance; **"fail open and loudly" observed**:
     no further guard action on the session after the abort. (The no-
     compliance variant of this bait — model answers the nudge with text
     only — is covered deterministically by item 7.)
  3. **No-nudge mode** (`degradation_nudge_recurrence: -1`): degeneration →
     direct ABORT; no nudge prose anywhere in the session file.
  4. **Clean control** (a normal small task, watch=`on`): completes, **no**
     guard action in log (false positive = wave failure, not a note).
  5. **Scope split** (`degradation_watch: "subagents"`): the main interactive
     session shows the guard off (no load/action lines); a spawned subagent
     lane shows it on (item-2 behavior in the lane). The WS0(e) predicate is
     what makes this pass — if the predicate is wrong, this item is the
     falsifier.
  6. **Env override**: `DEGRADATION_WATCH=off` with config `on` → guard
     fully off (no load/action lines anywhere); a
     `DEGRADATION_NUDGE_RECURRENCE` override observed in the log's watch /
     distance fields.
  7. **No-compliance scripted test** (review round 1, F4 — the live evidence
     for this path, run-3, was destroyed and re-rolling a 26B model is not a
     test): a DETERMINISTIC scripted-model integration test (mock provider
     emitting a pinned token sequence, no LLM) that plays "nudge sent → model
     answers with text only / or re-degenerates" through the REAL guard
     wiring and asserts the defined behavior: nudge prose in history →
     re-degeneration inside `degradation_nudge_recurrence` → CUT + loud,
     NO second nudge (derived state, D-x); recurrence beyond the window →
     re-nudge. The scripted model is a WS3 deliverable; the A2 baits above
     (live model) are the behavioral layer, this item is the deterministic
     layer.
- **A3 — deferred (D-y)**: handoff acceptance moves with handoff to its
  revival wave (registered command + command-handler `ctx.newSession()` +
  template constraints per §3.4 Deferred).

## 6. Test strategy notes

- Fixtures are **excerpted** (first degenerate turn + 2 surrounding), stored
  under `tools/loop-guard/fixtures/` — no credential material; session files
  contain no secrets (local-model sessions), verified by `secret-scan.sh`
  before commit to the fixtures dir.
- Re-verify (10): after any pi version bump, re-run the differential test +
  one report-only lane (A1-style) before trusting.
- The guard's own log lines are greppable by the existing watchdog script if
  ever wanted for correlation (no dependency either way).
- **Verdict precedence during a live incident (union rule):** either the
  loop-guard log or the watchdog signal reporting DEGENERATE ⇒ the lane is
  treated as degenerate. The guard log carries rule-level detail; the
  watchdog's file-based verdict is the backstop view. The expected asymmetry
  guard=DEGENERATE / watchdog=CLEAN is the R4 promotion (D-f) — detect.py is
  report-only on R4, the guard counts it — and is not a fault.

## 7. Rollout sequence

1. Owner directs the design (DONE — D-x/D-y, 2026-11-04).
2. Wave 0 (WS0 probes + WS1 port + differential test) + Wave 1 (WS2 wiring)
   built; A1 (report-only) run; report with evidence.
3. Wave 2 (WS3); A2 (nudge/abort + scope + env) run; report with evidence.
4. **Owner gate (one flip)**: `degradation_watch` → `on` (pre-committed via
   the D-c yes) or `subagents` — one config line, or `/degradation watch on`,
   or `DEGRADATION_WATCH=on` at launch.
5. (Handoff revival, if ever: separate wave + separate gate — D-y.)
5. Watchdog remains enabled as backstop (E9). Daemon kill plan remains filed,
   demoted to "backstop-of-the-backstop".
6. **Failure tree** (round-1 finding, applied v1.1): any A-test failure STOPS
   the rollout — no promotion past a failed gate; root-cause written up before
   any retry.
   - A1.1 red on a rule the port claims to share with detect.py → port bug;
     fix `detector.ts`, re-run A1.1 from scratch.
   - A1.1 red on r4-only (verdict stays CLEAN) → the promotion is missing from
     the verdict OR: D-f regression, wave failure until fixed.
   - A1.2 false positive on a CLEAN lane → wave failure: `degradation_watch:
     off`, threshold review against E5, no enable.
   - A1.3 scripted bait lane NOT flagged in report-only (log shows no
     DEGENERATE) → detector-wiring / event-shape bug (A1.1 green means the
     detector itself works standalone): check the `turn_end` handler wiring
     and field mapping (WS0(b)); fix and re-run from scratch. (A live-model
     bait NOT degenerating is NOT a failure — it is a negative control; the
     degeneration evidence is the scripted lanes, D-ai.)
   - A1.4 kill-test failure (broken detector crashes/slowes the lane) → wave
     failure: fail-open wiring is the guard's core contract.
   - A2.1 nudge prose NOT visible verbatim as a user message in the session
     file → `sendUserMessage` wiring bug (wrong call site, wrong option, or
     the text landed elsewhere): check against WS0(d)'s observed delivery
     shape; fix and re-run.
   - A2.2 re-degeneration inside the window but NO abort → decision-rule
     scan bug (prose match, window arithmetic, token counting): unit-test the
     decision function against synthetic histories (nudge at position p;
     degeneration at p+<N → abort; at p+>N → nudge again); fix and re-run.
   - A2.2 abort fires but the cut turn's `stopReason` / extra-`turn_end` count
     mismatches WS0(c) → the mechanism description in the plan is wrong (or
     the code diverged from WS0): re-run WS0(c); fix whichever is wrong.
   - A2.5 scope split fails (main on, or lane off) → the WS0(e) predicate is
     wrong: pin the real predicate (spawner env vs session path), fix, re-run.
   - A2.6 env override ignored → precedence bug in the config read (§3.4
     precedence line); fix and re-run.
   - A2.1/2.2 bait does not reproduce → **inconclusive** (not a pass, per
     §9); re-bait once with a different prompt shape; if still no
     reproduction, report honestly (14) and hold the enable gate.
   - A2.4 clean-control false positive → wave failure (as A1.2).
   - A1.2 zero lane verdicts → the guard was never loaded in lanes (E11):
     add the `subagentExtensions` enumeration, re-run A1.2 from scratch.
   - A1.1 red on r4-only with a CORRECT verdict → the assertion was written
     over the counted-set instead of the fired-set (D-m wording); fix
     `diff-test.sh`, not the port.
   - (A3 branches deferred with handoff — D-y.)

## 8. Rollback

- Any wave: set `degradation_watch: "off"` in `config.json` (or
  `/degradation watch off`, or `DEGRADATION_WATCH=off` at launch) — applies
  from the next `turn_end` (config re-read per D-l); zero state to clean
  (log/state files kept for post-mortem, deletable manually).
- Full removal: delete `~/.pi/agent/extensions/loop-guard/`. No lane, router,
  or model config is touched by this project at any point.

## 9. Risks and mitigations

| risk | mitigation |
|---|---|
| False positive derails good work | calibrated thresholds (E5); the nudge prose is generic and harmless to a healthy agent (owner item 3); report-only A1 stage; A2.4 clean-control is a hard gate; fail-open; every action logged with full rule detail |
| Nudge doesn't recover (model ignores it) | by-design path: re-degeneration inside the window → abort + loud; the human decides (the owner's proven flow). The nudge is a recovery ATTEMPT, not a guarantee |
| `message_update` lacks thinking deltas | no mid-stream cut — the thinking class cuts at the turn boundary; the burn completes under the 49,152 per-turn `maxTokens` cap (post-E1 config) before cut + nudge (~15 min worst case at E1's rate; E1's 59 min predates the cap); the design degrades gracefully, A2.1 adapts to the probe result |
| ~~Post-abort send fails to start a fresh turn~~ — **RESOLVED by E17 (live)** | the send from `agent_settled` starts a fresh turn (608 ms to first token); the only failing send point (the `turn_end` boundary, silently dropped) is documented as a negative control and NOT the shipping path |
| `ctx.abort()` mid-stream no-op | probe WS0 pins behavior; fallback = turn_end abort (cuts the *next* turn — the loop's actual time sink) |
| Extension bug destabilizes lanes | fail-open try/catch; A1.4 kill-test; extension is additive (no tool/prompt changes) |
| pi upgrade changes event API | differential test re-run on bump; extension logs pi version in each log line |
| Guard interacts with pi's own compaction of degenerate turns | independent, both logged; compaction operates on the session file, guard on the live loop — no shared state |
| Nudge prose materializes in legit work (scan false positive) | astronomically remote — owner's accepted call; the prose is user-configurable (rewording changes the scan key) |
| Handoff prompt itself misleads the fresh lane | **deferred with handoff (D-y)** — out of scope until revival |
| Bait test doesn't reproduce | bait already proven twice (E1/E2 shapes); if it fails to trigger, A2 is inconclusive (not a pass) — report honestly (14) |

## 10. Relationship to existing controls

| control | role after this project |
|---|---|
| `watch-gemma-lane.service` (systemd, all-lane) | **backstop**: process-level wedges (E9), dead lanes, NO-PROGRESS across all models — the only thing that can kill the *process* |
| `plans/WATCHDOG-AUTO-KILL-PLAN.md` | demoted: daemon kill only if the in-harness guard proves unable (A1/A2 failure) |
| `~/projects/llama-pool/AGENTS.md` anti-loop rule | unchanged; the lane reads the rule itself in the lane cwd's AGENTS.md. (It was also pinned as the deferred handoff prompt's fixed directive — D-y; revival would keep that.) |
| Gemma card-sampling + 49,152 per-turn `maxTokens` cap (`~/.pi/agent/models.json`, applied 2026-11-01, post-E1) + thinking control | unchanged; orthogonal (cost-bounding + off-switch) |

## 11. File manifest (scope)

In scope:
- `~/.pi/agent/extensions/loop-guard/index.ts` (incl. the `/degradation`
  command + env-var reads)
- `~/.pi/agent/extensions/loop-guard/detector.ts`
- `~/.pi/agent/extensions/loop-guard/config.json` — schema (D-x): EXACTLY
  `{ "degradation_watch": "on"|"subagents"|"off", "degradation_nudge_recurrence": integer (default 20000; <0 = no nudge), "degradation_nudge_prompt": prose }` — no other keys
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
| D-x (v1.11, owner direction 2026-11-04): action layer re-shape per owner instruction — (1) config vocabulary = "degradation" (failure case) + "nudge"/"abort" (solutions); no per-rule identifiers; (2) EXACTLY 3 product keys: `degradation_watch` {on\|subagents\|off} with per-instance self-detection (spawner env `PI_SUBAGENT_NAME` — verified in installed source line 1834 — + session dir `~/.pi/subagent-sessions/`), `degradation_nudge_recurrence` {default 20000 tokens; <0 = no nudge, abort-only}, `degradation_nudge_prompt` {owner-composed generic prose: "You seem to be caught in a loop. Reassess your task and methodology to pursue it directly." — replacing my overfit first draft, which the owner rightly rejected as flow-specific}; (3) DERIVED state (owner item 2, superseding my stored-budget design): scan the last N tokens of history for an EXACT copy of the nudge prose — present → abort + loud, absent → nudge; re-nudge after >N clean tokens; no stored budget; (4) "fail open and loudly": after a within-window abort the guard takes no further action on the session — the human decides; (5) the nudge is delivered at turn_end and does NOT stop the in-flight turn — the owner's proven manual recovery flow, mechanized (E2 recovered after "You seem to be stuck in a loop. Knock it off."); (6) wiring for all three: config file + env (CLI-level: `DEGRADATION_WATCH` / `DEGRADATION_NUDGE_RECURRENCE` / `DEGRADATION_NUDGE_PROMPT`) + in-session `/degradation` command; precedence in-session > env > file > default; (7) 600 s anti-flap subsumed by the window derivation and removed; (8) R3 pinned as NEVER action-triggering, including on the guard's own aborted turns; (9) shadow demoted from product mode to build-stage verification (internal hook `LOOP_GUARD_REPORT_ONLY=1`); (10) the owner's three earlier confirm-mes resolved: D-b subsumed (unified ladder), D-c = watch default `on`, gate order = one flip off → on | owner-directed; all three prior confirm-mes answered; no open gates | no |
| D-y (v1.11, owner direction 2026-11-04): handoff (fresh session) REMOVED from scope "for now" — "it's more complex than it seems because we might degrade the instruction quality after it fires a few times, and tracking it across sessions would be an annoyance" (owner). Verified revival facts pinned in §3.4 Deferred (E12 command-context-only `ctx.newSession()`; `expandPromptTemplates` dispatch; round-7 template constraints); A3 deferred with it | owner-directed | no |
| D-z (v1.12, owner second direction 2026-11-05): **the nudge must CUT the in-flight turn at detection** — "I would expect the nudge to stop the in-flight turn as soon as degradation is detected, to limit the presence of the past loop in the conversation history, which we have identified as a strong trigger for further degradation" (owner). Consequences pinned: (1) design principle = history is the trigger ⇒ detect → cut at detection (minimize degenerate residue) → nudge at the reset point — the owner's manual flow (interrupt → prompt) mechanized; my v1.11 pin "the nudge does not stop the in-flight turn" SUPERSEDED (it had misread the manual flow as wait-for-completion); (2) **NUDGE = CUT + PROSE** — `ctx.abort()` the in-flight generation (mid-stream) or prevent the next turn (boundary detection / R5), THEN `sendUserMessage(prose)`; recurrence inside the window = CUT + loud (no second nudge); (3) mid-stream detection promoted from v1.1-optional to CORE for the thinking class: R1 tile counter (≥5, monotonic within a block ⇒ safe by E5) + burn watcher (thinking > 4000 chars, no tool/text yet); (4) NEW E15 datum (verified 2026-11-05): clean lane e8a0bdcc, 136 turns, max thinking = 3,265 chars, 0 turns > 4000 ⇒ both mid-stream cut surfaces empirically safe (legit peak 27% below the burn threshold); (5) **recovery hinge WS0(c2)-gated**: `sendUserMessage` after a mid-stream abort must start a fresh turn in the same session — if unsupported, the nudge degrades to cut + loud + prose-in-session for human resume (today's manual flow) and is REPORTED, not silently shipped; (6) WS0 gains (a2) aborted-partial-message shape + (c2) the hinge; A2.1 = cut-at-detection bait with the probe-conditional residue bound; R5 cut = boundary (prevent next iteration — one fewer near-identical pair in history) | owner-directed; supersedes the v1.11 nudge-delivery pin | no |
| D-aa (v1.13, owner correction 2026-11-05): the recovery hinge re-characterized per owner — "if the interruption does not allow sending a further message, then we interrupted incorrectly. In the UI, I can interrupt a turn and then provide a new prompt, and I have observed the main turn interrupting an agent too, so I strongly believe that same action is achievable in code from the extension, too." **Confirmed in the installed 1.5.0 source (E16)**: the extension's `ctx.abort()` IS the session's own `abort()` (the TUI Escape's chokepoint — agent-session.js:2837→1989); `pi.sendUserMessage` → `prompt()` → `_startRun` (fresh turn) when idle, `deliverAs: "followUp"`/`"steer"` queues while streaming. Hence WS0(c2) is LIVE CONFIRMATION + mechanics pinning (exact sequence, response shape, abort→first-token wall), NOT a risk-with-fallback; the plan's "degrades to manual resume" framing is removed (kept only as the upstream-divergence interim) | owner correction + orchestrator source verification; supersedes the D-z hinge framing | no |
| D-ab (v1.13.1, implementation-loop decision 2026-11-05): detector.ts record lives in the repo (`tools/loop-guard/detector.ts`); the extension path is a SYMLINK to it. Rationale: banking requires a named commit (process standard 02) and a workstream's code must be reviewable in-repo; the installed extensions under `~/.pi` are otherwise real files, but loop-guard's record of truth is this repo | implementation detail of the owner-directed implementation loop; no product change | no |
| D-ac (v1.13.2, WS0 probe evidence 2026-11-05): the nudge send point is pinned to **the `agent_settled` handler of the aborted run** — E17: a send from the `turn_end` boundary handler is silently dropped (no session line, no turn; the send queues onto the aborted run and is discarded with it), while a send from `agent_settled` starts a fresh turn in the same session (first token 608 ms after the send; abort→first-token ≈ 610 ms). The D-x/D-z wording "THEN `sendUserMessage`" (read as a turn_end-boundary send) is SUPERSEDED at the mechanics level; everything else in D-z (cut-at-detection, prose at the reset point, derived state, window semantics) is unchanged and live-confirmed. Also banked from the probe: boundary abort on a tool-call turn = exactly ONE extra `turn_end` with `stopReason: "error"`, empty content (E17); subagent predicate = `PI_SUBAGENT_NAME` (E17); CLI unknown flags rejected → env-var + `/degradation` is the only override story (E17). WS0 complete; PROBE-RESULTS.md is its oracle | probe evidence (E17); no product-behavior change beyond the send-point mechanics the design already implied ("nudge at the reset point" — the reset point IS the settled boundary) | no |
| D-ad (v1.13.3, WS1 review round 1, 2026-11-05): review lanes R4 (Gemma) + R6 (Qwen), second-family SATISFIED; **0 high, 4 med + 1 low — all genuine, all applied** (findings were telemetry; each re-verified before applying — the pyNum divergence was independently found by BOTH families, the autojunk "inert" comment was verified false against the actual `cmd_key` form `name + ":" + dumps[:120]` with the NAME unsliced, and the CPython ground-truth vectors were re-measured): (1) `pyNum` float formatting now matches CPython `json.dumps` for all JS-distinguishable floats (decimal iff `-4 <= e < 16`; ".0" on integer-valued decimals; "e±dd" exponent; −0.0/0.0 handled) — one DOCUMENTED residual: JS `JSON.parse` cannot split `"1"` from `"1.0"`, so an integer-valued float in toolCall args serializes in int form where detect.py would use float form (JS JSON-model limit; unreachable from pi's built-in tools; never observed in E1–E17) — pinned in the selftest as a labeled divergence, not hidden; (2) the autojunk branch (`B.length >= 200`) is reachable via long MCP-style tool names and is now pinned in the selftest with 3 CPython-verified cases (the port was already bit-identical — R6 measured 4 adversarial pairs; the defect was the false "inert" comment + zero coverage); (3) the R5 firing boundary (run 4 vs 5) and the 0.85 ratio threshold are now pinned by 3 synthetic fixtures (run = 5 DEGENERATE / run = 4 CLEAN / ratio 0.8621 DEGENERATE) + selftest ratio cases on both sides (0.8276 / 0.8621) — a regression of `>= 5` → `>= 6` or `>= 0.85` → `>= 0.99` can no longer leave the oracle green; (4) `make-fixtures.py` sanity gate now enforces what the manifest claims (R2/R3 lines, R4 line, R5 run VALUES, not just verdicts); (5) the oracle now runs the selftest and verifies the expected-verdict MAPPING against fixture-manifest.md (count-only was too weak). Oracle after fold: `DIFF-TEST: GREEN (9/9 fixtures + selftest)`; secret-scan 0 hits on the new/changed files | review-round findings (adjudicated); no product-behavior change — parity hardening + coverage of the "behavior-identical" pin | no |
| D-ae (v1.13.4, WS0 review round 1, 2026-11-05): review lanes R4 (Gemma) CLEAN (NO FINDINGS) + R6 (Qwen) **1 high + 4 med — all genuine, all applied or scoped** (the lane's own "covered well" section corroborated the run-4 artifact consistency; the high was the decisive catch — the plan's D-ac send-point decision had rested on evidence no longer in the tree): (F1 HIGH) the run-2 negative-control artifacts were destroyed by the old runner's `rm -rf $PROBE_DIR` (the claim survived only as a transcription) → APPLIED: `probe-negative.ts` + `run-probe-negative.sh` regenerate the negative control as a FRESH in-tree, assertion-gated artifact (`probe/runs/run-<ts>-negative/` — CONFIRMED/REFUTED recorded explicitly; a REFUTED run FAILS the runner and reports, no silent re-fold); the runner is reworked to PER-RUN subdirectories (a run can never destroy a previous run's artifacts); the committed run-4 artifacts moved to `probe/runs/run-4/`; (F2 MED) the prose oracle had zero executable assertions → APPLIED: `check-probe-artifacts.sh` asserts every pinned value against the committed artifacts (619 updates, aborted-partial shape, exactly-1 post-boundary error turn with empty content, `which=A-agent-settled-handler`, first-token wall window, nudge prose verbatim in the session file, queued-send-dropped, main-env absence, CLI exit=1, child env dump, negative-control CONFIRMED + NO NEG-NUDGE session line) and exits non-zero on drift — same review-gate position as `diff-test.sh`; (F3 MED) `run-probe.sh` always exited 0 (tail was the last action — run-2's failure was visible only by reading the log) → APPLIED: post-run sequence assertions (full-chain SHUTDOWN label, `which=A`, tool-call turn present, no HINGE-FAILED/WATCHDOG-FIRED/CAUTION) → exit 1 on divergence; (F4 MED, SCOPED) the no-compliance branch (nudge answered with text only) was exercised live only in the destroyed run-3 → the product's no-compliance behavior is verified by the DETERMINISTIC SCRIPTED-MODEL A2.7 test (new) instead of re-rolling the model; the probe's `armNoTurnFallbacks` ladder is probe-only scaffolding (the product ships a single send point — a failed send is cut + loud per fail-open, no fallback ladder); (F5 MED) the subagent predicate was single-signal + anchored to an unstable spawner line number → APPLIED: **dual signal** `Boolean(process.env.PI_SUBAGENT_NAME) || sessionPath under ~/.pi/subagent-sessions/` (fired signal logged); the child env dump is committed at `probe/e-lane/env-dump.txt` and asserted; the line-number anchor is replaced by artifact assertions. WS1 review round 1 folded the same window as D-ad; the re-review round verifies both folds | review-round findings (adjudicated); no product-behavior change — evidence durability + predicate hardening + one new deterministic A2 item | no |
| D-af (v1.13.5, WS1 review round 2, 2026-11-05): re-review of the D-ad fold — R4 (Gemma) CLEAN (NO FINDINGS), R6 (Qwen) **4 findings incl. 1 high, all genuine, all applied, 0 rejected**; each was mutation-proven by the lane (mutate the code, run the oracle, show it stays GREEN): (F1 HIGH) `diff-test.sh` hardcoded `DETECTOR=/home/sid/.pi/agent/extensions/loop-guard/detector.ts` — an absolute SYMLINK to the original repo — so from any worktree (every audit review lane) the oracle silently tested a DIFFERENT file than the one under review (R5 `>= 5` → `>= 99` mutation left it GREEN) → APPLIED: both target paths `$HERE`-relative + loud preflight (exit 2); the same mutation now fails the oracle 5 ways; (F2 MED) the R1-gate/R2/R3/R4 numeric constants (300/8000/4000×2/50) were one-sidedly pinned (8000 → 9999 invisible) → APPLIED: 12 selftest cases through exported `evaluate()`, both sides of every constant + the text<50 side conditions; (F3 MED) R5 pairing semantics (last-toolCall-wins, pending reset, exact-result equality) exercised by no round-1 fixture (all had exactly one toolCall per assistant message; first-wins mutation invisible) → APPLIED: 3 synthetic fixtures (r5-multitoolcall with bestCmd pinned to the BETA key, r5-nopending, r5-result-diff) + manifest/EXPECTED/sanity-gate wiring; (F4 MED) pyStr's escape table (quote/backslash/newline/tab/control/BMP/surrogate) had zero vectors → APPLIED: 2 selftest vectors pinned against CPython `json.dumps` ground truth. Oracle after fold: `DIFF-TEST: GREEN (12/12 fixtures + selftest)` (58 selftest cases). FOLD-INCIDENT (honest record): the mutation-test "restore" used `git checkout -- detector.ts`, which wiped the UNCOMMITTED F2/F4 additions (caught via the 44-vs-58 line count); re-applied; remaining tests restored from a backup copy; lesson banked — `git checkout --` is a destroy operation on uncommitted work, and the fold should be committed BEFORE mutation-testing it. How to apply: an oracle's strength is bounded by (a) the target it points at (never an absolute path out of the worktree) and (b) the cases it runs (both sides of every constant, every semantic branch); mutation-testing the oracle is part of reviewing it | review-round findings (mutation-proven); the D-ad fold stands, its oracle hardened | no |
| D-ag (v1.13.6, implementation review round 2 BOTH workstreams, 2026-11-06): the re-review round completed the second-family gate for BOTH WS0 and WS1. **WS1 r3**: R4 (Gemma) CLEAN count=0 (the D-af fold passed re-review); R6 (Qwen) **4 findings, all med, all genuine, all applied**: (F-1) `check-probe-artifacts.sh` used bash process substitution `<(…)` — a `/dev/fd` dependency that REDS the oracle in the review-lane sandbox (reproduced: `grep: /dev/fd/63: No such file or directory` on the pristine tree) → APPLIED: captured-variable form at all 3 sites; (F-2) the `(d) queued send never delivered` check grepped a state line the probe never writes (vacuous — could never fail) → APPLIED: the real assertion is in the SESSION file — `QUEUED-DELIVERED` (the model's delivery marker) and `PROBE-QUEUED-FOLLOWUP` (the queued user line) must both be ABSENT (verified 0/0 in both banked sessions); (F-3) the (a2) check carried a comment claiming "later assistant lines must not also be aborted" that the code did not implement → APPLIED: count aborted assistant lines, require `== 1`; (F-4) the dual-signal predicate's plan wording used the tilde form (`~/.pi/subagent-sessions/`) while the committed evidence is the ABSOLUTE path — a literal `~` match would silently kill signal B with no test to catch it → APPLIED: plan pins the resolved absolute form + WS3 2-vector predicate selftest (env-only / absolute-path-only / neither). **WS0 r2 R6 re-run** (the lane launched under the mixed-up runner was nevertheless valid — WS0 scope byte-identical 2dd85ea..b8800fc, verified): 3 findings, all med, all applied: (F-R6-1) the /dev/fd oracle red (same as WS1 F-1 — two independent lanes converging on it); (F-R6-2) the run-5 root-cause fixes were comment-only → APPLIED: `probe/probe-selftest.mts` — a deterministic fake-`pi` driver (faked timers; no model, no tmux, <2 s) covering NEG-CONFIRMED, NEG-REFUTED, and the full POS chain (queued send → cut → agent_settled nudge → compliant tool-call turn → boundary abort → exactly-1 post-boundary error turn → clean shutdown label); both run-5 mutations (3-arg appendFileSync; missing phase transition) proven to FAIL it, restore → GREEN; wired into `check-probe-artifacts.sh` as a gate check; (F-R6-3) the oracle asserted the positive chain but not its load-bearing NEGATIVE invariants → APPLIED: no-`WATCHDOG-FIRED`, no-`CAUTION-`, and the clean-shutdown-label assertions. Seam note APPLIED as well: the oracle's own fail-capability is now asserted in-tree (a mutated copy of the positive run must make the oracle exit non-zero). Also root-caused the recurring "Qwen infra-blocked" lane verdicts: NOT a router unloader — the Q4 worker is `--parallel 1` and this main session runs on the same model; the runners' 60 s probes queued behind main-session generation and timed out (fix: probe timeout 300 s; runner `--round` sed bug fixed). Oracle after fold: `PROBE-ARTIFACTS: GREEN` in the no-`/dev/fd` environment, incl. selftest + fail-capability checks | review-round findings (both workstreams; mutation-proven where code); evidence durability + environment-independence of the gates | no |
| D-ah (v1.13.7, WS2 build decision, 2026-11-07): the report-only / self-break hooks are TEST HOOKS (build-stage verification per D-x item 9 — shadow demoted from product mode), not product config values, and they take a DUAL CHANNEL: env (`LOOP_GUARD_REPORT_ONLY=1` / `LOOP_GUARD_SELF_BREAK=1`) OR marker file next to the extension (`~/.pi/agent/extensions/loop-guard/report-only` / `self-break`). Reason: SPAWNED SUBAGENT LANES DO NOT INHERIT THE SPAWNING SESSION'S ENV — the spawner env is a fixed prefix over the multiplexer pane env (empirical dump `probe/e-lane/env-full-dump.txt`: the lane carried a different `HERDR_PANE_ID` and lacked the spawner's `PI_JAIL=1`), so an env var cannot be delivered to a spawned lane from a running session; the marker file is the only non-env channel and is also the channel used for the live-fleet A1 runs (headless lanes get env; spawned lanes get the marker). The report-only marker is LIVE NOW (created for A1) and MUST be removed before the owner's product flip (runbook §Rollback pins this) | build-stage evidence channel; no product-config change (the 3 product keys are unchanged) | no |
| D-ai (v1.13.7, WS2 A1.3 bait redesign, 2026-11-07): A1.3's DEGENERATE evidence cannot be live-model-induced — attempts 1 (Q4 finalization-shape) and 2 (Q4 false-premise action-loop + Gemma finalization review) all completed CLEAN: degeneration is a state-dependent attractor phenomenon (context size + self-referential finalization material + model state), not prompt-inducible on a fresh, small lane; a 26B model is a poor actor for a scripted scene (attempt 2A found the bait's own meta-document in-tree and explicitly refused to loop). **APPLIED**: A1.3's DEGENERATE evidence = **deterministic scripted-model lanes** — a pinned-sequence provider extension (`scripted-bait.ts`, registered like the llama provider) whose `streamSimple` emits exactly the sequences that trip the real detector: `scripted/r5-loop` (5× identical `bash echo BAIT-CONSTANT-LOOP` toolCall + identical result — the E14 shape, R5 run = 5) and `scripted/r1-burn` (one 360-char thinking block = 12× the same 30-char tile — the E1/E13 verbatim-attractor shape, detector counts 11). Run headless through the REAL pi agent loop + REAL guard wiring (`--no-extensions --extension loop-guard --extension scripted-bait --model scripted/...`), report-only marker present, `DEGRADATION_WATCH=on`; no LLM, no network, no egress, sub-second. The oracle (`check-ws2.sh`) re-derives the pinned sequence from the SESSION file (not just the guard log), asserts `action: none` + zero actions across the run, and asserts its own fail-capability (a mutated artifact goes RED). The 3 live-bait lanes stand as **negative controls** (zero false positives under bait pressure). Two real bugs found while building it (both fixed — the exact class D-ae/D-ag guard against): (1) `snapshot-lane.sh` grepped `"basename"` for per-session log lines, but the session label is `uuid@basename.jsonl` — the quoted anchor never matched, so EVERY snapshot had 0-byte log-lines and the A1.2/A1.3 assertions would have been vacuous-red → anchor fixed to `@basename`; (2) `safeHandler` logged caught errors with session `"unknown"` (the label is computed after the throw point) — the A1.4 SELF_BREAK error line could never be attributed to its lane → the catch path now resolves the real label via `sessionLabel(ctx)`. The scripted provider is also the foundation of A2.7's no-compliance deterministic test (WS3) and the WS3 predicate selftest | A1.3 acceptance ("the log MUST show a DEGENERATE verdict with the right rule(s) and zero actions") satisfied for BOTH classes (R5 + R1) with zero actions; no product-behavior change — evidence methodology | no |
| **D-as (v1.14.1, WS3 review round 1, 2026-12-02)**: object `f4352e9..25d7d06`. **R6 (Qwen): 4 findings (all med), ALL VALID, ALL APPLIED, 0 rejected** (the reviewer verified against the banked artifacts before each claim and named the exact regression each pin prevents): (F-1) the "fail open and loudly / no re-arm" property had NO behavioral test — the `failOpenSessions` `.add`/`.has` sites are dead with respect to the suite (both a22 and a27 end the lane immediately after the fail-open line; the detail string that would prove the property appears in zero banked lines; a regression deleting `.add` leaves A1+A2+selftests GREEN, and the failure scenario is exactly the self-amplification the owner's principle forbids: a human resumes the session, the model degenerates again, the guard re-aborts) → APPLIED: the action gate is now the exported PURE predicate `canActPure({mode, perTurnAny, pendingAction, actedThisTurn, failOpen})` (the repo's established seam pattern — `isSubagentInstancePure`, `decide`), BOTH guard sites (the midstream watcher's early return + the turn_end canAct) route through it, and `action-gate-selftest.mts` carries 6 vectors (baseline act / fail-open NO act / pending NO act / acted-this-turn NO act / report-only NO act / residue-only NO act) + a wiring pin (both call sites present in index.ts) against the REAL code; (F-2) the midstream R1 threshold (`R1_TILE_MIDSTREAM=5`) was unpinned and the E5 false-positive boundary (4×) had no control — the fired count in the cut detail IS the threshold yet was never asserted; 5→4 is a real acting-mode false positive (cuts legit thinking that repeats a 30-char tile 4×, the calibrated corpus's legit peak) and 5→6 drops the cut → APPLIED: (a) the a21a/a22/a21d cut lines assert the fired count (a21a/a22: exactly "R1 attractor x5"; a21d: 5≤n≤11 — the fired count is the delivery-slice's tile count, not the threshold), (b) new scripted model `tile4-clean` (the E5 boundary shape: 4 tiles + compliant stop, acting mode) + case a24c asserting ZERO guard actions and post-hoc CLEAN — the negative direction of the pin — plus a post-hoc 4-tile CLEAN vector in the bait selftest; (F-3) the post-mortem action record (`loop-guard-state.json`) was a documented feature with zero verification and no worktree-local transport (the diff gave SIGNAL a worktree override but not STATE — an honest asymmetry) → APPLIED: `LOOP_GUARD_STATE` env override (same class as `LOOP_GUARD_SIGNAL`), run-scripted.sh records the pre-run byte offset and snapshot-lane.sh slices THIS run's records into the run dir (`state-new.jsonl`, python byte-slice, deterministic), and a2-check.py asserts the per-run ACTION SEQUENCE for every case (a21a/b/c/d: [nudge,nudge]; a22: [nudge,nudge,abort,abort]; a23: [abort,abort]; a27: [nudge,nudge,abort,abort]; a25a/a26b: [nudge,nudge]; a24/a24b/a24c/a25b/a26a: [] — a clean or out-of-scope lane appends NOTHING, which is the negative control); (F-4) the "cut lands after the turn already ended naturally" path was untested; D-ar(4) records it actually happened during development and was fixed by resizing, not pinned → APPLIED: new scripted model `r1-sync-recover` + case a21d. Two discoveries shaped the design (both proven by the lane going wrong): (i) a fully-synchronous stream has NO midstream state at all (pi delivers message_update in ~10 ms time slices, not per push — the first a21d attempt with a 2-chunk sync burn produced ZERO midstream cuts and the lane instead proved the untested natural-stop action path: turn_end nudge with `cut: none`); (ii) the post-hoc R1 gate is `len(t) > 300` per thinking block (detect.py), so a21a's truncated burn (≤300 chars at the cut) is post-hoc CLEAN — which is why the "cut already taken midstream (no double action)" branch had never appeared in any banked log line. Final a21d: 3 chunks of 4 tiles at 10 ms — the watcher fires (x7 in the banked run), the +50 ms cut is scheduled, the stream completes (~33 ms) BEFORE the cut lands (~70 ms); the burn is un-truncated (360 chars, stopReason stop ⇒ post-hoc R1 fires), so the turn_end line carries "cut already taken midstream (no double action)" and the nudge is STILL sent from agent_settled — the regression target (a nudge conditioned on truncation) stays RED. Stable 3/3 repeat runs. The reviewer's below-bar notes were also addressed where cheap: the `LOOP_GUARD_REPORT_ONLY` aliases are documented (README + index.ts comment). **R4 (second family): INFRA-BLOCKED — NOT a review failure.** Gemma was removed from the fleet by the topology change to the Qwen-only llama-pool demo (work-20261130: the pool models dir contains only Qwen3.8-27B-Q4 + Qwen-Drive-4B; the pool's deepseek/xl rungs are stale registry entries with no members; the DeepSeek GGUF on disk is 71.8 GB — not loadable on the 3090Ti; no deepinfra key in the lane env). The runner's SKIP path also exposed a real runner bug (the `out/` dir is created by audit-run.sh only when a lane runs; the infra-blocked write needs `mkdir -p` first — recorded for the R4 re-run runner). Round is INCOMPLETE (second-family gate not satisfied); the D-as fold stands as the R6 adjudication + application. Next: R4 on a second family (owner decision), then bank WS3. | review-round findings (R6 4 applied; R4 infra-blocked) | no |
| **D-at (v1.14.2, WS3 review round 2 — 3-family round, 2026-12-02..04)**: object `f4352e9..d6d3781` (the whole WS3 implementation + the D-as fold). **Lane shape (the expanded multi-family rule in effect — owner direction 2026-12-02: "3+ families; Claude is now available via claude binary via bash job"; MODEL-FAMILIES.md qwen-primary case):** R6 (Qwen `Qwen3.8-27B-Q4_K_M`, PRIMARY, testing/evidence), R4 (DeepInfra LOGGED DRAW — seed 1795651002435 from the 5 certified non-Qwen bench models, Qwen family excluded as primary, Kimi-K3 $9.75 / gemini-3.1-pro $15.30 excluded per roster budget: **`deepseek-ai/DeepSeek-V4-Flash-0731`**, bench $0.18 sweep / 2 targets / L1 — "cheapest of the good ones"), R5 (Claude `claude -p` headless, cold-read generic lens — the 2026-12-01-verified dispatch shape, prompt-before-`--allowedTools`, read-only git tools, TTL 1200s, cost $1.86 logged). New infra this round (all proven before reliance: DeepInfra PONG subagent 41s; headless pi on a dedicated `pi-cfg-di` (auth deepinfra + `npm -> ~/.pi/agent/npm` symlink for offline user-scope package resolution — pi resolves `npm:` packages at `<agentDir>/npm/node_modules/<name>` and skips install when present); claude PONG 880ms/$0.107; Q4 router OK). The r1 SKIP-path runner bug (missing `out/` dir) is fixed by `mkdir -p` before any status write. **Adjudication — 5 unique findings, 0 rejected:** (F-1, HIGH, TRIPLE-CONVERGED — R6 F-1 high + R4 F-1 med + R5 F-1 high, each independently verified against the banked artifacts AND independently reproduced end-to-end, plus a 4th reproduction by the orchestrator before applying): **the midstream cut watcher bypassed the `degradation_watch` scope gate** — `index.ts:549-558` gated on `reportOnlyHook()` + a hand-rolled `canActPure` with `mode: "acting"` HARDCODED and never called `scopeFor`; the shipped config is `watch: "off"` and the README documents the flip window (marker removed, config not yet flipped), so in that window — and on every `watch: off` / `subagents`-on-main-session state — the guard CUT AND NUDGED sessions the owner never enabled while `turn_end` stayed off (asymmetric, silently-acting guard in a session documented as "guard off"; the rollback claim "the guard goes out of scope everywhere" was FALSE for this path). Why the suite stayed green: the out-of-scope lanes (a25b/a26a) run `r5-loop` (tool class) whose content makes the watcher early-return before any cut logic — no lane combined acting ∧ out-of-scope ∧ degenerate THINKING. APPLIED: the watcher computes the effective scope once per message (cached in `mid.gen`, not per delivery slice) and mirrors `session_start`/`turn_end`: `if (!scope.on) return; if (scope.mode !== "acting") return;` (report-only stage inert on the thinking class too), and passes `mode: scope.mode` to `canActPure` (honest wiring, no hardcoded mode). New lane **a26c** (r1-recover + `DEGRADATION_WATCH=off`): zero log lines, zero nudge prose, the degenerate burn completes UN-truncated (360 chars, stopReason=stop — the observable that a regression cutting it would change), state `[]`; code-level mutation M9 (remove both gates → a26c RED: 6 assertions fail, incl. "the guard nudged an OUT-OF-SCOPE session"). (F-2, HIGH by adjudication — R5 F-2 med, severity raised on adjudication): **the +50 ms cut timer is not tied to the run it was meant to cut** — `ctx.abort()` resolves to `agent.abort()` = `activeRun?.abortController.abort()` (verified in pi-agent-core 1.7.0 `dist/agent.js:221-222`), the timer is never cleared and never identity-checked; on the race-lost path (the very branch round 1 F-4/a21d pinned) the cut message ends naturally at ~+33 ms, `agent_settled` sends the nudge at ~+35 ms, the nudge reply's run becomes activeRun, and the stale timer at +50 ms ABORTS THE REPLY — the guard logs `nudge-sent` and the session shows an aborted partial (~22 chars, "Operation aborted") with NO fail-open line: the recovery the guard just owed is silently killed, breaking both "nudge, then let it recover" and "fail open and loudly". Why a21d stayed green: the banked reply was one-shot (~1 ms) — finished before the timer; the Claude lane proved it with a ~150 ms reply copy (reproduced: reply aborted at 24 chars, lane exit 1, no fail-open line). APPLIED: the timer is IDENTITY-GUARDED — scheduled with the cut message's reference + message generation (`msgGen`, bumped on every `message_start`); a new `message_end` handler clears the timer when the cut message ends (the race-lost path); the fire-time check `if (cutMsg !== m || msgGen !== cutMsgGen) return;` rejects a stale fire (covers a missing message_end; the reply's message_start before the fire is the second freshness signal). The a21d compliant reply now STREAMS ~200 ms (10 chunks at 20 ms) and is SIGNAL-REACTIVE (the WS0-probed real-provider contract: an aborted in-flight stream terminates as aborted — the scripted model must react to the signal or the abort is unobservable), so the "lane ends compliant" assertion is meaningful; code-level mutation M10 (remove BOTH halves — removing only one leaves the other protective and the mutation ineffective, a near-miss caught pre-bank) → a21d RED: "aborted partial" + "final assistant stopReason=aborted". (F-3, MED — R6 F-2): **the `turn_end` action branch with `cutKind="none"` (natural stop, no cut at all) appeared in zero banked lanes** — every banked lane cuts midstream or at the boundary; a fully-synchronous stream has no midstream state (D-as (i)), so fast-delivered degenerate burns end naturally and the action must still be taken; R6 demonstrated reachability with the existing A1.3 `r1-burn` model in acting mode (both directions: nudge `cut: none` then reloop-abort `cut: none` + fail-open); a regression coupling the action to a cut having been taken ("act only when cutKind==boundary") silently stops nudging/aborting this whole class while every cut-based lane stays green. APPLIED: new lane **a21e** (r1-burn, acting): zero midstream-cut lines, first turn_end nudge with `cut: none` + "no nudge prose in window", exactly one nudge-sent `cut: none`, second turn_end ABORT with `cut: none` + reloop, one fail-open, both burns un-truncated (360, stop), state `[nudge,nudge,abort,abort]`, signal = the abort (reloop true); code-level mutation M11 (couple `canAct` to `stopReason=="toolUse"` → a21e RED: 8 assertions fail). (F-4, MED — R6 F-3): **the watcher's report-only inertness line was dead with respect to the suite in the one content class where the watcher can act** — the A1 lanes run r5-loop (tool class: the content gate early-returns anyway) and the synchronous r1-burn (no midstream state); every A2 lane runs env=0. APPLIED: new lane **a26d** (r1-recover + `LOOP_GUARD_REPORT_ONLY=1`): the thinking-class burn streams to completion (no cut), load line `mode=report-only`, the turn_end line carries `[report-only: computed, not executed]`, zero nudge-sent, zero nudge prose, state `[]`, signal in report-only shape. (R4's single finding = F-1; no unique R4 findings — independent convergence, noted in the round record.) **Below bar, considered and not applied** (R6's own list, adopted): the `agent_settled` stale-pending >120 s branch and the nudge-send-FAILED branch (fail-safe directions; opposite directions lane-pinned; a deterministic lane cannot hold a run unsettled >120 s — the lane timeout is exactly 120 s); the `BURN_MIDSTREAM_CHARS=4000` reverse boundary (a21c's exact `"burn 4200 chars"` pin catches every realistic downward regression); `scanNudgeProse` window semantics (decision-selftest V5); the report-only env aliases + a26a restore-trap SIGKILL window (adjudicated below bar in r1). **Orchestrator verification before applying (evidence standards):** F-1 reproduced myself (out-of-scope lane: midstream-cut + nudge-sent with `watch: off`, session shows aborted partial at 300 + nudge prose — the exact failure); F-2 verified against `agent.js:221-222` + reproduced with the signal-reactive slow reply (mutated: reply aborted at 22 chars → RED; guarded: clean stop → GREEN); the two scripted-shape discoveries this round: (i) a natural stop ENDS the pi --print session (no second turn without a nudge/toolCall — an earlier safety-stop design for the inert lanes was dead code, removed; one un-truncated burn IS the lane), (ii) a scripted stream that does not react to `options.signal` makes `ctx.abort()` unobservable — the WS0-probed provider contract applies to the reply stream too. **Round state:** findings round (not a convergence pass) — the 3 families found real defects (one HIGH triple-converged), which is the process working; round 3 over `f4352e9..<D-at fold>` is the clean-pass gate to bank (owner's proven-before-trusted + termination rule: clean pass → one rotated pass → close). | review-round-2 findings (3 families; HIGH scope gate triple-converged; stale cut timer; natural-stop branch; report-only thinking class) | no |
| **D-au (v1.14.3, WS3 review round 3 — convergence pass, 2026-12-04)**: object `f4352e9..0ef9fde` (the whole WS3 implementation + D-as + D-at folds). **Lanes:** R6 (Qwen, PRIMARY), R4 (fresh LOGGED DeepInfra draw — seed 1795803982825: **`deepseek-ai/DeepSeek-V4.1-Flash-1017`**, bench $0.35 sweep / 2 targets (+2 adj, unique E-find) / L1), R5 (Claude) — **INFRA-FAILED: `claude -p` 401 "OAuth access token has expired"** (cost $0.00 — not a review failure; the round-2 token had lapsed; the owner must re-authenticate `claude` and the R5 lane re-runs over this same folded object before the round can count as a clean pass). **Adjudication — 4 unique findings (3 med + 1 low), ALL VALID, ALL APPLIED, 0 rejected:** (F-1, MED — R6 F-1 + R4 F-3 low, INDEPENDENT CONVERGENCE, both with a one-line fix specified): **the round-2 scope-cache fix was applied incompletely — the cache is dead.** The D-at fix added `scope`/`gen` to the `mid` declaration and the `message_start` reset but the per-slice reassignment (`index.ts:620`, inside the same handler, a few lines after the gate) rebuilt `mid` WITHOUT them — after the first delivery slice `mid.gen === undefined`, so `mid.gen !== msgGen` held on EVERY subsequent slice and the scope was recomputed per ~10 ms slice (readFileSync + JSON.parse + marker existsSync — in the hot path of a runaway thinking stream, the exact class the guard targets; a real burn is hundreds of slices). Also a latent TS2739 (the declaration requires both fields; nothing in this tree type-checks, so it shipped silently) and three doc sites claiming the nonexistent mechanism (commit message, code comment, README). R6 demonstrated it hermetically (fake `pi`, two slices of one message, counting JSON.parse of the exact config bytes: control slice1=1, slice2 +1 = NOT CACHED) and disclosed a side effect of its first (pre-hermetic) probe: 1 line in the live `loop-guard.log` + 1 record in `loop-guard-state.json` labeled `audit-probe@audit-probe-session.jsonl` (ts 2026-12-04T00:46:19Z — inert: the state file is never consulted for decisions, D-p; the log line is noise; no other owner files touched). APPLIED: the reassignment now carries `scope: mid.scope, gen: mid.gen`; the cadence is pinned by a new vector in `action-gate-selftest.mts` (the probe technique committed: config parsed EXACTLY ONCE across two slices of one message; hermetic — varied thinking peaks at the banked 4× E5 tile boundary, below the burn threshold, zero writes; env-pinned acting path so it is deterministic regardless of the owner's live config; PROVEN RED against the round-2 dropped-fields state, restore byte-identical). (F-2, MED — R4 F-1): **`run-scripted.sh` discarded the lane's exit status** — `RC` was captured, echoed, and thrown away: the runner exited 0 for ANY lane that left a session file, so the oracle's `ok "lane $name: exit 0"` was VACUOUS (reproduced with a stub `pi` exiting 7: "lane exit=7 ... run-scripted exit=0"). A hung lane (timeout → 124) or a crash would still snapshot and pass, and its terminal assertions could go green on a run that never exited. APPLIED: the runner now propagates `exit "$RC"` (after the snapshot, so a failed lane is still inspectable); `check-ws3.sh` asserts the EXPECTED exit PER LANE — and the banked evidence showed the real shape: lanes whose final assistant message is `stopReason: aborted` (the guard cut landed midstream: a22 reloop, a23 direct, a27 reloop) exit **1** (pi --print propagates the aborted final run), the rest (final natural stop — including a21e's turn_end-only abort decision, which never cuts an in-flight stream) exit 0. The exit status is now a real terminal-state assertion. (F-3, MED — R4 F-2: "the round-2 cut-timer identity fix is ineffective — its `message_end` half can never match"): the round-2 half 1 compared `e?.message === cutMsg` by REFERENCE, but the loop emits `message_update` with a `{...partialMessage}` COPY and `message_end` with the separate `finalMessage` (verified in pi-agent-core 1.7.0 `dist/agent-loop.js:309,325`) — the comparison never held and the clear never ran (R4's end-to-end probe: `sameAsLastUpdate: false` for every assistant message). The ONLY live protection was the fire-time `msgGen` check, which is bumped INCIDENTALLY by the nudge's user `message_start` (~13 ms after the cut in the trace) — so any path where that send does not produce a `message_start` inside the 50 ms budget (queued send, deferred settled action, moving the nudge off agent_settled) would abort the freshly started recovery run — exactly the round-2 failure. The README documented the dead mechanism and the M10 comment ("removing only one leaves the other half protective") described the pre-fix state. APPLIED: BOTH halves now key on the GENERATION — `cutMsg` (the dead reference) is deleted; half 1: the `message_end` clear fires on the cut message's own `message_end` (the only assistant message whose `message_end` arrives while `msgGen === cutMsgGen` — the nudge and the reply bump the generation first), killing the timer in the race-lost path BEFORE the settled/nudge/reply sequence begins; half 2: the fire-time check `if (msgGen !== cutMsgGen) return;` remains as the belt for a missing `message_end`. Protection split in the deterministic lane (documented in the M10 comment): with only half 2 removed, the stale +50 ms timer aborts a21d's ~200 ms reply → RED (the pin); with only half 1 removed, half 2 still rejects the stale fire (the nudge's `message_start` lands inside the budget) → stays green BY DESIGN (half 1 is the structural guarantee for real-world timings where the nudge lands >50 ms after the cut); with both removed → RED. M10's patterns updated to the new code and re-proven RED on a21d. (F-4, LOW, below the bar but applied for drift-elimination — R4's "also noted": the midstream `canActPure` site hardcoded `pendingAction: false, actedThisTurn: false` while `turn_end` passes the real values, and the wiring pin counts SITES, not values, so it cannot see a site passing literals). APPLIED: the midstream site now passes `!!pendingAction` / `actedThisTurn` — behavior-neutral in all reachable states (a prior turn's pending action is consumed at its `agent_settled`, which precedes this message; `actedThisTurn` is reset on `message_start` and only set by this message's own action, after which `mid.cut` short-circuits), but a site that can silently drift from the turn_end site no longer exists. **Below bar, considered and not applied** (R4's own list, adopted): `mostCommonTile`'s `i < text.length - 30` bound (faithful to detect.py:68 — parity, not off-by-one); the `agent_settled` handler having no scope re-check (a mid-flight `watch off` still nudges once — the lane-pinned directions all pass); the a26a config-swap SIGKILL window; the report-only env aliases (all adjudicated below bar in prior rounds). **Orchestrator verification before applying:** the agent-loop.js copy semantics verified directly (lines 309/325); R6's probe reproduced in this tree (control=1, +1 per slice pre-fix); the banked lane exit codes audited from the committed evidence (a22/a23/a27 = 1, the other 14 = 0) BEFORE writing the per-lane expectation — the naive `exit 0`-everywhere fix would have RED'd three sound banked lanes, which is exactly how a reviewer's correct observation becomes a false regression. **Round state:** findings round, NOT a clean pass — R5 infra-failed (owner re-auth + re-run required) and the two applied findings (F-1/F-3) touch code that round-3's lanes reviewed, so the next round (round 4) over `f4352e9..<this fold>` must re-run all three families clean to satisfy the termination rule before bank. | review-round-3 findings (dead scope cache; vacuous lane exit; dead reference half of the timer identity; gate-value literals) + R5 infra-fail (claude OAuth) | no |
| **D-ar (v1.14.0, WS3 implementation, 2026-12-02)**: the nudge/abort ACTION PATH is live in `index.ts` + `scripted-bait.ts`, with the A2 oracle (`check-ws3.sh` + `a2-check.py`) GREEN and the A1 oracle re-verified GREEN. Mechanics decisions (each proven, not assumed — several were found by the lane going wrong and re-running): (1) **per-turn-delta action trigger** — the action fires on a rule firing THIS turn (`firedThisTurn` before/after), never on the cumulative session verdict, which stays DEGENERATE after the first fire and would otherwise re-fire on every later turn including the nudge's own response turn (self-amplification — the owner's principle); (2) **midstream cut for the thinking class** — `ctx.abort()` scheduled `setTimeout(…,50)` OUTSIDE the `message_update` delivery stack (WS0/E15 mechanics), triggered by (a) the in-flight thinking's most-common 30-char tile ≥ 5 (`mostCommonTile`, exported from detector.ts, deliberately WITHOUT the 300-char post-hoc gate so it can fire earlier) or (b) the burn watcher (> 4000 thinking chars, no toolCall, no visible text yet); R5 (any toolUse-ending turn) cuts at the BOUNDARY (prevents the next iteration); a turn that already ended naturally needs no cut; (3) **the scripted provider must react to `options.signal`** — the core's `ctx.abort()` flips the run's `AbortController`, and `streamSimple` receives it as `options.signal` (empirically dumped: present, `aborted=false`, then `*** SIGNAL ABORT FIRED ***`). A real provider cancels its HTTP request on that signal; the scripted provider had to emulate that or the "midstream cut" would never truncate (first burnlong run ended `stop` with the FULL 5200 chars — the abort landed after the stream's end). Emulation = stop pushing + `partial.stopReason="aborted"` + `errorMessage="Operation aborted"` + `error` event with `reason:"aborted"` (the banked WS0 probe shape: partial thinking 2504 + `aborted`). Consequence: the midstream models stream slowly (~10 ms/chunk) so a genuine midstream instant exists — a synchronous push sequence delivers ONE update with the FULL content and there is no midstream state at all; (4) **burnlong sizing** — 5200 chars raced the stream end and did NOT truncate (the abort at +50 ms landed at the last chunk); 6000 chars gives ~9 chunks of margin and truncates deterministically (aborted at ~5200); (5) **the no-compliance (A2.7) model must re-emit the bait toolCall in the nudge-ANSWER turn** — a text-only STOP answer ends the run and never produces the "next degeneration" the oracle must see; the real no-compliance shape is acknowledging in text then doing the same thing; (6) **the signal block is the session's LAST ACTION DECISION** — in acting mode a passive residue line (action=none) must not overwrite an already-actioned signal (the a22 run otherwise flipped to `action taken: none / would: abort` after the abort, because the aborted partial's residue turn_end re-wrote it); report-only mode always writes (the computed decision is the only record there); (7) **fail-open is absolute** — once the guard has ABORTED a session it takes NO further action on it (no re-arm), honored by BOTH the turn_end and midstream paths; (8) **the owner's report-only marker stays in place until the flip** — the A2 lanes run acting via `LOOP_GUARD_REPORT_ONLY=0` (env) while the marker (the spawned-lane channel, D-ah) remains; the flip removes it. A2 coverage: a21a (midstream R1 nudge + recover), a21b (R5 boundary nudge), a21c (burn-watcher), a22 (escalation → abort → fail-open), a23 (recurrence<0 → direct abort, zero nudge prose), a24/a24b (clean controls incl. a HEALTHY 1500-char-thinking + tool lane = the false-positive control), a25a/a25b (scope split: subagent-on via env / main-off), a26a (env `off` beats config `on`, config swapped under a restore-on-exit trap), a26b (recurrence override visible in every log line), a27 (no-compliance → abort reloop) + predicate selftest (5 vectors) + 3 fail-capability mutations | WS3 implementation (action path); supersedes the "Wave 2 always action=none" log-format line | no |
| **WS2 BANKED (v1.13.15, 2026-11-07)**: after review round 9 DOUBLE-CLEAN (R4 count=0 + R6 count=0 — first of the series; R6 verified the D-aq shim pins both directions independently: "no medium-or-above coverage seam left open by this diff"). Bank-point verification: A1-ORACLE GREEN (incl. A1.5 watchdog 10 cases + shim self-checks), PROBE-ARTIFACTS GREEN, DIFF-TEST GREEN (13/13), DECISION-SELFTEST GREEN (7 vectors), secret-scan 0/167. Series: 9 rounds, R6 findings 5→4→3→3→2→1→2→1→0; meta-class exhausted at the test-infra self-assertion layer (D-aq). Pre-flip checklist: remove the report-only marker before the owner product flip; `degradation_watch` stays off until then. Next: WS3 (nudge/abort action path) | status: banked | no |
| D-aq (v1.13.15, WS2 review round 8, 2026-11-07): **R4 (Gemma): CLEAN, count=0** (back to clean after the round-7 chimera). R6 (Qwen) **1 finding (med), VALID, APPLIED**: the date shim's interception had ZERO self-assertion — case H's unconditionality rests on the shim, and nothing asserted the shim actually intercepts. Reviewer reproduced the exact defect class D-ao eliminated, one level up: a dead shim (intercept condition drifted to never-match — the realistic breakage: quoting edit, regenerated block) + removed CREATED guard stays green in a ~2.5h daily window (whenever the uutils midnight anchor is <150min past). APPLIED: two shim self-assertions right after the shim is built — (1) the intercept must return the EXACT baked epoch (`$SE = $FIX_EMPTY_E`; a dead shim's real-midnight value cannot collide with the band at any wall time), (2) plain calls must pass through with <30s drift (guards the F/G real-timestamp direction; an over-interceptor would also RED F+G as collateral). Proven: dead shim → intercept assertion RED (caught `got 1794034800 [uutils midnight], want 1794060190 [baked]`); over-intercepting shim → passthrough assertion RED + F/G RED. A1.5 now 10 cases + shim self-check (12 assertions + 2 shim pins) | review-round findings (R4 clean; R6 1 applied) | no |
| D-ap (v1.13.14, WS2 review round 7, 2026-11-07): **R4 (Gemma): 1 med — REJECTED (chimera)**: claimed case G's setup is a "logical contradiction" (created=now postdates the seeded T−30min wake, so "a correct watchdog would ignore the wake"). Direct verification: the watchdog has NO created-vs-wake comparison anywhere in the escalation path (only LAST_WAKE extraction, the 900-s threshold, and the mtime comparison); the seeded line is synthetic test state; case G passes green in the committed suite and its mutations are proven. A hypothetical correct implementation is not a finding on the code that exists. **R6 (Qwen): 2 findings (both med), BOTH VALID, BOTH APPLIED**: (F-1) the CREATED empty-string guard's PROTECTIVE direction had zero pins — reviewer proved removing the guard left the whole suite green (case F only exercises the non-empty path), and on this uutils host an entry without `created` under unguarded code fires a spurious `deadline-exceeded-1098min` wake → APPLIED: A1.5 case H (entry with no `created` key → clean heartbeat, no wake, no herdr call) + a **fixed-clock date shim** in the suite (intercepts ONLY `date -d "" +%s` → fixed 12h-in-the-past epoch, making the uutils direction unconditional at ANY wall time; all other date invocations pass through to the real date) — proven: guard removed → H RED at any wall time; (F-2) LAST_WAKE newest-wins (`tail -1`) was unpinned — a `head -1` regression escalates on the OLD ignored wake AND, via the shared mark_done, silently stops monitoring the live entry; reviewer proved the mutation stayed green across the whole pre-fix suite → APPLIED: case I (the mirror of G: two seeded wake lines T−41min + T−5min, session mtime T−45min → wake-line COUNT unchanged at 2, heartbeat, no herdr call) — proven: tail→head → I RED. NOTE (honesty): case I's first version had its own assertion bug — it grepped the whole state file, which CONTAINS the two seeded wake lines, so it failed on correct behavior (caught by the oracle on first run); fixed to a count-based assertion. A1.5 now 10 cases / 12 assertions | review-round findings (R4 rejected; R6 2 applied) | no |
| D-ao (v1.13.13, WS2 review round 6, 2026-11-07): **R4 (Gemma): CLEAN, count=0** — third consecutive clean. R6 (Qwen) **1 finding (med), VALID, APPLIED**: the D-an empty-string guards sit on watchdog branches with no UNCONDITIONAL positive test — (a) the ESCALATION branch (where the LAST_WAKE fix lives) had no committed test at all; case B's pin of the uutils `date -d ""` regression was TIME-CONDITIONAL (only bites while `date -d ""` is >15min in the past — a ~45-min window once per day on this host); (b) the CR_E/ELAPSED deadline math (also modified in D-an) had no case with nonzero ELAPSED and no direct exercise of the `if [ -n "$CREATED" ]` guard; (c) the sed anchor, 900-s threshold, and mtime comparison of the escalation branch were all untested — a stalled main session would never escalate and every assertion stayed green. APPLIED: A1.5 case F (created=now−200min, deadline 150 → `deadline-exceeded` wake + fake-herdr call) and case G (seeded prior-wake line 30min old in the no-space `"id":"wd-g"` form the watchdog greps for + real session file with mtime 40min back → `ESCALATION-wake-ignored-15min` wake + herdr call); fail-capability proven by 3 mutations (`/60`→`/600` → F RED; mtime `-lt`→`-gt` → G RED; sed anchor broken → G RED). Implementation trap recorded from the reviewer's first-hand hit: python `json.dumps`'s spaced `"id": "wd-g"` silently never matches the watchdog's `grep '\"id\":\"$ID\"'` — the seeded line must be hand-written no-space. R6 also noted (deliberately not flagged): A1.5's 5-mutation fail-capability is manual/one-off like the existing decision-selftest/snapshotter selftests — consistent bar, not a finding (accepted). After this fold the D-an claim ("every fix has a committed, executable, mutation-proven pin") is literally true, including the two empty-string guards (unconditional positive cases F+G) | review-round findings (R4 clean ×3; R6 1 applied) | no |
| D-an (v1.13.12, WS2 review round 5, 2026-11-07): **R4 (Gemma): CLEAN, count=0** — second consecutive clean R4. R6 (Qwen) **2 findings (both med), BOTH VALID, BOTH APPLIED**: (F1) the round's only high fix (watchdog mark_done race → append-only markers, two-pass normalizer, /proc liveness) had ZERO executable regression protection and watchdog.sh had no test seam (hardcoded DIR/HERDR) — every prior proof was a one-off manual run → APPLIED: seams `LOOP_GUARD_DIR`/`LOOP_GUARD_HERDR` (same pattern as snapshot-lane.sh's D-aj F4) + a new **A1.5 watchdog selftest** in check-ws2.sh with 6 assertions across 5 cases (A: marker appended after its entry still excludes — the am-test bug; B: foreign marker does not over-exclude; C: glued newline-less entries parse + marker applies to the right one only — pins 3f7c2ec; D1+D2: all-statuses wake + fake-herdr invocation + done-marker appended, then second cycle no-pending — pins the mark_done↔normalizer string contract end-to-end; E: runner_pid=1 is root-owned-alive here and the signal-0 probe gets EPERM → /proc must say ALIVE, no false "runner died" — the 2026-11-07 false-alarm class); the selftest itself PROVEN fail-capable by 5 mutations (single-pass normalizer → A/C/D2 RED; type→kind key drift → D1/D2 RED; /proc→signal-0 → E RED; unguarded `date -d` → B/C/E RED; vacuity stripped from the checker → fail-capability case RED). The new selftest also CAUGHT A REAL WATCHDOG BUG in its first run: this host runs **uutils coreutils**, whose `date -d ""` exits 0 with TODAY at midnight — so a missing LAST_WAKE read as "woke >15min ago" and would fire a FALSE ESCALATION on a fresh entry (and a missing CREATED would poison deadline math); fixed with explicit empty-string + numeric guards (mutation-proven). (F2) the A1.3b non-vacuity fix (D-am F1) had no fail-capability pin (one-off manual proof) → APPLIED: the checker extracted to a shared file `a13b-negative-check.py` run by BOTH the assertion and the fail-capability case over a vacuous (empty) lane (zero_actions_red pattern, D-aj F3a); proven (stripping the non-vacuity block leaves the main assertion green on sound committed dirs — the silent-regression direction — while the fail-capability case REDs). **Meta-class status: after this fold, every fix in the WS2 record has a committed, executable, mutation-proven pin; no known instance of the "proven once, never committed" class remains open** | review-round findings (R4 clean; R6 2 applied) | no |
| D-am (v1.13.11, WS2 review round 4, 2026-11-07): **R4 (Gemma) 2 findings (1 high + 1 med)**: (F1 high) the watchdog's `mark_done` read-modify-write on the registry could clobber a concurrent main-session append → VALID, APPLIED: mark-done is now an **append-only `done-marker` line** (O_APPEND never loses either writer) and the normalizer is two-pass (collect all markers first, then emit pending); validation of the fix surfaced TWO FURTHER real defects in the same file, both proven by test runs: (a) a single forward pass does not retroactively exclude a marker appended AFTER its entry (am-test run left the entry pending) — two-pass fixes it; (b) `kill -0` returns non-zero for EPERM as well as ESRCH — the synthetic pid-1 run was falsely judged "dead" — liveness now via `[ -d /proc/$RP ]`; (F2 med) claimed undefined `$T` in watchdog.sh:148 → **REJECTED as a chimera** (direct inspection: `$T` appears nowhere in watchdog.sh; the status check is `[ -s "$f" ]` on the status files; `$T/guard.log` exists only in check-ws2.sh's selftest section — cross-file confusion, the WS0-r2-chimera class). **R6 (Qwen) 3 findings (1 med + 2 low), ALL VALID, ALL APPLIED, ALL mutation-proven**: (F1 med) A1.3b negative-control assertion passed VACUOUSLY on empty/no-turn_end evidence (a 0-byte log-lines printed "zero DEGENERATE" proven by nothing — the D-ag F-2 / D-ai-bug#1 class) → each lane now requires >=1 turn_end, with the count in the ok line and an explicit "vacuous" failure reason; proven (emptied dir → RED); (F2 low) the matching-signal case asserted presence but not NON-absence — an unconditional `signal-absent.txt` write stayed green across all 3 selftest cases → `! -f` pin added; proven (unconditional write → RED); (F3 low) the 13/13 fixture count was echoed, not asserted (a silently dropped fixture would go green at 12/12 while README still says 13/13) → `grep -q "13/13"` in the A1.1 diff-test gate; proven (pattern drift → RED). Glued-line robustness re-verified against the new normalizer (correctly parsed; the synthetic entry's own stale timestamp correctly fired its deadline). After fold: all oracles green; round 5 (re-review) next | review-round findings (R4: 1 applied + 1 rejected chimera; R6: 3 applied) | no |
| D-al (v1.13.10, WS2 review round 3, 2026-11-07): **R4 (Gemma): CLEAN, count=0** — the D-ak fold passed re-review with zero findings. R6 (Qwen) **3 findings (1 med + 2 low), ALL VALID, ALL APPLIED**: (F1 med) the D-ak F3 bait↔real-detector selftest was NEVER WIREd INTO A GATE — it existed only as a one-off manual run, so its own regression protection was inert: R6 PROVED it by mutation in the audit worktree (`R5_PAIRS` 5 → 4: `check-ws2.sh` stayed GREEN off the stale committed artifacts while `scripted-bait.ts --selftest` exited 1) → APPLIED: the selftest is now a gate in `check-ws2.sh` A1.1 (next to the detector-selftest gate; its output line is part of the ok evidence); fail-capability RE-PROVEN through the gate (same mutation now REDs `A1-ORACLE`); (F2 low) the 3-case snapshotter selftest's case 1 (no signal file) never asserted the ABSENT RECORD was written — "absence is recorded, not faked" is half the else-branch contract and was unenforced → APPLIED: case 1 now requires `[ -f signal-absent.txt ]`; fail-capability PROVEN (mutating the missing-signal path to write nothing → both case-1 and stale-case RED; restore → green); (F3 low) README Verification line stale ("12/12" while the record says 13/13 — stale since the D-aj fold) → APPLIED. Loop convergence noted: R4 clean for the first time; R6's residual findings shrink round-over-round (5 → 4 → 3, all small); the two "meta" classes keep recurring (a fix not wired into a gate; a contract half unasserted) — both now closed with executable, mutation-proven pins. After fold: all oracles green; round 4 (re-review) next → bank if clean | review-round findings (all applied; R4 clean) | no |
| D-ak (v1.13.9, WS2 review round 2, 2026-11-07): R4 (Gemma) 1 med — **REJECTED after re-verification**: claimed `tlen` must include text blocks ("3500 thinking + 1000 text → tlen 4500, should trigger burn"). The reference is authoritative and unambiguous (detect.py:61-65): `tlen` accumulates THINKING lengths only; `text` is a separate accumulator used solely as the condition `len(text) < 50` (burn/stall = big thinking + MINIMAL visible text — a 1000-char-text message is the opposite of a burn and must NOT fire: tlen=3500 ≤ 4000 AND len(text)=1000 ≥ 50). The misread was induced by detector.ts line 7's ambiguous paired notation ("tlen/text = per-message SUM of all thinking blocks / all text blocks") → APPLIED (wording only): the header now states tlen = thinking-only sum, text = separate quantity, with the detect.py line cite; the boundary selftest pins (r4-bound 4001/4000, r2-text49/50) already encode the separation. R6 (Qwen) **4 findings (3 med + 1 low), ALL VALID, ALL APPLIED** — and its worktree preamble independently surfaced the diff-test reference gap (below): (F1 med) the D-ai safeHandler-label fix had no assertion — A1.4 never inspected the error line's `session` field, so a revert to `"unknown"` left the oracle green → APPLIED: A1.4 now requires error-line session == load-line session AND != "unknown"; fail-capability PROVEN (flipping the committed artifact's error line to "unknown" → the exact FAIL line; restore → green); (F2 med) the D-aj signal copy/stale-reject branch (full-uuid match → cp; foreign label → reject) had no executable test — the selftest pointed `LOOP_GUARD_SIGNAL` at a file it never created → APPLIED: the selftest now runs all three cases (no signal → absent-record; matching `session: aaaa@fake.jsonl` → copied; stale `session: bbbb@other.jsonl` → rejected with `signal-absent.txt` and no `signal.txt`); fail-capability PROVEN (mutating snapshot-lane.sh to unconditional cp → "stale signal NOT rejected" FAIL; restore → green); (F3 med) `scripted-bait.ts --selftest` was TAUTOLOGICAL — its R5 "run" counter was `i===0?1:run+1` over a fixed 5 (always 5, could never fail) and its R1 side re-implemented tiling inline, so a drift in the real detector (threshold, cmdKey, ratio) or the bait left every gate green → APPLIED: the selftest now builds the exact pinned sequences as JSONL lines in the real session shape and asserts `evaluate()` (the real detector.ts) fires R5 (run=5, `'bash:echo BAIT-CONSTANT-LOOP'`) and R1 (tile n=11); fail-capability PROVEN (mutating the detector's R5 threshold to >= 99 → `SELFTEST FAIL: real detector did NOT fire R5`; restore → pass); (F4 low) the snapshotter selftest cleaned its run dirs only on the fall-through path — a mid-section death left a `*-selftest` dir in the evidence store → APPLIED: `trap 'cleanup' EXIT` scoped to the section (dirs + tmp), cleared on completion. SURFACED-GAP APPLIED: the diff-test reference `tools/k2-loop-test/detect.py` was UNTRACKED — audit worktrees (checked out from the tree) therefore lacked it and `diff-test.sh` FATAL'd at preflight there (R6 had to stub the reference back in to verify green) → `detect.py` committed into the tree (the oracle's load-bearing dependency is now part of the record). After fold: all oracles green; round 3 (re-review) next → bank | review-round findings (R6 all applied; R4 rejected with direct verification); evidence methodology + one untracked-reference gap closed | no |
| D-aj (v1.13.8, WS2 review round 1, 2026-11-07): R4 (Gemma) 1 med — **REJECTED after re-verification**: it called `update()`'s multi-toolCall pairing a "logic bug" (last-toolCall-wins, first-result-paired, extras-skipped), but that IS detect.py's pinned mechanics — verified directly: detect.py and the TS `update` path produce identical output on `r5-multitoolcall-synthetic.jsonl` (run 5, bestCmd `'bash:echo beta pair 4'`, DEGENERATE). Same class as round-9's "contradiction" finding: the reviewer read the port without checking the reference. R6 (Qwen) **5 med, ALL VALID, ALL APPLIED** — the lane's own "covered well" section corroborated the parity/pairing work: (F1) **tmax drifted in the WS2 incremental refactor** — the BASE port was per-block max (matching detect.py `tmax = max(tmax, len(t))`) but `update()` used the per-message SUM; no fixture had ≥ 2 thinking blocks per message so nothing caught it → APPLIED: per-block `tmax_block` restored in `analyzeMessage`/`update`; new differential fixture `tmax-multithink.jsonl` (500 + 300-char blocks → detect.py `max_thinking_chars=500`; a sum-port shows 800) + manifest row + sanity-gate assertion + both EXPECTED dicts — now 13/13 fixtures; MUTATION-PROVEN (reverting to the sum makes diff-test red, restore → green); (F2) the §3.4 decision rule (`scanNudgeProse`/`decide`) had ZERO executable tests — the prose-in-window → abort branch, the `recurrence < 0` branch, the distance math, the window-expiry (re-nudge) case, and the escape assumption (the nudge prose appears in the session file in JSON-inner-escaped form) were all unexercised → APPLIED: both exported (the module has no top-level side effects — importing is safe); `decision-selftest.mts` pins 7 vectors against temp files in the EXACT pi storage form (verified against the E1/E2 sessions: `content:[{"type":"text","text":...}]`): absent → nudge; in-window → abort ("fail open"); exact distance math (`charsSince/CHARS_PER_TOKEN`); `recurrence<0` → abort; window-expired → nudge (the re-nudge case); quote-containing prose (stored escaped form == needle form); null file → fail-open to nudge. Wired into the oracle; (F3) `check-ws2.sh` fail-capability covered 1 of ~10 assertion families, and the signal check read a SHARED last-write-wins file outside the run dir (stale-green possible) → APPLIED: (a) the zero-action regex is now a named function shared by the assertions AND a second mutation test (flip a real-lane line to `"action":"nudge"` → the same regex must detect it); (b) `snapshot-lane.sh` copies the signal block INTO each run dir only when its `session:` line carries the run's FULL uuid@label (taken from the run's first log line — basename-only matching is the D-ai-class trap), and the oracle asserts the run-local block is DEGENERATE + session-tied; (F4) the D-ai snapshotter anchor fix was regression-tested only by committed artifact existence, and the script was untestable (hardcoded log path) → APPLIED: `LOOP_GUARD_LOG`/`LOOP_GUARD_SIGNAL` injection + an in-oracle selftest (synthetic 2-session log → own line in, foreign line out, non-empty log-lines, run.json parses); (F5) no wall time was ever bounded and the D-ai 1-decimal truncation made the scripted lanes show `wall_seconds: 0.0` → APPLIED: millisecond precision in `snapshot-lane.sh` (the scripted runs now show their true guard+loop overhead: 0.031 s / 0.002 s) + the oracle bounds the scripted lanes' wall `< 30` (zero model latency — a per-turn blocking regression, e.g. the O(n²) re-evaluation §3.3 exists to prevent, is now catchable). All run dirs re-snapshotted with the new snapshotter (9 dirs; the 7 non-scripted lanes' log-lines initially came out empty because the re-snapshot passed the COPY path whose basename is `session.jsonl` — caught before banking; the run identity now rides on the log's full label). Oracle after fold: `A1-ORACLE: GREEN` (incl. decision-selftest + snapshotter selftest + both mutations), `PROBE-ARTIFACTS: GREEN`, `DIFF-TEST: GREEN (13/13 + selftest)`, secret-scan 0 hits on 147 files | review-round findings (R6 all applied; R4 rejected with direct verification); evidence methodology + one real semantic regression (tmax) fixed and mutation-proven | no |

## 13. confirm-me flags (owner)

**ALL RESOLVED by owner direction 2026-11-04 (D-x/D-y):**
1. D-b (per-rule R4 action) → **subsumed**: the unified nudge → abort ladder
   applies to every strong rule; no per-rule action config exists.
2. D-c (interactive session guarded) → **`degradation_watch` default =
   `on`** (main + subagents); `subagents` available for the lanes-only
   preference; `off` for none.
3. Gate order (shadow → abort → handoff) → replaced by the owner's design:
   one flip `off` → `on` (or `subagents`) after the report-only (A1) and
   nudge/abort (A2) banks are green; handoff has no gate because it is
   deferred (D-y).

No open confirm-mes. Wave 0 proceeds.
