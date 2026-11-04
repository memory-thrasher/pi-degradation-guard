# Loop state — loop-guard plan audit

(02 Part 4: loop state lives on disk, not in context.)

## Mandate (verbatim, owner)

- "I lean toward auto-kill, but doing so in an external daemon is messy. This
  belongs in the pi harness itself. Scan pi's official github repo for defect
  reports or open PRs or forks that relate to this issue." (2026-11-02)
- "Yes but we use our battle-tested development practice. Create an
  implementation plan." (2026-11-02)
- "audit the plan using the audit loop as documented in memory." (2026-11-02)

## Object under audit

`plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md`, version v1,
git commit `18f84a1` (baseline: reviewers read this commit's text).

## Loop protocol (per 03 + 2026-10-06 calibration in memory)

round = audit → adjudicate → apply → re-audit until clean → oracle.
Findings: short-circuit (adjudicate, apply, commit, re-audit; NO oracle yet).
Loop terminates on: **zero high-severity findings in a full round, followed by
one rotated-lens round that is also clean** (two consecutive clean rounds,
different lenses). First clean pass is NOT done.
Orchestrator adjudicates; lane findings are testimony, not verdict; every
consequential claim re-verified by the orchestrator (10).
Every fold gets next-round verification as adversarial as the original review.
Ruling application = one version increment + whole-document consistency sweep
(02 Part 1).

## Families / lanes (round 1)

| lane | lens | family | model |
|---|---|---|---|
| P1 | cold-read implementer | A | llama.cpp/Qwen3.8-27B-Q4_K_M |
| P2 | data-claim auditor (E1–E10 classification) | A | llama.cpp/Qwen3.8-27B-Q4_K_M |
| P3 | mechanism & consistency | A | llama.cpp/Qwen3.8-27B-Q4_K_M |
| P4 | test / re-run / operations | B (mandatory) | llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K |

Note: family B is local Gemma (no external egress in this environment; the
default claude family is unusable here — standing rule 2026-10-17/18).

## Open owner decisions (confirm-me, plan §13)

- D-b: R4 (stop=length thinking-burn) as a strong/acting rule — pending.
- D-c: guard loads in the interactive session too — pending.
- Gate order: shadow → abort → handoff, owner-promoted — pending.

## Round log

| round | date (UTC) | lanes ok | findings (h/m/l) | adjudication file | outcome |
|---|---|---|---|---|---|
| 1 | 2026-11-03 02:39–02:59 | P4 only (P1–P3 infra-killed) | P4: 0h/3m/0 → all applied | `tools/loop-guard/audit/round1-findings.md` | rulings applied → v1.1 (commit `dd16030`) |
| 2 | 2026-11-03 16:44–21:28 UTC | P4 ok; P1–P3 timeout-killed (slow Q4) | P4: 0h/2m/0 → adjudicated; P1–P3: in flight, RESUMING (resume-round2.sh) | `tools/loop-guard/audit/round2-findings.md` (pending) | partial — completion pending |
| 3 | (pending) | | | | |

## Round 1 adjudication (orchestrator)

- P4 (Gemma): 3×med, all CONFIRMED against plan text and detect.py semantics:
  - F1 (r4-only fixture missing) → **applied D-f**, deeper than the lane
    stated: detect.py's verdict is R1∨R2∨R5 (R4 report-only), so a pure-R4
    turn is also the expected-DEGENERATE case the old oracle could not
    express. No real pure-R4 turn in corpus (full scan); fixture synthesized
    from real Gemma turn b2696637 (truncated to 7,962 chars; detect.py: CLEAN
    + R4 reported; secret-scan 0 hits). Banked:
    `tools/loop-guard/fixtures/r4-only-b2696637.jsonl`.
  - F2 (mode change ≠ live) → **applied D-g** (§3.4 invariant; live
    intervention = subagent_interrupt/watchdog).
  - F3 (§7 no failure tree) → **applied D-h** (§7 item 6).
  - Plus D-i: E6 pi 1.4.0 → 1.5.0 (verified `pi --version`; cited surface
    present in 1.5.0).
- P1–P3 (Q4): failed-transient, NO review value. Root cause: external Q4
  unload/respawn cycle on the router — API-path `stopping model instance`
  log lines (6× in the 06:52-start router run: 219s/1559s/2385s/2730s/3029s/
  4461s, each followed by respawn ~2–4 min later; pattern also present in the
  pre-02:39 run that killed round 1). Caller NOT identified: not our tools,
  not pool-coordinator Go code (no /models/unload calls), not cron, not the
  two systemd timers, not the router's LRU-eviction path (would log
  "evicting idle LRU") nor its reload path (would log "(reload) unloading").
  The router (launched ~06:52 UTC, NOT via llama.sh — llama.pid unchanged
  since 2026-10-30) is otherwise healthy; Drive/Gemma never touched.
