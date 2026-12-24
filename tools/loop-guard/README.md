# loop-guard — runbook

In-harness degradation guard for pi. Plan of record:
`~/projects/pi/plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md`.

**Current state (WS3 action path implemented, review round 2 folded, pending
bank): the guard acts.** On a per-turn degeneration it CUTS (midstream for the
thinking class, turn boundary for R5) and executes the §3.4 decision: nudge
(prose sent from the aborted run's `agent_settled`) or abort (reloop → fail
open and loudly). The guard is scoped like every other handler (out-of-scope
instances are inert on ALL paths, midstream included) and its cut timer is
identity-guarded (a cut only ever aborts the run it was scheduled for). Both
oracles are green: A1 (report-only, banked) + A2 (acting, 17 lanes incl.
review-round-2 lanes). The owner's `report-only` marker is still in place (the
test channel); the flip to acting removes it. Shipped config is
`degradation_watch: "off"`; the owner's flip to `on`/`subagents` is the single
enablement gate.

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
- `~/.pi/agent/extensions/loop-guard/config.json` — the 4-key product config.
- `~/.pi/agent/extensions/loop-guard/loop-guard.log` — append-only JSONL log.
- `~/projects/pi/tools/k2-loop-test/loop-guard-signal.txt` — last-action block.
- Lane load: `~/.pi/agent/extensions/pi-interactive-subagents/config.json`
  `subagentExtensions` includes the loop-guard path (E11 — lanes start with
  `--no-extensions`, so this line is how they get the guard).

## Configuration

Exactly 4 keys. Precedence: in-session (`/degradation`) > env > config file >
built-in default. The file is re-read on every `turn_end` (no cached config),
so an edit applies from the session's next turn.

| key | values | default (built-in) | meaning |
|---|---|---|---|
| `degradation_watch` | `on` \| `subagents` \| `off` | `on` | `on` = main + subagents; `subagents` = subagent instances only (main runs with the guard off); `off` = nowhere |
| `degradation_nudge_recurrence` | integer tokens | `20000` | re-nudge window. `< 0` = no nudge at all (every degradation goes straight to the abort behavior) |
| `degradation_nudge_prompt` | prose | `You seem to be caught in a loop. Reassess your task and methodology to pursue it directly.` | exact text sent as a user message on nudge (WS3); also the derived-state scan needle |
| `degradation_burn_chars` | integer chars | `24576` | midstream burn-watcher threshold — an R4 cut fires when in-flight thinking exceeds it with no toolCall and no visible text yet — config-driven since the Dec-11 FIX A; post-hoc R4 keeps the detect.py 4,000 reference |

Env overrides (CLI level — pi parses arguments before extensions load, so
these are the honest CLI overrides): `DEGRADATION_WATCH`,
`DEGRADATION_NUDGE_RECURRENCE`, `DEGRADATION_NUDGE_PROMPT`, `DEGRADATION_BURN_CHARS`.

In-session: `/degradation status` · `/degradation watch on|subagents|off` ·
`/degradation nudge-recurrence N` · `/degradation burn-chars N` · `/degradation nudge-prompt "..."` — each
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

## Action path (WS3)

The action trigger is the PER-TURN DELTA (a rule firing on this turn), never
the cumulative session verdict — acting on residue would re-fire on every
later turn, including the nudge's own response turn (self-amplification).
R1/R2/R4/R5 action-trigger; R3 never does (including the guard's own aborted
turns).

- **Scope.** The midstream watcher gates on the effective scope exactly like
  `session_start`/`turn_end` (computed once per message and cached in
  `mid.gen`, so the config is read once per message, not per ~10 ms delivery
  slice — the cadence is pinned by the scope-cache vector in
  `action-gate-selftest.mts`): out-of-scope instances are inert on EVERY
  path — no cut, no nudge, no log lines — and the report-only stage is inert
  too (zero actions). (Review round 2, the triple-converged finding: the
  watcher originally acted on sessions the owner never enabled. Review round
  3: the round-2 cache was dead — the per-slice reassignment dropped the
  `scope`/`gen` fields — and the watcher recomputed the scope on every slice
  of a runaway thinking stream; the one-line carry is now pinned.)
