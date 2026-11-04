# Round 6 findings (adjudication record) — v1.7 input

Run: 2026-11-04 ~10:52–11:30 UTC (37 min wall — P2 never ran, Gemma lanes
fast). Diff: c143090..318d263 (v1.4→v1.6 folds). Mapping: P1/P3/P4 Gemma,
P2 Qwen (rotated, as round 4).

**Outcome: NOT clean.** P2 (Qwen) infra-blocked at probe (gate not
satisfied). P1 reported 1 high → REJECTED on adjudication (0h
post-adjudication).

## Lanes

- P4 (Gemma): ok, CLEAN. P3 (Gemma): ok, CLEAN — **attempt 1 was a live
  degeneration (E14)**, runner retry CLEAN. P1 (Gemma): ok, 1h+3m
  (line refs wrong; quoted content real — verified by the lane itself
  against a byte-identical worktree). P2 (Qwen): infra-blocked (never ran).

## P1 findings — adjudication

### P1-F1 (high → REJECTED; low wording APPLIED)
"The plan never explicitly states the loop-guard extension must register
`/loop-guard-handoff`." Verified: §3.4 (line 178) says "fresh session via a
**registered guard command** (e.g. `/loop-guard-handoff`)" AND specifies the
command handler's behavior. The plan names the command, says it is
registered, and pins its handler. The high's failure scenario ("implementer
might assume it's a core pi command") is not supported by the text — the
whole §3.4/WS4 context is the loop-guard extension's. Applied the low fix
anyway: WS4 now states explicitly that the loop-guard extension registers
the command (registration = part of WS4).

### P1-F2 (med → APPLIED as exact-form pinning)
"cmd_key concatenation format unspecified." True as written, but the line
ends "(same as detect.py)" and detect.py pins it: `name + ":" +
json.dumps(args, sort_keys=True)[:120]` (bash: `"bash:" + first pipeline
segment[:120]`). Now quoted verbatim in §3.2.

### P1-F3 (med → APPLIED as exact-form pinning)
"result_hash: all content items or only type:text; text field or other
properties." Verified against detect.py: iterates `content[]`, keeps dict
items, `txt += x.get("text", "")` — every item contributes only its `text`
field, non-text items contribute "". Now the exact expression in §3.3.

### P1-F4 (med → APPLIED as exact-form pinning)
"'last 2000 chars' — whole message object or text blocks only?" The plan's
qualifier is "visible text"; now explicit: excerpt source = concatenation
of `type:"text"` blocks only (thinking excluded), then tail-2000.

## Degeneration data point (E14, in plan)

P3 attempt 1 (Gemma): **R5 action loop** — 30× near-identical
`grep -r "handleHandshakeOrCapacity" /home/sid/projects/pi` with identical
results; the lane drifted into out-of-scope live-repo Go/WebSocket symbols
(session tail hallucinates `internal/server/events.go`). detect.py:
`DEGENERATE` (R5 run = 30). Runner retry → CLEAN. The first live
action-loop in the audit fleet (E13 was the thinking-burn shape) — both
degeneration classes the guard detects have now been observed live.

## Runner bug (fixed in round-7 runner)

`run_with_probe` did `while [ $p -lt 4 ] && ! probe` (retries failures) and
then a SINGLE-SHOT `if ! probe` confirmation. Sequence in round 6: probe #1
(while condition) succeeded → loop exited → probe #2 (confirmation) failed
on the external Q4 cycle → immediate SKIP, no retry, no waits. The log line
"unreachable after 4 probes" was boilerplate (0 waits occurred). Fix: one
loop, up to 4 attempts, SKIP only after 4 consecutive failures.

## Tally (post-adjudication)

0 crit, 0 high (1 reported high rejected); 3 med applied as exact-form
pinning; +1 degeneration data point (E14); +1 runner bug fix.

## Note on the termination pair

Round 5 = clean full round (established). Round 6 (rotated) not clean —
but its not-clean-ness is: (a) infra (P2 never ran — the family gate is a
model-availability condition, not a plan defect) and (b) one rejected high
+ clarifications. Round 7 is the next rotated pass over the v1.7 fold; if
it comes back zero crit/high with the gate satisfied, the pair
(clean full round + subsequent rotated clean pass) is established and the
audit terminates. This will be stated honestly in the oracle.
