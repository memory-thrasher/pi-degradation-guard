# Round 4 findings (adjudication record) — v1.4 input

Run: 2026-11-04 ~17:15–20:20 UTC (182 min). Rotated-lens pass (P1/P3/P4
Gemma, P2 Qwen). Diff: 2bc281a..a7d04c0 (v1.2→v1.3, D-p fold).

**Outcome: NOT clean — round does NOT count.**
1. P2 (Qwen, data-claims): failed-transient on all 3 attempts — `400 model
   is not loaded` MID-RUN (probes all passed first; the external Q4
   unloader cycled the instance during the lane). Second family did not
   complete → per process-standards 03 the loop stops, not proceeds
   single-family.
2. Findings reported: 2 high + 7 med (P1: 2h/4m, P3: 1m, P4: 2m).

## P1 (Gemma, cold-read) — 2 high + 4 med

### P1-R4-F1 (high→MED, APPLIED) — handoff prompt "completely unpinned"
- The lane is right that the template text, excerpt format, and evidence
  schema are not written out; but the plan fully constrains them (fixed,
  deterministic, no model call, D-d) and WS4 OWNS authoring the template as
  a deliverable. Not an unpinned FORK, not a build blocker — high is
  over-rated. The one genuine fork (which message / how many chars to
  excerpt) is now pinned: last assistant message with visible text before
  the degenerate turn, 2000 chars, else last user message.

### P1-R4-F2 (high→REJECTED as high; low wording APPLIED) — "undefined pickup convention"
- Misattribution: the "pickup convention" phrase is in §3.5 (signal-file
  artifact), not WS0 (probe). The referenced `watch-gemma-signal.txt`
  exists in the repo — the convention is observable in the existing
  artifact. Not a build blocker. Applied the low wording fix anyway
  (convention spelled inline).

### P1-R4-F3 (med→APPLIED) — "R4 >4000 vs §3.3 ~8k inconsistent"
- Different axes (detection threshold at stop=length vs mid-stream cut
  target); the relationship was never stated. Clarification applied in §3.3.

### P1-R4-F4 (med→REJECTED as med; low cross-ref APPLIED) — "R5 algorithm unpinned"
- §3.2 is a "behavior-identical port of detect.py"; detect.py:15/115 pins
  it: `difflib.SequenceMatcher.ratio() >= 0.85` on cmd_key. No algorithm
  choice exists. Low cross-reference applied in §3.2 for convenience.

### P1-R4-F5 (med→APPLIED) — "thinking"/"text" field mapping
- WS0(b) pins it, but the terms are used before the probe. Expected-shape
  line added to §3.2.

### P1-R4-F6 (med→APPLIED) — `agent_settled` missing from E6
- Real documented event (verified docs:336 in round 3); just absent from
  the evidence row. Added to E6.

## P3 (Gemma, mechanism) — 1 med, APPLIED

### P3-R4 (med) — abort semantics ambiguous across §3.3/§3.4
- §3.4's parenthetical "(stops the next turn from starting)" read as
  applying to ALL aborts, contradicting §3.3's mid-turn cut goal. The
  abort ladder row now splits: mid-stream (`message_end`, if WS0 proved
  deltas) stops the CURRENT turn; from `turn_end` it stops the NEXT turn.

## P4 (Gemma, tests/ops) — 2 med: 1 APPLIED, 1 REJECTED

### P4-R4-1 (med, APPLIED) — §7 lacks an A1.2.3 bait-failure branch
- Valid: A1.2.3 was added in v1.2 without a §7 branch. Branch applied
  (wiring/field-mapping check if detector works standalone; inconclusive
  + re-bait if the bait doesn't degenerate).

### P4-R4-2 (med, REJECTED) — "no tie-break for guard DEGENERATE / watchdog CLEAN"
- That exact case is documented in §6: union rule (either DEGENERATE ⇒
  treated as degenerate) + "the expected asymmetry guard=DEGENERATE /
  watchdog=CLEAN is the R4 promotion (D-f) … and is not a fault." The
  lane's own example is the covered case.

## Tally (post-adjudication)

0 crit, 0 high (2 reported highs → 1 downgraded to med, 1 rejected),
6 med applied, 4 low applied, 1 med rejected.

## Infra note (owner attention, 2nd occurrence)

The external Q4 unloader blocked P2 mid-run (3rd+ cycle observed in
`llama-server.log`; pattern: `unload: stopping model instance` followed by
`spawning server instance` at irregular ~5–15 min intervals). It has now
cost: round 2 (P1–P3 killed, resumed), round 4 (P2 blocked). If it is an
active experiment of the owner's, pausing it during audit rounds would
remove the only remaining infra risk to loop termination.
