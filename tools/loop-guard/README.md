# loop-guard — runbook

In-harness degradation guard for pi. Plan of record:
`~/projects/pi/plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md`.

**Current state (Wave 2 banked, 2026-11-07): report-only wiring.** The guard
detects, computes the would-be decision, and logs. It does NOT act (no cut,
no nudge, no abort) — the action path lands in WS3. Shipped config is
`degradation_watch: "off"`; the owner's flip to `on`/`subagents` is the
single enablement gate after A1+A2 are green.

## What it detects (pure module: `detector.ts`, behavior-identical port of
`tools/k2-loop-test/detect.py`; differential-tested)

| rule | shape | action class |
|---|---|---|
| R1 | verbatim attractor: most frequent non-overlapping 30-char tile in one thinking block (>300 chars) ≥ 5× | strong |
| R2 | thinking stall: > 8000 chars, no tool call, visible text < 50 | strong |
| R4 | thinking burn: stopReason=length, thinking > 4000 chars, text < 50 | strong (promoted over detect.py — D-b) |
| R5 | action loop: run ≥ 5 of (near-identical command-key, byte-identical result) pairs | strong |
| R3 | aborted thinking-only turn | report-only, never action-triggers |

Verdict: DEGENERATE = R1 ∨ R2 ∨ R4 ∨ R5.

## Files

- `~/.pi/agent/extensions/loop-guard/index.ts` — the extension (wiring).
- `~/.pi/agent/extensions/loop-guard/detector.ts` — SYMLINK to
  `~/projects/pi/tools/loop-guard/detector.ts` (repo record of truth, D-ab).
- `~/.pi/agent/extensions/loop-guard/config.json` — the 3-key product config.
- `~/.pi/agent/extensions/loop-guard/loop-guard.log` — append-only JSONL log.
- `~/projects/pi/tools/k2-loop-test/loop-guard-signal.txt` — last-action block.
- Lane load: `~/.pi/agent/extensions/pi-interactive-subagents/config.json`
  `subagentExtensions` includes the loop-guard path (E11 — lanes start with
  `--no-extensions`, so this line is how they get the guard).

## Configuration

Exactly 3 keys. Precedence: in-session (`/degradation`) > env > config file >
built-in default. The file is re-read on every `turn_end` (no cached config),
so an edit applies from the session's next turn.

| key | values | default (built-in) | meaning |
|---|---|---|---|
| `degradation_watch` | `on` \| `subagents` \| `off` | `on` | `on` = main + subagents; `subagents` = subagent instances only (main runs with the guard off); `off` = nowhere |
| `degradation_nudge_recurrence` | integer tokens | `20000` | re-nudge window. `< 0` = no nudge at all (every degradation goes straight to the abort behavior) |
| `degradation_nudge_prompt` | prose | `You seem to be caught in a loop. Reassess your task and methodology to pursue it directly.` | exact text sent as a user message on nudge (WS3); also the derived-state scan needle |

Env overrides (CLI level — pi parses arguments before extensions load, so
these are the honest CLI overrides): `DEGRADATION_WATCH`,
`DEGRADATION_NUDGE_RECURRENCE`, `DEGRADATION_NUDGE_PROMPT`.

In-session: `/degradation status` · `/degradation watch on|subagents|off` ·
`/degradation nudge-recurrence N` · `/degradation nudge-prompt "..."` — each
accepts a trailing `persist` to write config.json (otherwise runtime-scoped).

## Derived state (no stored nudge budget)

On a DEGENERATE verdict the guard scans the LAST `degradation_nudge_recurrence`
tokens of the session history (the session FILE — the conversation history is
the state) for an EXACT copy of the configured nudge prose:

- absent → would-be action: **nudge** (cut + prose, WS3)
- present → would-be action: **abort** (cut + loud, fail open, no second nudge)
- `recurrence < 0` → always **abort**

Token distances are **approximate** (4 chars/token, 2× scan margin). The
window is a rate limit, not a security boundary — the escape hatch is that the
prose is user-configurable.

## Test hooks (not product config)

- `LOOP_GUARD_REPORT_ONLY=1` — report-only stage: in scope, log + signal,
  zero actions. Also accepts the marker file
  `~/.pi/agent/extensions/loop-guard/report-only` — REQUIRED CHANNEL for
  spawned subagent lanes, because lane env is the multiplexer pane env +
  spawner prefix, NOT the spawning session's env (empirical:
  `probe/e-lane/env-full-dump.txt`).
- `LOOP_GUARD_SELF_BREAK=1` (or marker `self-break`) — A1.4 kill-test: the
  detector "build" is broken on purpose; the handler must log the error and
  the lane must complete normally (fail-open proof).

## Log format (`loop-guard.log`, one JSON line per event)

`{ts, pi_version, watch, session, event, verdict, rules, stats, action,
nudge_distance_tokens, detail}` — `rules` maps each FIRED rule id to its
trigger detail (unfired omitted); `stats` = numbers (disjoint from rules);
`action` ∈ {none, nudge, abort} — **Wave 2 always `none`**; `detail` = one
human line naming what fired ("" when CLEAN). `event` ∈ {load, turn_end,
error}. Out-of-scope instances log NOTHING.

## Verification

- `bash tools/loop-guard/diff-test.sh` — differential vs detect.py
  (13/13 fixtures + selftest, incl. the §3.3 parity selftest:
  `stateResult(fold(lines)) === evaluate(lines)` on every fixture).
- `bash tools/loop-guard/check-ws2.sh` — the A1 oracle (report-only lanes,
  bait, kill-test, fail-capable, no `/dev/fd` dependency).

## Rollback

Remove `~/.pi/agent/extensions/loop-guard/` (or set `degradation_watch:
"off"`), and drop the `subagentExtensions` line from the
pi-interactive-subagents config. No other system depends on it.