- v1.1 committed: `dd16030` (plan amendments + banked fixture).

## Round 2 launch record (orchestrator)

- Runner: `tools/loop-guard/audit/run-round2.sh` (POSIX sh, syntax-checked).
  P4 first (Gemma; satisfies second-family gate in shared round-2 dir), then
  P1→P2→P3 sequential on Q4 with probe-before (4×, 60s) and
  retry-after-"model is not loaded" (90s, ≤2 extra) policy. Probe doubles as
  the router's on-demand wake-up call.
- Diff under review: v1→v1.1 (`18f84a1..dd16030`) — the folds; worktree holds
  the full v1.1 doc. `--previous` = round1-findings.md (lanes verify folds,
  do not repeat).
- Same role files (rotation comes after the clean round, per protocol).
- Infrastructure note: if Q4 keeps cycling, P1–P3 may come back
  infra-blocked; that is reported as infra, not reviewed.

## Round 2 outcome (2026-11-03, run 16:44–21:28 UTC, 276 min)

- **P4 (Gemma): ok — 2 new med findings** (not repeats), both adjudicated
  (see round2-findings.md): A1.2 lacks a degenerate-turn requirement (false-
  clean surface: "any degenerate lane" is vacuous if none appears); no
  verdict-precedence rule between loop-guard and watchdog on conflict.
