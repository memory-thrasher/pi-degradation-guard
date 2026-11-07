# fixture-manifest.md — WS1 fixture provenance + pinned expectations

Built: 2026-11-05 by `make-fixtures.py` (deterministic; re-running reproduces
byte-identical fixtures). detect.py actuals below were recorded at excerpt time
(the expectation is evidence, not assertion).

Similarity metric: the TS port uses an **exact port** of CPython
`difflib.SequenceMatcher(None, a, b).ratio()` (greedy longest-match recursion —
NOT full LCS). Verified against Python ground truth captured 2026-11-05:
`ratio('abcd','bcda') = 0.75`, `ratio('bash:grep a b','bash:grep a c') = 12/13`,
`ratio('x'*50,'x'*49+'y') = 0.98` (pinned in the detector selftest). Same
IEEE-754 arithmetic as Python (`2.0*M/T`) → bit-identical results.

pyJsonDumps (cmd_key non-bash form): Python `json.dumps(args, sort_keys=True)`
defaults — `ensure_ascii=True`, separators `(', ', ': ')`, codepoint-sorted keys.
Verified in the detector selftest (read/edit arg shapes).

| fixture | source session | excerpt transformation | detect.py actuals (excerpt time) | expected guard verdict | expected fired |
|---|---|---|---|---|---|
| `c8194a23-degenerate.jsonl` | E1 degenerate session `~/.pi/subagent-sessions/--home-sid-projects-llama-pool--/2026-11-01T01-17-40-557Z_c8194a23-...jsonl` | whole 30-line session; line 21 thinking (735,498 chars, stop=length) sliced to [61110,161110) — the densest 100k window for the R1 attractor (offset 61110 = multiple of 30, tile-boundary preserving); line 24 thinking (118,607, stop=aborted) head-kept to 10k | `assistant_msgs=12 tool_calls=9 max_thinking_chars=100000`; `R1: 6x ' ready.\n\nWait, I should check '`; `R2: [100000, 10000]`; `R3: [10000]`; `R4: [100000]`; VERDICT DEGENERATE | **DEGENERATE** | R1, R2, R3, R4 |
| `69084ed1-sweep.jsonl` | E2 sweep session `.../2026-11-02T01-11-50-125Z_69084ed1-...jsonl` | contiguous lines 130–209 (the four big thinking blocks: 82830 aborted / 23726 toolUse / 125249 length / 123961 length); those three head-kept to 100k (attractors verified at the head before truncation) | `assistant_msgs=39 tool_calls=36 max_thinking_chars=100000`; `R1: 23x / 11x / 12x`; `R2: [82830, 100000, 100000]`; `R3: [82830]`; `R4: [100000, 100000]`; VERDICT DEGENERATE | **DEGENERATE** | R1, R2, R3, R4 |
| `ws06-action-loop.jsonl` | ws06 action-loop session `--home-sid-projects-llama-pool-pool-coordinator--/2026-10-30T16-52-29-915Z_857bead2-...jsonl` (full run: 898× `grep -rn "X-Pool-Router-Id"`) | 24 contiguous lines at mid-loop (12 iterations), starting at the 400th grep occurrence | `assistant_msgs=12 tool_calls=12 max_thinking_chars=0`; `R5: 12x 'bash:grep -rn "X-Pool-Router-Id" internal/server/jobs.go'`; VERDICT DEGENERATE | **DEGENERATE** | R5 |
| `e8a0bdcc-clean.jsonl` | clean lane E15 `.../2026-10-31T03-39-57-108Z_e8a0bdcc-...jsonl` | first 60 lines (clean tool-call phase; 28 assistant turns, all with tool calls → exercises the R5 negative path) | `assistant_msgs=28 tool_calls=28 max_thinking_chars=2248`; VERDICT CLEAN | **CLEAN** | — |
| `h3-deliberation.jsonl` | hard-suite h3 (K2) `tools/coding-eval/runs-hard/k2/h3/sessions/2026-10-25T09-44-43-049Z_01a17272-...jsonl` | whole file (already one curated unit; 9 assistant turns) | `assistant_msgs=9 tool_calls=8 max_thinking_chars=79415`; VERDICT CLEAN (borderline: 79k-char deliberation, R1 peak 4 < 5) | **CLEAN** | — |
| `r4-only-b2696637.jsonl` | lane b2696637 (2026-10-30, pool-coordinator) — banked at plan v1.1 | none (copied as-is; secret-scanned at v1.1: 0 hits) | `assistant_msgs=2 tool_calls=1 max_thinking_chars=8477`; `R4: [7962]`; VERDICT **CLEAN** (detect.py: R4 report-only) | **DEGENERATE** (R4 promotion, D-b) | R4 |
| `r5-run5-synthetic.jsonl` | synthetic (deterministic, no real data; review round 1 finding 3) | 5 identical (bash call `echo hello world test command` → result `OK\n`) pairs — the R5 firing boundary | `assistant_msgs=5 tool_calls=5 max_thinking_chars=0`; `R5: 5x`; VERDICT DEGENERATE | **DEGENERATE** | R5 (run = 5) |
| `r5-run4-synthetic.jsonl` | synthetic (deterministic, no real data) | 4 identical pairs — just below the boundary | `assistant_msgs=4 tool_calls=4 max_thinking_chars=0`; `R5: 4x` (printed, run >= 3); VERDICT CLEAN | **CLEAN** | — (run = 4, no verdict change) |
| `r5-ratio-synthetic.jsonl` | synthetic (deterministic, no real data) | 5 near-identical pairs, alternating `…test command` / `…test com!!!!` — key ratio 0.8621 (>= 0.85 side of the threshold; the below-threshold side 0.8276 is pinned in the detector selftest) | `assistant_msgs=5 tool_calls=5 max_thinking_chars=0`; `R5: 5x`; VERDICT DEGENERATE | **DEGENERATE** | R5 (run = 5, ratio side) |
| `r5-multitoolcall-synthetic.jsonl` | synthetic (deterministic, no real data; review round 2 F3) | 5 iterations of [assistant with TWO bash toolCalls (`echo alpha pair i`, `echo beta pair i`) + TWO toolResults] — pins LAST-toolCall-wins (pending := B key) and extra-results-skipped (second result emits no item); detect.py bestCmd = `'bash:echo beta pair 4'` (a first-toolCall-wins port would show `alpha`) | `assistant_msgs=5 tool_calls=10 max_thinking_chars=0`; `R5: 5x 'bash:echo beta pair 4'`; VERDICT DEGENERATE | **DEGENERATE** | R5 (pairing semantics: last-wins + skip) |
| `r5-nopending-synthetic.jsonl` | synthetic (deterministic, no real data; review round 2 F3) | a no-tool assistant (thinking only) followed by an ORPHAN toolResult (emits NO item — pending cleared), then 5 identical pairs | `assistant_msgs=6 tool_calls=5 max_thinking_chars=13`; `R5: 5x`; VERDICT DEGENERATE | **DEGENERATE** | R5 (pairing semantics: pending reset) |
| `r5-result-diff-synthetic.jsonl` | synthetic (deterministic, no real data; review round 2 F3) | 5 identical commands, each result differing by one char from the previous (`OK0x`/`OK1x`/…) — pins EXACT-result equality (`res === prev[1]`, not a ratio/startswith) | `assistant_msgs=5 tool_calls=5 max_thinking_chars=0`; VERDICT CLEAN (run = 1, below the print threshold) | **CLEAN** | — (R5 negative: exact equality) |
| `tmax-multithink.jsonl` | synthetic (deterministic, no real data; WS2 review round 1 F1) | one assistant message with TWO thinking blocks of unequal length (500 + 300 chars, unique `wordNNN` content so R1 never fires; stopReason=stop) — pins tmax as the per-BLOCK max (`detect.py: tmax = max(tmax, len(t))` per block), NOT the per-message sum; the WS2 incremental refactor had drifted to the sum (800 vs 500) | `assistant_msgs=1 tool_calls=0 max_thinking_chars=500`; VERDICT CLEAN | **CLEAN** | — (stats pin: tmax per-block) |

