# Implementation loop state — loop-guard

Opened: 2026-11-05, per owner direction "Enter implementation loop as documented
in memory" (process standards: 02-planning-and-implementation-loop.md — workstreams
+ waves, written briefs, banking = review-clean + oracle green + named commit,
round = audit → adjudicate → apply → re-audit until clean → oracle; fold gets
next-round verification as adversarial as the original review).

## Mandate (verbatim, from plan of record)

> Owner ruling (2026-11-02): auto-termination of degenerate lanes "belongs in the
> pi harness itself"; external-daemon kill is "messy". Approved direction:
> in-harness `loop-guard` extension (deterministic detection → nudge → abort;
> fresh-session handoff deferred, D-y), watchdog retained as backstop.

> Owner direction 2026-11-04 (D-x/D-y): product config = EXACTLY 3 keys
> (`degradation_watch` / `degradation_nudge_recurrence` / `degradation_nudge_prompt`);
> action ladder = nudge → abort with DERIVED state; handoff deferred; shadow
> demoted to build-stage verification.

> Owner direction 2026-11-05 (D-z): the nudge must CUT the in-flight turn at
> detection — "to limit the presence of the past loop in the conversation history,
> which we have identified as a strong trigger for further degradation."

> Owner correction 2026-11-05 (D-aa): "In the UI, I can interrupt a turn and then
> provide a new prompt, and I have observed the main turn interrupting an agent too,
> so I strongly believe that same action is achievable in code from the extension,
> too." (Confirmed in installed source — E16.)

Plan of record: `plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md` **v1.13, commit
`c2c435e`** (audit-terminated; post-audit owner folds D-x/D-y/D-z/D-aa applied).

## Workstream table

| WS | name | wave | brief | oracle | status | banked commit |
|---|---|---|---|---|---|---|
| WS0 | probe-events | 0 | `impl/WS0-BRIEF.md` | `PROBE-RESULTS.md` (items a–f answered) | PROBE RUN-1 DONE (partial data: deltas + turn_end shape captured; state-machine phase bug found & fixed) → PROBE RUN-2 IN FLIGHT | — |
| WS1 | port-detector | 0 | `impl/WS1-BRIEF.md` | differential test green, 6 fixtures | BUILT + ORACLE GREEN (6/6 full parity); under review | — |
| WS2 | wiring (report-only) | 1 | (written when Wave 1 opens, on Wave 0 banked outputs) | A1 | BLOCKED (wave) | — |
| WS3 | nudge-abort | 2 | (written when Wave 2 opens) | A2 | BLOCKED (wave) | — |
| WS4 | handoff | — | DEFERRED (D-y) | — | DEFERRED | — |
| WS5 | metrics | 3 | (optional, if traffic warrants) | — | OPTIONAL | — |

## Wave status

- Wave 0 (WS0 + WS1, parallel — no dependency between their outputs): OPEN.
- Wave 1 opens on: `PROBE-RESULTS.md` (WS0 bank) + `detector.ts` + green
  differential test (WS1 bank).
- Wave 2 opens on: Wave 1 bank (A1 green).

## Banked commits

(none yet)

### Commits so far (not banks — banking requires review-clean + oracle green)
- `23f394c` — loop scaffold: this state file + WS0/WS1 briefs
- `f2f0033` — WS0 probe (events + runner, phase fix) + WS1 port & fixtures
- (this commit) — detector.ts record moved into repo (D-ab, symlink at
  extension path); plan v1.13.1; brief/state updates

## Open owner decisions

None — all confirm-mes resolved by owner direction 2026-11-04/05 (plan §13).
Remaining owner action is the post-Wave-2 flip `degradation_watch: off → on`
(pre-committed via the D-c yes).

## Round outcomes

(round = audit → adjudicate → apply → re-audit until clean → oracle, per WS)

### WS0 probe run-1 (2026-11-05, pre-review)
- Run completed one natural turn (thinking 9,343 chars + text 13,339 chars,
  stopReason=stop) and idled to the 600 s watchdog — the nudge/abort sequence
  never executed.
- ROOT CAUSE (authoring defect in the probe itself — 02's fold-defect class,
  caught by the live run before review): the threshold/abort logic is gated on
  `phase === "burn"`, but no code path ever set `phase` to `"burn"` (it stayed
  `"init"`). Fixed: first assistant `message_start` arms the burn phase. (Also fixed: the first-token wall-time
  check was gated on the wrong phase — it must fire during
  `await-nudge-response`.)
- VALUABLE DATA SAVED FROM RUN-1 (item a is already answered):
  streaming DOES expose thinking deltas — `thinking_start` then `thinking_delta`
  events (each with `delta` text + growing `partial`), plus `text_delta`;
  `turn_end` raw keys confirmed: [type, turnIndex, message, toolResults,
  messageEntryId, toolResultEntryIds, outcome, entries, continue, context].
- Lesson applied: probe state-machine transitions get an explicit arm step
  (no implicit phases), and run-2's state log must show every transition.

## Rules in force (from 02/03 process standards)

- Banking = review lanes clean + oracle green + NAMED commit, recorded above.
- Fold-authored defects are the dominant late-loop failure mode: every fold gets
  next-round verification as adversarial as the original review; adjudication
  recipes are hypotheses needing falsification; re-check register items against
  folds before applying; sanity assertion before/after writes.
- Know when the oracle is the wrong instrument (edge-case fix → unit test, not
  the curated run).
- Classify design-time claims about pi (a system we don't own): Asked / Tested /
  Silent dependency. WS0 exists to move E16-class source readings from
  "silent dependency" to "tested".
- Task type: this is an IMPLEMENTATION run (not a measurement) — change what the
  brief scopes; flag out-of-scope observations, don't act on them.
- Termination conditions stated as properties, never round numbers.
- Commit between iterations; do not push.| **WS0** | probe-events | **COMPLETE (2026-11-05, run-4 chain)** | 4 probe runs (runs 2–4 = state-machine sequence; run-1 authoring defect caught live). ALL ITEMS ANSWERED: (a) thinking deltas YES; (a2) aborted partial = aborted-stopReason assistant line, zeroed usage, truncated thinking (2504 chars); (b) turn_end keys `[type, turnIndex, message, toolResults, messageEntryId, toolResultEntryIds, outcome, entries, continue, context]`, stopReason values `stop/aborted/toolUse/error`; (c) boundary abort on tool-call turn = exactly 1 extra turn_end, outcome=`error`, stopReason=`error`, EMPTY content; (c2) HINGE WORKS — send from **agent_settled** handler → fresh turn in same session, first token 608 ms after send; NEGATIVE CONTROL: send from turn_end boundary = silently dropped (run-2 idled 600 s); (d) nudge lands as plain user message, model complies (run-4: thinking + bash tool call → toolResult `MAIN-NO-SUBAGENT-ENV / probe-toolcall`); (e) `PI_SUBAGENT_NAME` present in child lanes, absent in main → predicate pinned; (f) CLI rejects unknown flags (exit 1) → env-var override story confirmed. Folded: **E17** + **D-ac** (send point = agent_settled) into plan v1.13.2. Oracle: `PROBE-RESULTS.md`. |
