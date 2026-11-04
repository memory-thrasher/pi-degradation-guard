# Round 8 findings (adjudication record) — v1.9 input

Run: 2026-11-04 ~10:10–13:17 local (198 min). Diff: c3f555f (v1.8 D-u fold).
Mapping: P1/P3/P4 Gemma, P2 Qwen (rotated, as rounds 4/6/7).

**Outcome: NOT clean on the family gate only.** P2 (Qwen) failed on lane
timeout ×3 (exit 124) — a NEW failure mode, not OOM, not degeneration.
Zero high on all lanes; all 8 findings (6 med + 2 low) applied — zero
rejections (every one was a genuine exact-form/verification gap).

## Infra progression (the important story)

| round | P2 (Qwen) failure mode |
|---|---|
| 4 | external unloader mid-run (model not loaded ×3) |
| 6 | runner probe-confirmation bug (SKIP after 1 success + 1 transient fail) |
| 7 | GPU OOM ×3 at decode (3090Ti 96% full, ~1GB headroom) |
| 8 | **lane timeout ×3** — the context cap (131072/49152) eliminated the OOMs (0 vs 3); Qwen at ~60–130s/step simply cannot finish the E1–E14 data-claims scope in 3600s |

All three round-8 P2 attempts: detect.py CLEAN, steady real work to the kill
(40/65/70 assistant msgs, 51/72/82 tool calls, 59.7/59.7/58.6 min; attempt
2 was ~80% through evidence checks at 59 min). The failure is a throughput
limit, not a correctness one. Fix: round 9 runs P2 at lane-timeout 7200s.

## Lanes (Gemma)

- P4 (Gemma): ok, 2 med — both applied (A2.1 gains the WS0(c) mechanism
  verification: record the cut turn's `stopReason` + extra `turn_end` count;
  A3.1 gains the evidence-block format check against §3.4).
- P3 (Gemma): ok, CLEAN.
- P1 (Gemma): ok, 4 med + 2 low — all applied:
  - config schema pinned exactly `{ enabled: boolean, mode: shadow|abort|handoff }`
    (the lane's flat-vs-nested scenario invented threshold keys the plan never
    has; the schema line closes the class anyway);
  - R1 tile semantics pinned (non-overlapping 30-char tiles from offset 0,
    most-common ≥ 5, tiles need not be adjacent — detect.py's exact
    expression);
  - R4/R2 sums pinned (per-message SUM of all thinking blocks / text blocks);
  - R5 item definition pinned (one item per toolResult message, key = last
    toolCall preceding it — detect.py semantics, behavior-identical);
  - log `event`/`stats` field meanings pinned (low);
  - bash cmd_key example pinned: `ls -la | grep foo` → `bash:ls -la` (low).

## Tally (post-adjudication)

0 crit, 0 high; 6 med + 2 low applied, 0 rejected. → **v1.9, commit
`34ece5e`** (D-v).

## Convergence

R2 1c/1h/8m/3l → R3 6m → R4 0h/6m/4l → R5 0h/5m/3l → R6 0h (1 rej)/3m →
R7 0h (1→med)/4m → R8 0h/6m/2l. FIVE consecutive rounds with zero surviving
mechanism defects and zero rejections-of-anything-substantive. The plan text
is fully pinned at the exact-expression level; what remains to close the
audit is purely the family gate — i.e., one P2 (Qwen) lane completing, which
is now a throughput configuration (7200s), not a plan or model problem.