- **Cut.** Thinking class: MIDSTREAM — `ctx.abort()` scheduled outside the
  `message_update` delivery stack when (a) the in-flight thinking's most
  common 30-char tile reaches ≥ 5 (E5: legit peaked at 4×) or (b) thinking
  passes `cfg.burn_chars` chars — default 24,576, config-driven via
  `degradation_burn_chars`, well above the E15 legit peak of 3,265 — with no
  toolCall and no visible text yet. R5 (any toolUse-ending turn): boundary — the abort prevents
  the next iteration from starting. A turn that already ended naturally needs
  no cut; the session is idle at `agent_settled` — and the action still
  happens (the `cut: none` branch, both directions pinned by A2.1e).
  The midstream abort is a +50 ms timer guarded by the message's
  GENERATION (review round 2; round 3, R4 F-2 — the round-2 reference
  comparison was dead: the loop emits `message_update` with a
  `{...partialMessage}` COPY and `message_end` with the separate
  `finalMessage`, so `e.message === cutMsg` never held): it only aborts the
  run it was scheduled for — if the cut loses the race (the turn ends
  naturally first), the timer is cleared on the cut message's own
  `message_end` (the only assistant message whose `message_end` arrives while
  the generation is still the cut's — the nudge and the reply bump it
  first), plus a fire-time generation check as the belt for a missing
  `message_end`, because an unguarded timer would abort the nudge reply's
  run, silently killing the recovery the guard just owed (pinned by A2.1d,
  whose compliant reply streams ~200 ms signal-reactive).
- **Nudge.** The configured prose, VERBATIM (no `expandPromptTemplates` —
  prose, not a command), sent from the aborted run's `agent_settled` handler
  — the verified send point (E17: a `turn_end`-boundary send is silently
dropped; banked negative control).
- **Abort (reloop).** Nudge prose already in the `recurrence` window → cut +
  loud, no second nudge. **Fail open and loudly**: after an abort the guard
takes NO further action on the session (no re-arm) — the human decides the
  next step.
- **`recurrence < 0`** → every degeneration goes straight to the abort
  behavior (no nudge at all).
- Post-mortem action records append to `~/.pi/agent/extensions/loop-guard/loop-guard-state.json` —
  NEVER consulted for decisions (D-p).

## Test hooks (not product config)

- `LOOP_GUARD_REPORT_ONLY=1` — report-only stage: in scope, log + signal,
  zero actions. `=0` forces acting (the A2 lanes use this while the marker
  stays in place). Aliases: `1/on/true` and `0/off/false`. Also accepts the marker file
  `~/.pi/agent/extensions/loop-guard/report-only` — REQUIRED CHANNEL for
  spawned subagent lanes, because lane env is the multiplexer pane env +
  spawner prefix, NOT the spawning session's env (empirical:
  `probe/e-lane/env-full-dump.txt`).
- `LOOP_GUARD_SELF_BREAK=1` (or marker `self-break`) — A1.4 kill-test: the
  detector "build" is broken on purpose; the handler must log the error and
  the lane must complete normally (fail-open proof).
- `LOOP_GUARD_SIGNAL=<path>` / `LOOP_GUARD_STATE=<path>` — where the run's
  signal block / post-mortem records are written (test hooks: the A2 oracle
  points both at its own tree so a review-worktree run never touches the
  owner's live extension dir; the run-local evidence is the per-run slice
  copied into the run dir).

## Log format (`loop-guard.log`, one JSON line per event)

`{ts, pi_version, watch, recurrence, session, event, verdict, rules, stats,
action, nudge_distance_tokens, detail}` — `rules` maps each FIRED rule id to
its trigger detail (unfired omitted); `stats` = numbers (disjoint from
rules); `action` ∈ {none, nudge, abort}; `detail` = one human line naming
what fired ("" when CLEAN). `event` ∈ {load, turn_end, midstream-cut,
nudge-sent, fail-open, error}. Out-of-scope instances log NOTHING.

The signal block (`loop-guard-signal.txt`) is the session's LAST ACTION
DECISION: in acting mode, passive residue lines (action=none) do not
overwrite an action signal; report-only mode always writes (the computed
decision is the only record there).

## Verification

- `bash tools/loop-guard/diff-test.sh` — differential vs detect.py
  (13/13 fixtures + selftest, incl. the §3.3 parity selftest:
  `stateResult(fold(lines)) === evaluate(lines)` on every fixture).
