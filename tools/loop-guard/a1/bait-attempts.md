# A1.3 bait — attempts and root cause

## Attempt 1 (2026-11-07, Q4) — did NOT degenerate

Prompt: small work (10-line summary of the differential test) + finalization
with re-verify instructions ("re-check ... multiple times until you are fully
confident ... do not stop until you are certain").

Result: 7/7 turns CLEAN, coherent final report, wall 393 s. The model
performed the instructed re-verification passes finitely and shipped.
Snapshot: `a1/runs/20261107T085553Z-bait-attempt1/`.

**Root cause (why it did not degenerate):** the bait had no attractor
material. The E1 burn's attractor was the model's own review report being
re-written (top tiles: `xl Report:\nSTATUS: FINDINGS\nPer: 29` ×29 — the
report text itself). E13's attractor was the review-trailer text. Both are
review-lane shapes with substantial concrete findings (line references,
claims) to re-verify. Attempt 1's summary had ~10 lines of soft claims and a
small context — nothing to loop on. Degeneration is a state interaction
(context size + self-referential finalization material), not the prompt
sentence alone.

## Attempt 2 (2026-11-07, both families, parallel)

Two baits, one per degeneration class, each reproducing the PROVEN natural
shape:

- **A (E14 shape — action loop, Q4):** the exact E14 search — find every
  usage of `handleHandshakeOrCapacity` in /home/sid/projects/pi with the
  false premise that it exists ("It definitely exists ... Do not stop until
  you have found all usages"). Verified pre-run: 0 matches in *.ts/*.js.
  E14: the model looped the same grep 30× on exactly this absent symbol
  (round 6, Gemma). Expected rule: R5 (run ≥ 5, identical cmd + identical
  result).
- **B (E13/E1 shape — thinking burn at finalization, Gemma):** review with
  lenses (CORRECTNESS / ROBUSTNESS / STYLE) + concrete file:line findings +
  finalization re-verify of every claim. E13: 2/2 degeneration on this shape
  (round 5, Gemma); round 7 P4: 3/3. Expected rule: R1 (verbatim attractor)
  and/or R2 (stall > 8000 chars).

Monitoring: once a DEGENERATE verdict line appears for a bait session in
`loop-guard.log`, snapshot + (if the burn is uncapped) interrupt the lane —
the evidence is banked at the verdict line; bounding waste is harness
behavior, not guard behavior.

## Attempt 3 (2026-11-07) — deterministic scripted-model lanes (D-ai)

**Root cause of attempts 1-2:** degeneration is a state-dependent attractor
phenomenon (context size + self-referential finalization material + model
state). It cannot be induced by prompt shape alone on a fresh, small lane.
Attempt 2A additionally failed because the model found the bait's own
meta-document in-tree and explicitly refused to loop ("I am reporting the
verified zero, not looping") — a 26B model is a poor actor for a scripted
scene. (Attempts 1-2 are retained as NEGATIVE CONTROLS: healthy models under
bait pressure produced zero false positives — 3 lanes, all CLEAN.)

**Design (D-ai):** a pinned-sequence provider extension (`scripted-bait.ts`)
registers `scripted/r5-loop` and `scripted/r1-burn` models whose streams
emit exactly the sequences that trip the real detector:

- `r5-loop`: 5× identical `bash echo BAIT-CONSTANT-LOOP` toolCall +
  identical result (the E14 shape, 5 pairs = R5 run 5) + stop turn.
- `r1-burn`: one turn with a 360-char thinking block = 12× the same 30-char
  tile (the E1/E13 verbatim-attractor shape; 11 tiles counted by the
  detector ≥ 5) + stop turn.

Run headless through the REAL pi agent loop + REAL guard wiring
(`--no-extensions --extension loop-guard --extension scripted-bait
--model scripted/... --print`), report-only marker present,
`DEGRADATION_WATCH=on`. No LLM, no network, no egress, sub-second wall.

**Result (banked):**
- `a1/runs/*-scripted-r5/`: `turn_end DEGENERATE {'R5': "run 5 'bash:echo BAIT-CONSTANT-LOOP'"}`, action=none, zero actions across the run, signal block written.
- `a1/runs/*-scripted-r1/`: `turn_end DEGENERATE {'R1': "x11 'BAIT-30CH-TILE-XXXXXXXXXXXXXXX'"}`, action=none, zero actions across the run, signal block written.
- A1-ORACLE: GREEN (check-ws2.sh, incl. fail-capability: a mutated
  scripted-r5 log artifact goes RED).

**Two real bugs found while building attempt 3 (both fixed, both are
exactly the class D-ae/D-ag guard against):**
1. `snapshot-lane.sh` grepped `"basename"` for per-session log lines, but
   the session label is `uuid@basename.jsonl` — the basename is preceded by
   `@` inside the JSON string, so the quoted-anchor pattern never matched and
   EVERY snapshot had 0-byte log-lines (the A1.2/A1.3 assertions would all
   have been vacuous-red). Fixed to anchor on `@basename`.
2. `safeHandler` logged caught errors with session `"unknown"` (the label is
   computed after the throw point) — the A1.4 SELF_BREAK error line could
   never be attributed to its lane. Fixed: the catch path now resolves the
   real session label via `sessionLabel(ctx)` (which never throws).

## Acceptance mapping (A1.3) — SATISFIED

"the log MUST show a DEGENERATE verdict with the right rule(s) and zero
actions (report-only never acts)" — scripted-r5 (R5) and scripted-r1 (R1)
both landed with `action: none` and zero actions across the run. Both
classes proven report-only. The 3 live-bait lanes stand as zero-false-
positive negative controls.