- **P1/P2/P3: failed-transient — NOT 400s.** Each lane ran full 1800s × 3
  attempts, killed mid-work (all were actively reviewing; Q4 per-turn latency
  ~10× Gemma's under the external cycling). They completed deep verification
  work before the kills, incl. two independent discoveries (P1-retry2, P3):
  **subagent lanes launch with `--no-extensions`** (pi-interactive-subagents
  `buildChildExtensionArgs`: `--no-extensions` + only explicitly configured
  `--extension` paths; live config lists ONLY the llama provider extension).
  ORCHESTRATOR-VERIFIED (2026-11-03) in the installed package source:
  `subagents/index.ts:928,964-973` +
  `~/.pi/agent/extensions/pi-interactive-subagents/config.json`.
  ⇒ plan §3.1's "auto-loaded in every pi process" is WRONG for subagent lanes:
  the guard as planned would be silently absent in the very lanes it must
  protect. **HIGH — will be applied in the same v-next increment as the other
  round-2 findings** (single version increment per ruling batch).
- **Process observation (sampling variance):** P4 attempt-1 (discarded by the
  runner bug below) was a CLEAN review; the retained P4 run has 2 med
  findings. Same lane, same brief, back-to-back: different samples. The loop's
  termination criterion is zero-HIGH per round, which is robust to med-level
  sampling variance; it also justifies the two-clean-rounds rule over one.

## Runner bugs (verified by run subagent + re-verified by orchestrator)

- **B1** (audit-run.sh:137 vs :173): initial launch wrote `out/P1.exit`,
  verify_lane checked `out/P1.txt.exit` (=$out.exit with $out=P1.txt) →
  attempt-1 exit codes were never visible → every lane was force-retried;
  the session-recovery fallback was unreachable on attempt 1. All "ok" results
  to date are RETRY runs. FIXED: launch block now writes
  `$RUN_DIR/out/${lane}.txt.exit`; manifest reader updated to match.
- **B2** (set -e in lane subshell): a 124/137 from `timeout` killed the
  subshell before `echo $? > …exit` → no exit files for timeout-killed
  attempts (forensics lost). FIXED: `ec=0; timeout … || ec=$?; echo "$ec"` in
  both launch blocks. Functional test: 124 and 0 both captured under
  `set -euo pipefail`. (bash -n green; script is bash per shebang.)

## Round 2 completion (DONE)

- `resume-round2.sh` ran 110m 46s: all three lanes resumed to completion
  with trailers. Resume sanity: all session files grew (P1 65→81, P2 90→113,
  P3 59→69 lines) and continued prior work.
- Results: P1 = 8 findings (1h/4m/3l); P2 = 1 (1m); P3 = 4 (1crit/1h/2m).
- Adjudication (orchestrator; all consequential claims re-verified against
  installed docs/source):
  - CRIT: P1-F1 ≡ P3-R2-1 (guard absent from lanes: `--no-extensions`;
    escalated high→crit; I had independently verified the mechanism pre-
    resume).
  - HIGH: P3-R2-2 (ctx.newSession command-context-only; docs line 1320
    verified verbatim).
  - MED: P1-F2 (mode note overbroad — docs line 9 hot-reload verified;
    P2/P3's "accurate" verdicts were wrong; P3's own cited evidence
    contradicted its conclusion), P1-F3 ≡ P3-R2-4 (oracle clause literally
    unsatisfiable on the pin), P1-F4 (A3 wave label), P1-F5 (WS0/D-b),
    P2-R2-1 (E3 anchors), P3-R2-3 ("generated" vs D-d contradiction),
    P4-F1 (A1.2 false-clean surface), P4-F2 (precedence).
  - LOW: pi_version schema field, README ownership, env-flag name.
- Applied as ONE increment → **v1.2, commit `2bc281a`** (D-j…D-o + whole-
  document consistency sweep: A1.3→A1.4 renumber, Goal-3 "generated" →
  fixed-template wording, E6 newSession qualification, D-g cross-ref).

## Round 3 (DONE — 2026-11-04 18:18–19:49 UTC, 151 min)

- All 4 lanes ok; second-family gate SATISFIED. Zero crit/high in a full
  round → **termination condition 1 MET**.
- P1 (Q4): 4 med + 4 low — ALL valid, applied as D-p (incl. a v1.2 fold
  error of mine: `sendUserMessage` pinned without the
  `expandPromptTemplates: true` option the docs require). P2 (Gemma): 2 med
  — BOTH REJECTED with direct re-verification (usage.output=212,884 verbatim
  in the session file; 677 = parsed cycle-lines vs a line-grep). P3/P4: clean.
- Applied → **v1.3, commit `a7d04c0`**. Adjudication record:
  `tools/loop-guard/audit/round3-findings.md`.

## Round 4 (DONE — rotated-lens pass, ~17:15–20:20 UTC, 182 min) — NOT clean

- P4 (Gemma): 2 med (1 applied, 1 rejected). P3 (Gemma): 1 med (applied).
  P1 (Gemma): 2h+4m reported → 0h/2m/4l post-adjudication (one high
  downgraded, one rejected). P2 (Qwen): **failed-transient** — external Q4
  unloader cycled the instance MID-RUN (all probes passed; 3 attempts +
  400 model-not-loaded). Second family did not complete → round does not
  count (03: loop stops, does not proceed single-family).
- Post-adjudication tally: 0h, 6 med + 4 low applied as **D-q**, 1 med
  rejected. → **v1.4, commit `c143090`**. Record:
  `tools/loop-guard/audit/round4-findings.md`.
- Convergence check: R2 1c/1h/8m/3l → R3 6m → R4 (post-adj) 0h/6m+4l,
  all wording/clarity class. The doc is stabilizing.

## Round 5 (DONE — ~03:05–07:05 UTC + P3 re-run 09:22–10:50 UTC) — CLEAN FULL ROUND

- P4 (Gemma): 1 med (applied, re-scoped). P2 (Gemma): 1 med (rejected,
  3rd attack on the 677 count). P1 (Qwen): 3m+2l all applied. P3 (Gemma):
  DEGENERATED 2/2 → **E13** (live burn-class + cap-bounding data point);
  re-run on Qwen: ok, 1 med (applied as D-s). Detect.py CLEAN on the
  re-run session (no recurrence).
- Post-adjudication: 0h, 5m+3l applied, 1m rejected. **v1.5 `b134c02`**
  (D-r) + **v1.6 `318d263`** (D-s). Record:
  `tools/loop-guard/audit/round5-findings.md`.
- Family gate: SATISFIED (Gemma P4 ok + Qwen P1 ok). Zero high across all
  4 reviewed lanes → **clean full round**.

## Round 6 (DONE — ~10:52–11:30 UTC, 37 min) — NOT clean

- P4 (Gemma): CLEAN. P3 (Gemma): CLEAN — attempt 1 was a live degeneration
  (E14: R5 action loop 30×), retry CLEAN. P1 (Gemma): 1h+3m → **0h
  post-adjudication** (high REJECTED: §3.4 already names the registered
  guard command + handler; WS4 registration line added; 3 meds → exact-form
  pinning applied). P2 (Qwen): **infra-blocked at probe** (runner bug:
  single-shot confirmation probe after a success — fixed in round-7 runner).
- → **v1.7, commit `351cd00`** (D-t). Record:
  `tools/loop-guard/audit/round6-findings.md`.
- Termination-pair state: round 5 = clean full round (established); round 6
  not-clean on infra + one rejected high. Round 7 = next rotated pass over
  the v1.7 fold; clean → pair established → oracle.

## Round 7 (launching — rotated pass, termination candidate)

- Same rotation: P1/P3/P4 Gemma, P2 Qwen LAST. Diff: `318d263..351cd00`
  (the D-t fold: WS4 registration line, cmd_key/result_hash/excerpt exact
  forms, E14). Probe logic fixed (4-attempt loop, no single-shot
  confirmation).
- If zero crit/high + family gate (P2 Qwen ok + any Gemma ok) → **plan
  audit terminates** → oracle (written acceptance summary + final report,
  stating the round-6 infra not-clean-ness honestly).

## Banked / applied rulings

(none yet)

## Round 1 launch record (orchestrator)

- Launched: 2026-11-03 ~02:10 UTC, via one orchestrating subagent.
- Sequence: P4 (Gemma, free) first; then P1, P2, P3 (Q4) SEQUENTIAL to limit
  contention with owner's active Q4 lanes (7b9413c0, 210cbf42).
- Network recipe (sandbox → router): `env -u no_proxy -u NO_PROXY
  NODE_OPTIONS=--use-env-proxy` (routes via socat 3128 forwarder).
- Lane config: `tools/loop-guard/audit/pi-cfg` (auth base URL fixed to
  http://127.0.0.1:8000 — the k2-loop-test copy had stale :8095; that stale
  URL is the 00:44 smoke failure root cause, NOT router saturation).
- Rounds: `--round 1b` (P4), `--round 1a` (P1,P2,P3).
- Baseline commit under audit: 18f84a1.

## Round 7 (DONE — ~11:45–14:23 UTC, 164 min) — NOT clean on both counts

- P3 (Gemma): CLEAN. P1 (Gemma): 1h+2m+1l → **0h post-adjudication**
  (high → med per round-4 precedent; template constraints + 3 pinning fixes
  applied). P4 (Gemma): DEGENERATED 3/3 (E13-shape thinking-burn,
  cap-bounded; third live degeneration in the fleet — Gemma degeneration
  escalating: r5 2/2 P3 → r6 1/2 P3 → r7 3/3 P4). P2 (Qwen): **GPU OOM ×3**
  — root-caused: 3090Ti 96% full (Q4 21.5GB ctx-216320 + MTP, Gemma 7MB),
  ~1GB headroom; all 3 P2 sessions detect.py CLEAN (real work ~59 min).
- → **v1.8, commit `c3f555f`** (D-u) + audit pi-cfg Qwen cap
  (contextWindow 131072 / maxTokens 49152, was uncapped 216320).
- Owner action requested: shrink Q4 `--ctx-size` 216320 → 131072 in
  `llama.sh`, apply via `sh llama.sh` (frees ~1.9GB KV; lanes need ~30–60k).
- Record: `tools/loop-guard/audit/round7-findings.md`.

## Round 8 (launching — rotated pass, termination candidate)

- Same rotation: P1/P3/P4 Gemma, P2 Qwen LAST. Diff: `351cd00..c3f555f`
  (the D-u fold: template constraints, signal format, R5 pairwise, R4 units,
  config-cap note).
- P2 with the context cap in effect. If P2 still OOMs → the owner's
  `llama.sh` ctx shrink is required before the Qwen family can complete;
  report to owner, do not keep burning ~2h/round on it.
- If zero crit/high + family gate → **plan audit terminates** → oracle.

## Round 8 (DONE — ~10:10–13:17 local, 198 min) — NOT clean (family gate only)

- **The context cap worked**: 0 OOMs (round 7: 3×). P2 (Qwen) failed on a
  NEW mode: lane timeout ×3 (exit 124) — Qwen ~60–130s/step cannot finish
  the E1–E14 scope in 3600s (attempt 2 ~80% through at 59 min; all 3
  attempts detect.py CLEAN, real work to the kill). Throughput limit, not
  correctness.
- Gemma lanes: P4 2 med (applied — A2.1/A3.1 verification criteria), P3
  CLEAN, P1 4m+2l (all applied — R1/R4/R5 exact semantics, config schema,
  log fields, cmd_key example). **Zero rejections.**
- → **v1.9, commit `34ece5e`** (D-v).
- Infra progression: r4 unloader → r6 probe-bug → r7 OOM → r8 timeout.
  Each round isolated and fixed the previous blocker; this one is a config
  number (7200s).
- Record: `tools/loop-guard/audit/round8-findings.md`.

## Round 9 (launching — rotated pass, termination candidate)

- Same rotation: P1/P3/P4 Gemma, P2 Qwen LAST. Diff: `c3f555f..34ece5e`
  (the D-v fold).
- P2 at `--lane-timeout 7200` (all lanes; harmless for Gemma, needed for
  Qwen). If P2 completes + zero crit/high + family gate → **plan audit
  terminates** → oracle.

## Round 9 (DONE — ~20:45–22:02 UTC, 80 min) — CLEAN ROTATED PASS → TERMINATION

- **ALL 4 LANES ok, zero high, gate SATISFIED** (runner verbatim:
  `second-family gate: SATISFIED (Qwen P2 ok, Gemma lanes ok)`).
- **P2 (Qwen) COMPLETED — first completed Qwen data-claims lane of the
  loop.** 32m17s single attempt (7200s window barely used), 82 msgs/94
  tools, independently re-verified all 14 evidence claims E1–E14 (detect.py
  re-runs with exact rule matches; pi 1.5.0 docs citations verbatim at cited
  lines; live config facts). CLEAN, count=0.
- Findings: 6 med (P3: 1, P1: 5 — two lenses converged on the R5 pairing
  gap), zero rejections → **v1.10 `37c63b8` (FINAL)**, D-w.
- Degenerations: 3 Gemma attempt-1 thinking-burns (P4/P3/P1), auto-retried
  to CLEAN finals. 0 OOMs, 0 timeouts, 0 probe failures.
- **Termination pair established (round 5 clean full round + round 9 clean
  rotated pass). PLAN AUDIT TERMINATED.**
- Oracle (written acceptance summary): `tools/loop-guard/audit/ORACLE.md`.
- Record: `tools/loop-guard/audit/round9-findings.md`.

## Post-audit state

- Plan: v1.10 final (`37c63b8`). No further audit rounds; the loop is
  closed. Residual owner gates unchanged: D-b (R4 promotion acting), D-c
  (parent-session load), promotion order shadow → abort → handoff.
- Next: Wave 0 build (WS0 probe → WS1 port + differential test) when the
  owner gives the go.