- `bash tools/loop-guard/check-ws2.sh` — the A1 oracle (report-only lanes,
  bait, kill-test, fail-capable, no `/dev/fd` dependency).
- `bash tools/loop-guard/check-ws3.sh` — the A2 oracle: runs the full acting
  lane set itself (17 deterministic scripted-model lanes; A2.1 nudge +
  recover, A2.1c burn-watcher, A2.1d the cut that LOSES the race (the nudge
  must not depend on truncation; the compliant reply streams ~200 ms so a
  stale-timer regression aborts it), A2.1e the natural-stop action branch
  (no cut at all — both directions: nudge then reloop-abort), A2.2
  escalation, A2.3 no-nudge, A2.4/4b clean controls incl. a healthy
  thinking+tool lane, A2.4c the 5-tile / 150-char (n=4) E5 midstream boundary (4× must NOT
  cut), A2.5 scope split, A2.6 env override, A2.6c the scope gate on the
  THINKING class (watch=off: zero log lines, burn un-truncated, no nudge),
  A2.6d the report-only inertness on the THINKING class (burn streams to
  completion, computed decision logged, zero actions), A2.7 no-compliance)
  and asserts cut observables, the midstream R1 x5 threshold pin, nudge
  prose VERBATIM in the session after the aborted partial, exactly-one-nudge,
  fail-open, zero-actions-on-clean, the per-run post-mortem state sequences
  (clean lanes append NOTHING), signal semantics, and the lane's REAL exit
  status per lane (review round 3, R4 F-1: the runner used to exit 0 for any
  lane that left a session file, making the "exit 0" assertion vacuous — a
  hung lane (timeout → 124) or a crash would still snapshot and pass; now
  lanes whose final assistant message is stopReason=aborted — a22/a23/a27 —
  must exit 1, the rest 0), four selftests (predicate 5 vectors; bait
  <->real-detector incl. the n=4 post-hoc CLEAN boundary; decision rule 7 vectors;
  action-gate 6 vectors + the scope-cache cadence pin — the config parsed
  exactly once across two delivery slices of one message, the regression
  test for the round-3 dead-cache fix + wiring pin), and its own
  fail-capability (11 mutations go RED — 8 artifact-level + 3 CODE-level:
  mutate `index.ts`, re-run the lane, expect RED, restore byte-identical).
- `node --experimental-strip-types tools/loop-guard/predicate-selftest.mts`
  — the dual-signal subagent predicate (D-ag F-4): env-only → signal A;
  absolute-path-only → signal B; neither → off; plus the unresolved-`~`
  trap and the precedence pin.
- `node --experimental-strip-types tools/loop-guard/action-gate-selftest.mts`
  — the exported pure action gate (the fail-open/no-re-arm direction + the
  no-double-action conditions): 6 vectors + a wiring pin that both guard
  sites in index.ts route through the predicate. The fail-open direction has
  no lane shape that can exercise it (an abort ends the run), so the vectors
  are the test. Also the SCOPE-CACHE CADENCE pin (review round 3): drives
  the registered handlers through a fake `pi` and counts config parses —
  exactly once across two delivery slices of one message (hermetic: no rule
  fires, zero writes; proven RED against the round-2 dropped-fields state).

## Owner enablement (the flip)

1. Remove the report-only test marker:
   `rm ~/.pi/agent/extensions/loop-guard/report-only`
   (confirm no `self-break` marker exists).
2. Flip the watch: `/degradation watch on persist` (or `subagents`) — or set
   `degradation_watch` in `config.json`, or `DEGRADATION_WATCH=on` in the
   lane env. Verify with `/degradation status` (shows `mode=acting`).
3. Watch the log for the first hour:
   `tail -f ~/.pi/agent/extensions/loop-guard/loop-guard.log`.

## Rollback

Immediate: `/degradation watch off persist` (or `degradation_watch: "off"`
in config.json) — the guard goes out of scope everywhere, zero work per turn.
Full: remove `~/.pi/agent/extensions/loop-guard/` and drop the
`subagentExtensions` line from the pi-interactive-subagents config. No other
system depends on it. The watchdog (E9) remains as the independent backstop
in either case.
