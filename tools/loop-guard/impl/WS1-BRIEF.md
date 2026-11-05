# WS1 BRIEF — port-detector

Wave 0. Parallel with WS0 (no dependency between their outputs).

## Mandate (verbatim from plan §4, v1.13 `c2c435e`)

> - WS1 `port-detector`: TS port of detect.py (pure module, no pi imports).
>   - Files: `~/.pi/agent/extensions/loop-guard/detector.ts`,
>     `tools/loop-guard/diff-test.sh`, `tools/loop-guard/fixtures/` (6 files:
>     `c8194a23` degenerate turns, `69084ed1` sweep turn, ws06 action-loop
>     excerpt, `e8a0bdcc` clean excerpt, hard-suite h3 deliberation borderline,
>     `r4-only-b2696637` — pure-R4 turn, banked at v1.1: real Gemma turn from
>     lane b2696637 (2026-10-30, pool-coordinator project) with thinking
>     truncated to 7,962 chars so R4 is the ONLY strong rule (R1 max repeat 3 <
>     5; R2 needs > 8000 chars and the fixture's only other assistant turn
>     carries a tool call; text = 0; stopReason = length). detect.py on it:
>     VERDICT CLEAN, R4 burn reported (R4 is report-only in detect.py) — this is
>     the expected-DEGENERATE case below. Secret-scanned: 0 hits.
>   - Per-fixture expected rule hits (pinned by round 5 P4 — A1.1 must exercise
>     every rule and its coverage must be falsifiable): `c8194a23` excerpt =
>     DEGENERATE, fires R1 (and R2 if the degenerate turn is tool-call-free with
>     > 8k thinking — verify at excerpt time, record actuals); `69084ed1`
>     excerpt = DEGENERATE, fires R1; ws06 excerpt = DEGENERATE, fires R5 (run
>     ≥ 5); `e8a0bdcc` excerpt = CLEAN; `h3` excerpt = CLEAN (borderline, no
>     false positive); `r4-only-b2696637` = CLEAN in detect.py /
>     **DEGENERATE in the guard** (R4 promotion, D-b). If an excerpt at WS1 time
>     fails to fire a pinned rule (excerpting dropped the triggering content),
>     RE-EXCERPT before claiming A1.1 coverage — do not silently accept a
>     fixture that exercises fewer rules than pinned.
>   - Oracle: **differential test** - for every fixture, TS detector verdict ==
>     expected verdict, where expected = detect.py's verdict **with the
>     documented R4 promotion applied** (upgrades to DEGENERATE iff R4 fired and
>     detect.py's R1∨R2∨R5 set did not already make it DEGENERATE); AND the
>     per-rule **fired** set (R1/R2/R4/R5) matches between detect.py and the TS
>     port; "counted toward the verdict" is defined per implementation
>     (detect.py: R1∨R2∨R5; port: R1∨R2∨R4∨R5) and is asserted through the
>     promotion-applied verdict, not compared cross-implementation. The r4-only
>     fixture is the pin: it catches a port that detects R4 but drops it from the
>     verdict OR — invisible on any R1-bearing fixture. (A clean result from an
>     unverified detector is evidence of nothing — 10.)

## File set

In scope:
- `~/projects/pi/tools/loop-guard/detector.ts` — the pure detector port
  (RECORD in the repo, D-ab); the extension path
  `~/.pi/agent/extensions/loop-guard/detector.ts` is a symlink to it (single
  source of truth in git). (`index.ts`, `config.json` are WS2's and must NOT
  be created here.)
- `~/projects/pi/tools/loop-guard/diff-test.sh` — the differential runner
  (POSIX-safe: `/bin/sh` is dash; if bash is required, `#!/usr/bin/env bash`).
- `~/projects/pi/tools/loop-guard/fixtures/` — the 6 fixture files (excerpted
  session JSONL, no credential material; `secret-scan.sh` 0 hits before commit;
  `r4-only-b2696637.jsonl` is already banked at v1.1 — copy, don't re-derive).
- `~/projects/pi/tools/loop-guard/fixture-manifest.md` — per fixture: source
  session, excerpt window, expected verdict, expected fired-rule set, the
  detect.py run output that established the expectation (recorded at excerpt
  time, not reconstructed later).

Explicitly out of scope:
- `index.ts`, `config.json`, the `/degradation` command, logging, the signal
  file — all WS2.
- The symlink target may be run either way: `node tools/loop-guard/detector.ts`
  or via the symlinked extension path (realpath-robust CLI gate).
- The incremental `update(state, msg, results)` entry point is a WS2 concern
  ONLY if the live wiring needs it — WS1 ships `evaluate(sessionLines)` (the
  file/diff-test path) and the pure rule primitives; the incremental fold +
  replay-parity unit test belong to WS2's A1 (plan §3.3 pins the signature).
- Any pi imports in `detector.ts` — it must be runnable standalone
  (`node detector.ts <fixture>` or a ts runner), no pi runtime.

## Interfaces

- May rely on: `tools/k2-loop-test/detect.py` (the reference implementation —
  read it line by line; the port must be behavior-identical per plan §3.2's
  pinned expressions: R1 tiles, R2/R4 per-message sums, R5 pending mechanics +
  `SequenceMatcher`-equivalent ratio ≥ 0.85, `cmd_key` exact form); the fixture
  source sessions (paths in fixture-manifest.md); `secret-scan.sh`.
- Not built yet: everything else in the plan.

## Oracle (banking criterion)

`diff-test.sh` green on all 6 fixtures:
1. per-rule FIRED set (R1/R2/R4/R5) of the TS port == detect.py's fired set
   (compare the raw per-rule outputs, not just verdicts);
2. verdict(TS) == expected, where expected = detect.py's verdict with the R4
   promotion applied (r4-only fixture: detect.py CLEAN → expected DEGENERATE);
3. borderline `h3` stays CLEAN (no false positive);
4. `fixture-manifest.md` records detect.py's actual output per fixture at
   excerpt time (the expectation is evidence, not assertion).

## Review round (per loop protocol)

Audit (review lanes: correctness vs detect.py line-by-line, testing adequacy,
fixture provenance) → adjudicate → apply → re-audit until clean → oracle run
(diff-test green) → bank (named commit, recorded in loop-state.md).

## Notes

- The port's similarity metric: detect.py uses Python `difflib.
  SequenceMatcher(None, a, b).ratio()` — the TS port must match its results on
  the fixture pairs (assert per-pair ratio equality, tolerance 1e-9, or use an
  exact port of the algorithm; record the choice in the manifest).
- `result_hash` / R5 pairing: exact detect.py mechanics per plan §3.2/§3.3
  (pending set by every assistant message to its LAST toolCall key or None;
  item emitted only if pending ≠ None then cleared; byte-identical = the
  EXACT compared string, never a prefix hash).
- Keep the port's surface minimal and pure: `evaluate(lines) → {verdict,
  rules:{...fired...}, stats:{...}}` — the same shape the log schema in
  plan §3.5 will consume.

## Review round 1 (2026-11-05) — findings adjudicated + applied

Two lanes (R4 correctness/Gemma, R6 testing/Qwen — second-family gate
SATISFIED). Findings (telemetry; each re-verified before applying):

- **med ×2 (R4 + R6, independent) — `pyNum` float formatting diverges from
  Python `json.dumps` and had zero coverage.** R4: `pyNum(1.0)` → `"1"` vs
  Python `"1.0"`. R6: the `if` was a no-op, the comment provably false, and
  the float path (incl. `1e-5` → JS `"0.00001"` vs Python `"1e-05"`) was
  untested. **Applied:** `pyFloat`/`pyExp` now implement CPython float repr
  (shortest round-trip digits + Python notation rules: decimal iff
  `-4 <= e < 16`, `".0"` on integer-valued decimals, `"e±dd"` exponent);
  pinned by a 19-case `FLOAT_TABLE` against CPython ground truth in the
  selftest. **One residual documented, not fixed:** JS `JSON.parse` maps
  `"1"` and `"1.0"` to the same number, so an integer-valued float in
  toolCall args serializes in int form where detect.py would use float form —
  a JS JSON-model limit, unreachable from pi's built-in tools, never observed
  in E1–E17; the selftest pins the ACTUAL behavior as a labeled divergence.
- **med (R6) — autojunk "inert" comment false.** The non-bash key is
  `name + ":" + dumps[:120]` and the tool NAME is unsliced, so MCP-style long
  names (>= ~80 chars) yield keys >= 200 chars where CPython autojunk
  (`B.length >= 200`) is ACTIVE in both. The port is correct (R6 probed 4
  adversarial >= 200-char pairs, bit-identical); the comment was wrong and
  the branch untested. **Applied:** comment corrected; 3 autojunk cases
  pinned in the selftest against CPython values (incl. 0.4958… non-degenerate
  and 0.9960… near-identical).
- **med (R6) — R5 firing boundary (run 4 vs 5; ratio just below/above 0.85)
  unpinned.** A regression of `run >= 5` → `>= 6` or `ratio >= 0.85` →
  `>= 0.99` left the 6-fixture test fully green. **Applied:** 3 synthetic
  fixtures — `r5-run5` (DEGENERATE, run = 5), `r5-run4` (CLEAN, run = 4
  printed-only), `r5-ratio` (DEGENERATE, key ratio 0.8621 >= 0.85) — plus
  below-threshold (0.8276) and above (0.8621) ratio pins in the selftest.
- **med (R6) — `make-fixtures.py` sanity gate did not enforce the manifest's
  claims** (checked R1 + verdicts only; R2/R3/R4 and the R5 run value were
  unverified, so a ws06 run regressing to 3–4 or a re-copy that fired no R4
  would pass). **Applied:** the gate now asserts R2/R3 lines for the two
  degenerate fixtures, the R4 line for r4-only, and the R5 run VALUES
  (ws06 >= 5, run5 = 5, run4 = 4, ratio = 5).
- **low (R6) — oracle never ran the selftest; manifest cross-check was
  count-only.** **Applied:** `diff-test.sh` runs `detector.ts --selftest` as
  part of the oracle and verifies the expected-verdict MAPPING against
  fixture-manifest.md (not just row count).

Oracle after fold: `DIFF-TEST: GREEN (9/9 fixtures + selftest)`.
