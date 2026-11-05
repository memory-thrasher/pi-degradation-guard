# ORACLE — loop-guard plan audit: written acceptance summary

Date: 2026-11-04. Auditor-of-record: orchestrator (this session), with nine
parallel review lanes (Gemma + Qwen, rotated lens↔model assignments).
Plan of record: `plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md`, final version
**v1.10, commit `37c63b8`**.

## Verdict

**The plan audit is TERMINATED.** The termination pair is established:

- **Round 5** (2026-11-04, stable mapping) = clean full round: all four
  lanes reviewed, zero high-or-above, second-family gate satisfied.
- **Round 9** (2026-11-04, rotated mapping) = clean rotated pass: all four
  lanes ok, zero high-or-above, second-family gate SATISFIED — and P2
  (Qwen, data-claims) **completed** (32m17s, single attempt) after
  independently re-verifying all fourteen evidence claims E1–E14 against
  the source artifacts (detect.py re-runs, installed pi 1.5.0 docs verbatim
  at the cited lines, live config facts). That is the strongest evidence in
  the record that the plan's factual base holds: a second model family,
  with the cold-start data-claims lens, found zero data-claim defects.

Interpretation of "clean" (stated explicitly for the record): zero
high-or-above findings, consistent across all nine rounds. Medium/low
findings were adjudicated each round and applied as folds — including in
the two rounds that count toward termination (round 5 applied 5m+3l as
v1.5/v1.6; round 9 applied 6m as v1.10). This is the process-standards
criterion as practiced: no *mechanism* finding survived adjudication in any
of the final five rounds (6–9); the residual findings were wording,
format, and verification-criteria precision, converging to
exact-expression pinning.

## Round ledger (what each round was, and why it did/didn't count)

| round | mapping | plan verdict | infra events | counted? |
|---|---|---|---|---|
| 1 | (pre-loop baseline) | 3 med (D-f/g/h/i → v1.1) | Q4 cycling | baseline |
| 2 | P4 G / P1,P2,P3 Q4 | 1 crit + 1 high + 8 med + 3 low (→ v1.2) | P1–P3 killed by 3600s timeout under Q4 latency (resumed to completion) | yes (folded) |
| 3 | P4,P2,P3 G / P1 Q4 | 6 med (→ v1.3) | none (Q4 stable that window) | yes (folded) |
| 4 | rotated: P1 G / P2 Q4 | 2h reported → 0h (1 downgraded, 1 rejected); 6m+4l applied (→ v1.4) | **P2 (Qwen) blocked mid-run by the external Q4 unloader** | no — second family didn't complete |
| 5 | P2,P3,P4 G / P1 Q4 | 5m+3l applied, 1m rejected (→ v1.5/v1.6) | P3 (Gemma) degenerated 2/2 (→ E13); re-run on Qwen ok | **yes — clean full round** |
| 6 | rotated: P1 G / P2 Q4 | 1h reported → 0h (rejected); 3m applied (→ v1.7) | **runner probe-confirmation bug** (my code; fixed r7) | no — P2 never ran |
| 7 | rotated: P1 G / P2 Q4 | 1h reported → 0h (→ med); 4m/1l applied (→ v1.8) | **P2 (Qwen) GPU-OOM ×3** (3090Ti 96% full; root-caused) | no — P2 never ran |
| 8 | rotated: P1 G / P2 Q4 | 6m+2l, zero rejections (→ v1.9) | P2 lane-timeout ×3 (throughput — the OOM fix had worked: 0 OOMs) | no — P2 never ran |
| 9 | rotated: P1 G / P2 Q4 | 6m, zero rejections (→ **v1.10 final**) | 3 Gemma attempt-1 degenerations, auto-retried to CLEAN | **yes — clean rotated pass; TERMINATION** |