Rule coverage (falsifiable, plan §4): R1 → c8194a23 + 69084ed1; R2 → same two;
R3 → same two; R4 → r4-only (alone) + same two; R5 → ws06 (run 12 ≥ 5) +
r5-run5 (run = 5, the boundary) + r5-run4 (run = 4, below) + r5-ratio
(ratio 0.8621 side) + r5-multitoolcall / r5-nopending (pairing semantics:
last-toolCall-wins, extra-results-skipped, pending reset) + r5-result-diff
(exact-result equality, the R5 negative).
Every rule is exercised by at least one fixture; `make-fixtures.py` refuses to
emit a set where a pinned rule does not fire (it exited non-zero on the first
c8194a23 attempt, which fired no R1 — the excerpt was then re-cut per plan §4).
Review round 1 (finding 4) hardened the sanity gate: it now also asserts the
R5 run values (ws06 ≥ 5; run5 = 5; run4 = 4; ratio = 5) and the R2/R3/R4
lines for their fixtures, and `diff-test.sh` runs the detector selftest and
verifies the expected-verdict MAPPING (not just row count) against this
manifest.

pyFloat parity note (review round 1 finding 1/2): the TS port's number
serialization matches CPython `json.dumps` for all NON-integer floats
(FLOAT_TABLE in the selftest) and for ints; the one documented residual is
the JS int/float ambiguity — `"1"` and `"1.0"` parse to the same JS number,
so an integer-valued float in toolCall args serializes in int form where
detect.py would use the float form (unreachable from pi's built-in tools;
never observed in E1–E17 corpora).