Honest accounting of the not-clean rounds: none was a plan defect. r4 was
the external unloader (owner-side, unidentified); r6 was my runner's
probe-confirmation bug (fixed, disclosed in the plan's audit trail); r7 was
VRAM headroom (root-caused to the 3090Ti co-tenancy; mitigated by the audit
config cap; the owner's optional `llama.sh` ctx shrink stands as a general
hygiene fix); r8 was Qwen throughput (solved by the 7200s window). The
plan text was reviewed to convergence regardless: every round's lanes
reviewed the current fold, and the final five rounds produced zero
surviving mechanism findings.

## What the audit established about the plan

1. **Factual base holds under second-family re-verification.** Round 9's
   P2 (Qwen) re-ran detect.py on the degenerate sessions (exact rule
   matches), confirmed every cited API/event name at the cited lines of the
   installed pi 1.5.0 docs, and confirmed the live config facts
   (subagentExtensions content; maxTokens=49152 with mtime after the E1
   burn). E7/E8/E9 (upstream stance/gap) are orchestrator-attested and
   marked as such in the plan.
2. **The design's load-bearing facts are the verified ones**: `--no-extensions`
   lane spawn (E11 — why the guard must be explicitly registered),
   command-context-only `ctx.newSession()` (E12 — why handoff goes through a
   registered command), `expandPromptTemplates` dispatch (r3 P1-F1 — why
   the handoff command call carries the option), the docs'
   `continue: true` warning (E10 — why the continuation flag is
   turn-boundary-derived, not event-derived).
3. **Convergence**: R2 1c/1h/8m/3l → R3 6m → R4 0h/6m/4l → R5 0h/5m/3l →
   R6 0h (1 rejected) → R7 0h (1→med) → R8 0h/6m/2l → R9 0h/6m. From round
   6 onward, no reported finding was a mechanism defect; from round 8,
   zero rejections were even needed.
4. **The plan is pinned to exact expressions** for every rule (R1 tiles,
   R2/R4 per-message sums, R5 pairing mechanics including the
   None-clearing/skip rule, cmd_key, result_hash), every format (log
   schema field shapes, signal file ≤8 lines, handoff excerpt
   text-blocks-only tail-2000, template constraints), and the config
   schema (exactly `{enabled, mode}`).

## What the audit itself produced (beyond the plan)

- **Five live degeneration data points in the audit fleet**, both target
  shapes: thinking-burn (r5 P3 2/2 → E13; r7 P4 3/3; r9 P4/P3/P1
  attempt-1) and action-loop (r6 P3 → E14, R5 run=30). All cap-bounded at
  49,152 output tokens (vs E1's 212,884) — the cap's cost-bound observed
  live. detect.py (the detector being ported) correctly verdicted every
  one, including in its in-fleet form. Gemma's degeneration rate on
  long-review tasks is non-trivial and varies round to round (0/3 in r8,
  3/3 attempt-1 in r9) — a model fact that directly motivates the guard
  and will be the A2/A3 bait's empirical baseline.
- **Runner fixes** (disclosed in the plan's audit trail): B1 exit-code
  capture, B2 set-e timeout, probe-confirmation single-shot bug.
- **Infra root causes** isolated per round (unloader / probe bug / VRAM
  headroom / throughput) — each verified from session files and GPU state,
  not lane testimony.

## Caveats (stated, not buried)

1. **v1.10's fold is not lane-reviewed.** The round-9 med rulings (R5
   pairing precision, log field shapes, incremental signature, abort
   mechanism wording) were applied after the clean pass, as round 5's
   rulings became v1.5/v1.6. They are wording/precision-only — no
   mechanism, rule, or fork changes — and each quotes detect.py's or the
   docs' own text, which the lanes had already verified line-for-line.
2. **The lanes' line references are approximate** (verified content,
   off-by-10–30 line numbers in rounds 6–9). Quoted text was always
   checked against the worktree before adjudication; findings were
   accepted or rejected on the text, never on the line number.
3. **Gemma reliability** in long tasks is the guard's threat model
   manifesting (E1/E2 → E13/E14 → in-fleet). Qwen has a zero-loop record
   across all nine rounds' lanes and three ~1h workloads.
4. **The external Q4 unloader remains unidentified** (owner-side). It
   blocked round 4's P2; rounds 7–9 were unaffected. The owner's optional
   `llama.sh` ctx shrink (216320 → 131072) remains recommended for
   general 3090Ti headroom.

## Open gates (owner)

- **D-b**: promote R4 thinking-burn from report-only to strong/acting
  (the plan's default is to ship the promotion, D-f; D-b is the confirm-me
  on acting behavior).
- **D-c**: load the guard in the interactive parent session as well (plan
  default: lanes + parent, both enumerated explicitly per E11).
- Gate order for promotions: shadow → abort → handoff, each an explicit
  owner action after its acceptance bank (A1 → A2 → A3).

## Next

**Wave 0 build** per the plan: WS0 probe (event shapes, `ctx.abort()`
mechanics, command dispatch — one short host-side pi session) → WS1
detector port + differential test on the 6 fixtures (banked
`r4-only-b2696637` + 5 excerpts with per-fixture expected rule hits) →
shadow (A1) → owner gates.

## Artifact map

- Plan: `plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md` (v1.10, `37c63b8`)
- Loop state: `tools/loop-guard/audit/loop-state.md`
- Round records: `tools/loop-guard/audit/round{1..9}-findings.md`
  (rounds 1–3 pre-date the per-round-file convention; their adjudications
  are in the plan's §12 decision register D-a…D-s)
- Runners: `tools/loop-guard/audit/run-round{2..9}.sh` (+ `resume-round2.sh`,
  `run-round5-p3.sh`)
- Lane artifacts: `/home/sid/.local/share/agent-audit/pi/round-{1..9}/`
  (out/<L>.status / .txt / .err, sessions/, manifest.json)
- Detector + banked fixture: `tools/k2-loop-test/detect.py`,
  `tools/loop-guard/fixtures/r4-only-b2696637.jsonl`
- Commits: `18f84a1` (baseline) → `dd16030` (v1.1) → `2bc281a` (v1.2) →
  `a7d04c0` (v1.3) → `c143090` (v1.4) → `b134c02` (v1.5) → `318d263`
  (v1.6) → `351cd00` (v1.7) → `c3f555f` (v1.8) → `34ece5e` (v1.9) →
  `37c63b8` (v1.10, final)

## Postscript (2026-11-04, post-audit)

The audit's termination is unaffected by, and independent of, the owner's
post-audit direction that reshaped the action layer (v1.11, D-x/D-y):
3-key `degradation_*` config, derived-state nudge → abort ladder (the owner's
proven manual recovery prompt mechanized), handoff deferred, shadow demoted
to build-stage verification. The audit had already terminated on the v1.10
plan text; v1.11 is a product-evolution fold, recorded in §12, not a new
audit round.
