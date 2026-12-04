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
> too." (Confirmed in installed source — E16; confirmed live — E17.)

Plan of record: `plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md` **v1.13.15** (audit-
terminated; post-audit owner folds D-x/D-y/D-z/D-aa applied; WS0 probe evidence
E17 + D-ac folded as v1.13.2; implementation review folds D-ad/D-af/D-ae/D-ag
applied — Wave 0 BANKED 2026-11-06; WS2 A1.3 bait redesign + snapshotter/
safeHandler label fixes folded as **D-ai** (v1.13.7); WS2 review round 1
findings — R4 1 med REJECTED (direct verification), R6 5 med ALL APPLIED —
folded as **D-aj** (v1.13.8); WS2 review round 2 findings — R4 1 med REJECTED
(tlen semantics; ambiguous header comment clarified), R6 4 findings ALL APPLIED
(+ untracked detect.py reference committed into the tree) — folded as **D-ak**
(v1.13.9); WS2 review round 3 findings — **R4 CLEAN (count=0)**, R6 3 findings
(1 med + 2 low) ALL APPLIED — folded as **D-al** (v1.13.10); WS2 review round 4
findings — R4 2 (1 high APPLIED: watchdog mark_done race → append-only markers;
1 med REJECTED as chimera: `$T` appears nowhere in watchdog.sh), R6 3 ALL APPLIED
— folded as **D-am** (v1.13.11); WS2 review round 5 findings — **R4 CLEAN
(count=0, second consecutive)**, R6 2 med BOTH APPLIED (+ a real uutils
`date -d ""` bug caught by the new selftest) — folded as **D-an** (v1.13.12);
WS2 review round 6 findings — **R4 CLEAN (count=0, third consecutive)**, R6 1
med APPLIED (deadline + escalation branches got unconditional positive cases,
mutation-proven) — folded as **D-ao** (v1.13.13); WS2 review round 7 findings —
R4 1 med REJECTED (chimera: no created-vs-wake comparison exists in the code),
R6 2 med BOTH APPLIED (CREATED guard's protective direction + fixed-clock date
shim; LAST_WAKE newest-wins pinned) — folded as **D-ap** (v1.13.14); WS2 review
round 8 findings — **R4 CLEAN (count=0)**, R6 1 med APPLIED (the shim's own
interception got an exact-baked-epoch self-assertion + passthrough drift pin)
— folded as **D-aq**, plan v1.13.15, 2026-11-07).

## Workstream table

| WS | name | wave | brief | oracle | status | banked commit |
|---|---|---|---|---|---|---|
| WS0 | probe-events | 0 | `impl/WS0-BRIEF.md` | `PROBE-RESULTS.md` (items a–f answered) + `check-probe-artifacts.sh` (executable oracle, incl. deterministic selftest + fail-capability) | **PROBE COMPLETE (runs 2–5; all items answered; E17 + D-ac folded as v1.13.2)** — review rounds 1+2 findings adjudicated + applied (D-ae, D-ag: oracle env-independent, vacuous (d) fixed, negative invariants, deterministic state-machine selftest, oracle fail-capability). **Second-family gate SATISFIED (round 2: R4 ok + R6 ok).** | `2dd85ea` (D-ae) → `f323d68` (r2 R4 adjudication) → `a1b26a2` (D-ag: r2 R6 findings) |
| WS1 | port-detector | 0 | `impl/WS1-BRIEF.md` | differential test green, 12 fixtures + selftest (58 cases) | **BUILT + ORACLE GREEN (12/12 fixtures + selftest)** — review rounds 1+2 findings adjudicated + applied (D-ad, D-af); re-review r3 R4 (Gemma) CLEAN count=0, R6 (Qwen) 4 med applied in D-ag. **Second-family gate SATISFIED.** | `127d458` (D-ad) → `b8800fc` (D-af) → `a1b26a2` (D-ag: r3 R6 findings) |
| WS2 | wiring (report-only) | 1 | `impl/WS2-BRIEF.md` | A1 (`check-ws2.sh` executable oracle) | **BANKED (2026-11-07, bank commit below; plan v1.13.15).** Review rounds 1–9 complete: R6 findings 5→4→3→3→2→1→2→1→**0**, R4 clean in rounds 3, 5, 6, 8, 9 (rounds 4 and 7 had watchdog/runner findings, adjudicated: 1 high applied, 1 chimera rejected, 1 chimera rejected). Folds: D-aj, D-ak, D-al, D-am, D-an, D-ao, D-ap, D-aq. Round 9 = first double-clean (both families count=0; R6: "no medium-or-above coverage seam left open"). Pre-review commit `bbd8d07`. A1: A1.1 13/13 fixtures (incl. new `tmax-multithink`) + parity (19 cases); A1.2 3 real lanes (zero actions/errors, ms wall recorded + bounded); A1.3 scripted-model DEGENERATE evidence (D-ai) with run-local session-tied signal blocks + scripted wall bound (< 30 s; actual 0.031/0.002 s); 3 live-bait negative controls; A1.4 kill-test green; A1.5 watchdog selftest (10 cases + shim self-checks, all mutation-proven); decision rule 7 vectors; snapshotter 3 cases; dual fail-capability mutations; secret-scan 0/167. A1: A1.1 13/13 fixtures (incl. new `tmax-multithink`) + parity (19 cases); A1.2 3 real lanes (zero actions/errors, ms wall recorded + bounded); A1.3 scripted-model DEGENERATE evidence (D-ai) with run-local session-tied signal blocks + scripted wall bound (< 30 s; actual 0.031/0.002 s); 3 live-bait negative controls; A1.4 kill-test green; harness selftests (decision rule 7 vectors + snapshotter line selection); dual fail-capability mutations. **Review r1: R4 (Gemma) 1 med REJECTED (misattributed detect.py's pinned multi-toolCall semantics — direct verification: identical outputs); R6 (Qwen) 5 med ALL VALID, ALL APPLIED (D-aj: tmax per-block drift fixed+mutation-proven; decision-rule selftest; fail-capability holes closed; snapshotter testable; scripted wall bound). Second-family gate SATISFIED.** Bank after round 2. | — (pending) |
| WS3 | nudge-abort | 2 | `impl/WS3-BRIEF.md` | A2 (`check-ws3.sh` executable oracle + `a2-check.py`) | **IMPLEMENTED; review round 1 (D-as, 4/4 applied) + review round 2 (D-at, 2026-12-02..04, 3 FAMILIES per the expanded rule — owner: deepinfra as subagent + claude binary): R6 (Qwen, primary) 3 findings incl. 1 HIGH; R4 (DeepInfra draw `DeepSeek-V4-Flash-0731`, logged seed 1795651002435) 1; R5 (Claude `claude -p`, $1.86) 2 — the HIGH (midstream watcher bypassed the scope gate — acting on `watch: off` sessions) TRIPLE-CONVERGED + orchestrator-reproduced. ALL APPLIED, 0 rejected: scope gate on the watcher (per-message cached scope; lane a26c) + cut-timer identity (message_end clearTimeout + fire-time check; a21d's reply now streams ~200 ms signal-reactive — a stale timer aborts it) + natural-stop `cut: none` branch both directions (lane a21e) + report-only inertness on the thinking class (lane a26d). A2 oracle now: 17 lanes + 4 selftests + 11 fail-capability mutations (8 artifact + 3 CODE-level: mutate index.ts → lane RED → restore byte-identical), GREEN. Review round 3 (convergence pass, 2026-12-04, D-au): R6 (Qwen) 1 med + R4 (DeepInfra draw `DeepSeek-V4.1-Flash-1017`, logged seed 1795803982825) 2 med + 1 low — 4 unique findings, ALL APPLIED, 0 rejected: (F-1, med, R6+R4 CONVERGED) the round-2 scope-cache fix was applied incompletely — the per-slice `mid` reassignment dropped `scope`/`gen`, so the cache was DEAD (scope recomputed per ~10 ms delivery slice on the hot path) + latent TS2739 → one-line carry + cadence pin (config parsed exactly once across two slices — the counting technique committed as the new action-gate vector, proven RED on the round-2 state); (F-2, med) `run-scripted.sh` discarded the lane's exit status — the oracle's "exit 0" was VACUOUS (stub pi exit 7 → runner exit 0; a hung lane 124 would pass) → runner propagates `exit $RC` + per-lane EXPECTED exit (banked evidence first: a22/a23/a27 end `stopReason: aborted` → pi exits 1, the other 14 → 0); (F-3, med) the round-2 cut-timer `message_end` half was DEAD — reference comparison against objects that are never the same (the loop emits `message_update` with a `{...partialMessage}` COPY and `message_end` the separate `finalMessage`, agent-loop.js:309,325); the only live protection was the fire-time `msgGen` check bumped INCIDENTALLY by the nudge's `message_start` → both halves now key on the GENERATION (dead `cutMsg` reference deleted; half 1 = the cut message's own `message_end` — the only assistant message whose end arrives while the generation is still the cut's; half 2 = the fire-time check; M10 updated, re-proven RED); (F-4, low) the midstream `canActPure` site passed LITERAL `pendingAction:false/actedThisTurn:false` while turn_end passes the real values → now passes the real values (behavior-neutral, drift-eliminated). R5 (Claude) INFRA-FAILED: 401 OAuth token expired ($0.00 — not a review; owner re-auth + re-run over the same object required). A2 oracle now: 17 lanes (with real per-lane exit assertions) + 4 selftests (action-gate: 6 vectors + scope-cache cadence pin + wiring pin) + 11 fail-capability mutations, GREEN.** Action path live in `index.ts`: per-turn-delta action trigger (R1/R2/R4/R5; R3 never), midstream cut (R1 tile ≥5 / burn-watcher >4000 chars, no tool/text) + R5 boundary cut via `ctx.abort()` (scheduled outside the delivery stack; the scripted provider reacts to `options.signal` exactly as a real provider cancels its request — banked WS0 probe shape: aborted partial + `errorMessage "Operation aborted"`), nudge prose verbatim from the aborted run's `agent_settled` (E17), abort→fail-open (no re-arm; the midstream watcher honors it too), `recurrence<0` → direct abort, signal = the session's last ACTION decision (residue lines don't overwrite), post-mortem `loop-guard-state.json` (never consulted). Scripted models: `r1-recover` (midstream nudge+recover), `r2-burnlong` (burn-watcher: 6000 chars of all-unique tiles — the 5200-char version raced the stream end and did NOT truncate; proven, not assumed), `r1-burn-slow` (escalation, never complies), `r5-noncomply` (A2.7: answers the nudge with text yet re-emits the bait — a text-only STOP answer would end the run and never produce the "next degeneration"), `clean-think` (A2.4b false-positive control: legit 1500-char thinking + tool + stop, zero actions). A2: a21a 9 asserts, a21b 8, a21c 7, a22 6, a23 6, a24 4, a24b 6, a25a 2, a25b 2, a26a 2, a26b 2, a27 8 + predicate selftest (5 vectors) + bait/decision selftests + 3 fail-capability mutations (nudge-removed session RED; abort→second-nudge flip RED; injected action in healthy lane RED). A1 oracle re-verified GREEN after every change. | — (pending) |
| WS4 | handoff | — | DEFERRED (D-y) | — | DEFERRED | — |
| WS5 | metrics | 3 | (optional, if traffic warrants) | — | OPTIONAL | — |

## Wave status

- Wave 0 (WS0 + WS1, parallel — no dependency between their outputs): **BANKED 2026-11-06** (both workstreams: review rounds complete — round 2 R4 (Gemma) ok + R6 (Qwen) ok for BOTH, all findings adjudicated and applied (D-ae/D-ag), oracles green — `check-probe-artifacts.sh` GREEN in the no-`/dev/fd` environment and `diff-test.sh` GREEN (12/12 + 58-case selftest) — named commits in the workstream table). Details of the round-1/round-2 history below (stale as of the round-2 close; the workstream table above is current).
  - WS0: probe complete; review round 1 complete — R4 (Gemma) CLEAN
    (NO FINDINGS), R6 (Qwen) 1 high + 4 med (all genuine, all applied or
    scoped, D-ae): the HIGH was decisive — the D-ac send-point decision had
    rested on run-2 artifacts the old runner's `rm -rf` destroyed; the
    negative control is now regenerated in-tree (fresh, assertion-gated), the
    prose oracle has an executable twin (`check-probe-artifacts.sh`), the
    runner is fail-capable (per-run subdirectories; exit 1 on sequence
    divergence), the subagent predicate is dual-signal with a committed env
    dump, and the no-compliance branch moves to a deterministic scripted-model
    A2.7 test (re-rolling a 26B model is not a test).
  - WS1: built; review round 1 complete — 4 med + 1 low (all genuine, all applied, D-ad):
    pyNum float repr now CPython-compatible (documented residual = JS int/float
    ambiguity), autojunk branch pinned (the "inert" comment was false), R5
    boundary (run 4/5, ratio 0.85) pinned by 3 synthetic fixtures + selftest
    cases, make-fixtures sanity gate hardened, oracle now runs selftest +
    manifest MAPPING check. Oracle after fold: `DIFF-TEST: GREEN (9/9 fixtures
    + selftest)`.
  - **NEXT:** negative-control regeneration run (ws0-probe-neg2) + one fresh
    positive run under the reworked runner → `check-probe-artifacts.sh`
    GREEN → commit (D-ae) → re-review round (both WS0 and WS1 — the applied
    folds get next-round verification as adversarial as the original review).
    Findings are testimony; consequential claims re-verified before applying.
    Bank WS0/WS1 only after a clean (or adjudicated) round: review lanes ok
    + oracle green + named commit recorded here. Then Wave 0 closes →
    WS2/WS3 per plan; the nudge send point is `agent_settled` (E17/D-ac),
    not turn_end (dropped — negative control now banked IN-TREE).
- Wave 1 opens on: `PROBE-RESULTS.md` (WS0 bank) + `detector.ts` + green
  differential test (WS1 bank).
- Wave 2 opens on: Wave 1 bank (A1 green).

## Banked commits

(none yet)

### Commits so far (not banks — banking requires review-clean + oracle green)
- `23f394c` — loop scaffold: this state file + WS0/WS1 briefs
- `f2f0033` — WS0 probe (events + runner, phase fix) + WS1 port & fixtures
- `3726c5d` — detector.ts record moved into repo (D-ab, symlink at extension
  path); plan v1.13.1; brief/state updates
- `4d88763` — impl review runner: WS1 round 1 (R4 Gemma + R6 Qwen, second-family gate)
- `cf2a91b` — WS0 complete: PROBE-RESULTS.md oracle (E17) + plan v1.13.2 (D-ac:
  nudge send point = agent_settled; turn_end send = dropped negative control;
  boundary abort = 1× stopReason "error"; PI_SUBAGENT_NAME predicate; CLI flags
  rejected) + loop-state
- `0a34769` — impl review runner: WS0 round 1 (R4 Gemma + R6 Qwen, Qwen-overlap gate)
- `f65fca2` — impl runners: fix RUN_DIR path (audit-run uses round- prefix)

## Open owner decisions

None — all confirm-mes resolved by owner direction 2026-11-04/05 (plan §13).
Remaining owner action is the post-Wave-2 flip `degradation_watch: off → on`
(pre-committed via the D-c yes).

## Round outcomes

(round = audit → adjudicate → apply → re-audit until clean → oracle, per WS)

### WS0 probe runs (2026-11-05, pre-review)
- **run-1** (pre-fix baseline): completed one natural turn (thinking 9,343 +
  text 13,339 chars, stopReason=stop), idled to the 600 s watchdog — the
  nudge/abort sequence never executed. ROOT CAUSE (authoring defect in the
  probe itself — 02's fold-defect class, caught live before review): the
  threshold/abort logic is gated on `phase === "burn"`, but no code path ever
  set `phase` to `"burn"` (it stayed `"init"`). Fixed: first assistant
  `message_start` arms the burn phase (explicit arm step, no implicit phases).
  VALUABLE DATA SAVED: streaming DOES expose thinking deltas
  (`thinking_start`/`thinking_delta`/`text_delta` with `delta` + growing
  `partial`); `turn_end` raw keys confirmed.
- **run-2**: mid-stream cut at thinkingChars 2528 (612 deltas) → aborted turn
  (`outcome: aborted`) → nudge sent from the `turn_end` boundary handler →
  **SILENTLY DROPPED** (no session line, no turn; idled 600 s to the watchdog).
  Negative control banked.
- **run-3**: cut → nudge sent from the `agent_settled` handler → **fresh turn
  in the same session, first token 608 ms after the send** — the recovery
  hinge WORKS. Model answered with text (pasted the expected command output)
  instead of a tool call → boundary abort not exercised; nudge text revised.
- **run-4** (full chain): cut (thinkingChars 2504, 619 deltas, call wall 1 ms)
  → settled nudge (3 ms after abort begin) → compliant turn (thinking 7,065
  chars → bash tool call → toolResult `MAIN-NO-SUBAGENT-ENV / probe-toolcall`)
  → boundary `ctx.abort()` in turn_end (wall 0 ms) → **exactly 1 extra
  `turn_end`: outcome=error, stopReason=error, EMPTY content** →
  `agent_settled(aborted: true)` → clean shutdown. 39.6 s wall.
- Item (e): spawned lane `ws0-e-subagent-lane` — child env has
  `PI_SUBAGENT_NAME` (+ID/SURFACE/SESSION/ACTIVITY_FILE), main session does not
  ⇒ predicate = `Boolean(process.env.PI_SUBAGENT_NAME)`.
- Item (f): `pi --definitely-not-a-flag --print hi` → `Error: Unknown
  option`, exit 1 ⇒ overrides are env vars + `/degradation` only.
- Oracle: `tools/loop-guard/PROBE-RESULTS.md`; folded into the plan as **E17**
  + **D-ac** (v1.13.2, `cf2a91b`).

### WS1 review round 1 (2026-11-05)
- Lanes: R4 (Gemma) + R6 (Qwen) — second-family SATISFIED. Both ok.
- R4: 1 med (pyNum float: `pyNum(1.0)` → "1" vs Python "1.0" — cmd_key
  divergence on float args).
- R6: 4 med + 1 low — (1) same pyNum seam, comment provably false, float path
  zero-coverage (1e-5 → JS "0.00001" vs Python "1e-05"); (2) autojunk
  "inert" comment false (tool name unsliced → keys can reach >= 200 chars) —
  port verified bit-identical to CPython by R6 on 4 adversarial pairs;
  (3) R5 firing boundary (run 4 vs 5; ratio just below/above 0.85) unpinned;
  (4) make-fixtures sanity gate didn't enforce the manifest's claims (R2/R3/R4
  lines, R5 run value); (5) oracle never ran the selftest; manifest
  cross-check count-only.
- Adjudication: 0 rejected, 0 downgraded — all genuine; both pyNum findings
  independently corroborated across families.
- Applied as D-ad (plan v1.13.3): pyFloat/pyExp CPython-compatible float repr
  (19-case FLOAT_TABLE + 4 direct-branch cases + 4 labeled-residual cases in
  the selftest); autojunk comment corrected + 3 CPython-pinned cases; 3
  synthetic R5-boundary fixtures; selftest ratio cases on both sides of 0.85;
  make-fixtures gate asserts R2/R3/R4 lines + R5 run values; diff-test runs
  the selftest + manifest MAPPING check. Oracle: GREEN (9/9 + selftest);
  secret-scan 0 hits.
- WS0 round 1 (for the record): R4 (Gemma) CLEAN (NO FINDINGS, count=0); R6
  (Qwen) pending (gated behind the WS1 round for Qwen-overlap VRAM safety).

### WS1 review round 2 (2026-11-05) — re-review of the D-ad fold
- R4 (Gemma): **CLEAN — NO FINDINGS**.
- R6 (Qwen): **4 findings, 1 high — all genuine, all applied (D-af, 0 rejected)**;
  each was mutation-tested by the lane (change the code, run the oracle, show
  it stays GREEN). The class: the oracle is only as strong as the target it
  points at and the cases it runs.
  - **F1 HIGH (applied)**: `diff-test.sh` hardcoded
    `DETECTOR=/home/sid/.pi/agent/extensions/loop-guard/detector.ts` — an
    ABSOLUTE SYMLINK to the original repo — so from any worktree (i.e. every
    audit review lane) the oracle silently tested a DIFFERENT file than the
    one under review. Mutation-proven: R5 `>= 5` → `>= 99` in the worktree,
    oracle still GREEN. Applied: both paths now `$HERE`-relative
    (`$HERE/detector.ts`, `$HERE/../k2-loop-test/detect.py`) with a loud
    preflight (`FATAL ... exit 2` if missing). Verified: the same mutation in
    the working tree now fails the oracle 5 ways.
  - **F2 MED (applied)**: the R1-gate/R2/R3/R4 numeric constants (300/8000/
    4000×2/50) were one-sidedly pinned (the round-1 fixtures pinned R5 only).
    Mutation-proven: 8000 → 9999 left the oracle GREEN. Applied: 12
    selftest cases through the exported `evaluate()` — both sides of every
    constant plus the text<50 side conditions. Verified: 8000 → 9999 now
    fails the selftest 2 ways.
  - **F3 MED (applied)**: R5 pairing semantics (last-toolCall-wins,
    pending reset, exact-result equality) — every round-1 fixture had
    exactly ONE toolCall per assistant message, so none was exercised;
    first-toolCall-wins mutation invisible. Applied: 3 synthetic fixtures
    (r5-multitoolcall — bestCmd pinned to the BETA key, so a first-wins port
    shows `alpha`; r5-nopending — orphan toolResult emits no item;
    r5-result-diff — 1-char-different results stay CLEAN) + the manifest
    rows + the EXPECTED dicts + the sanity-gate bestCmd check.
  - **F4 MED (applied)**: pyStr's escape table (quote/backslash/\n/\t/
    control \u00XX/BMP non-ASCII/surrogate pair) had zero test vectors.
    Applied: 2 selftest vectors pinned against CPython `json.dumps`
    (captured live: `a"b\c\nd\te☃𝕏` → `"a\"b\\c\\nd\\te\\u2603\\ud835\\udd4f"`;
    `a\x01b` → `"a\\u0001b"`). Verified: disabling the control-char
    branch now fails the selftest 2 ways.
- **ORACLE (post-fold)**: `DIFF-TEST: GREEN (12/12 fixtures + selftest)`;
  selftest = 58 cases (44 + 14 new); fixture sanity gate green incl. the
  bestCmd pin; secret scan 0 hits.
- **FOLD-INCIDENT (honest record)**: while mutation-testing the fold I used
  `git checkout -- detector.ts` as the "restore" step — which reverted the
  file to HEAD and **wiped the uncommitted F2/F4 selftest additions**
  (caught only because a later selftest showed 44 lines instead of 58).
  Re-applied, and the remaining mutation tests used backup/restore
  (`cp` to /tmp) instead of git. Lesson: `git checkout --` is a DESTROY
  operation on uncommitted work; mutation tests restore from a copy; and
  commit the fold BEFORE mutation-testing it.
- **NEXT**: re-review round 3 (WS1, 23f394c..D-af commit) + WS0 round 2
  (23f394c..2dd85ea — running as ws0-review-r2b).

### WS1 review round 3 (2026-11-06) — re-review of the D-af fold
- **R4 (Gemma): CLEAN, count=0** ("NO FINDINGS") — the D-af fold passed
  re-review with zero findings.
- **R6 (Qwen): ok, 4 findings, all med, all genuine, all applied (→ D-ag)**:
  - F-1: oracle process substitution → `/dev/fd` dependency REDD it in the
    review-lane sandbox (reproduced on the pristine tree) → captured-variable
    form.
  - F-2: `(d) queued send never delivered` grepped a state line the probe
    never writes (vacuous) → real assertion moved to the SESSION file
    (no `QUEUED-DELIVERED`, no `PROBE-QUEUED-FOLLOWUP`; verified 0/0 in both
    banked sessions).
  - F-3: (a2) "later assistant lines must not also be aborted" was
    comment-only → now counted, `== 1` required.
  - F-4: predicate path form — plan said tilde form, evidence is absolute →
    plan pins the resolved absolute form + WS3 2-vector predicate selftest.
- **Second-family gate: SATISFIED (R4 ok + R6 ok).**

### WS0 review round 2 — R6 re-run (2026-11-06)
- The R6 (Qwen) lane was first infra-blocked by the 60 s probe false
  positive (root cause: main session shares the `--parallel 1` Q4 slot;
  probe queued behind main-session generation — NOT a router unloader). The
  re-run completed: **ok, 3 findings, all med, all applied (→ D-ag)**:
  - F-R6-1: the /dev/fd oracle red (converged with WS1 F-1 independently).
  - F-R6-2: run-5 root-cause fixes were comment-only → `probe-selftest.mts`
    (deterministic fake-`pi` driver; NEG-CONFIRMED + NEG-REFUTED + full POS
    chain; both run-5 mutations proven to fail it; wired into the oracle gate).
  - F-R6-3: oracle lacked the load-bearing negative invariants → no-
    WATCHDOG-FIRED / no-CAUTION / clean-shutdown-label assertions added.
- Note: the lane ran under the sed-mixed runner (round name impl-ws0-r2,
  HEAD b8800fc) — validated as the correct re-review because the WS0 scope is
  byte-identical between 2dd85ea and b8800fc (git diff empty). It reviewed
  pre-f323d68 probe-events.ts (the F2 wording fix postdates the reviewed
  HEAD; the lane did not re-flag it).
- Seam note applied: the oracle's own fail-capability is asserted in-tree
  (mutated positive-run copy must make the oracle exit non-zero).
- **Second-family gate: SATISFIED (R4 ok + R6 ok).**

### D-ag fold (2026-11-06, in progress)
- Applies ALL round-2 findings from both workstreams (8 total: 4 WS1 + 3 WS0
  + 1 shared F-1 counted once): oracle env-independence, (d) session-file
  assertion, (a2) aborted-count, negative invariants, deterministic
  selftest, oracle fail-capability, plan predicate path form + WS3 selftest.
- Plan → **v1.13.6**.
- **NEXT**: secret-scan + commit D-ag; then BANK WS0 + WS1 (review lanes ok,
  oracles green, named commits recorded) → Wave 0 closed → WS2 (wiring,
  report-only A1).

### WS0 review round 2 (2026-11-05) — re-review of the D-ae fold
- R4 (Gemma): **2 findings — adjudicated: 1 REJECTED, 1 applied as wording fix** (no behavior change):
  - **F1 med — REJECTED (chimera)**: claimed `armNoTurnFallbacks` was
    "unreachable" in probe-negative.ts because turn_end sets
    phase="observing" before agent_settled's
    `phase === "await-aborted-turn-end"` check. Verified against both files:
    probe-negative.ts contains NEITHER `armNoTurnFallbacks` NOR an
    "observing" phase NOR that agent_settled check — its only send branch
    (turn_end, `phase === "await-aborted"`) FIRED (run-5b: NEG-SEND-FROM-
    TURN-END-BOUNDARY → NEGATIVE-CONTROL-CONFIRMED). The described constructs
    belong to probe-events.ts, where the agent_settled branch FIRED in run-4
    AND run-6 (state logs: SETTLED-ABORTED-RUN + NUDGE-SENT which=A). The
    finding mixed the two files' phase vocabularies; its failure scenario
    does not exist in either. (The lane's trailer even contained "NO FINDINGS
    (Wait, I found findings. I will report them)." — wavered; testimony
    failed re-verification.)
  - **F2 med — APPLIED (wording)**: the B/C "fallback sends" in
    probe-events.ts are no-ops by the single-nudge guard (`nudgeSent`) —
    TRUE, but by design: a second identical send adds nothing (single-nudge
    budget = the product's derived-state design, D-x). The ladder's signal —
    NO-TURN-AFTER-SETTLED-SEND log lines + HINGE-FAILED shutdown — still
    fires. The "delayed fallback" comment overstated; comment corrected in
    probe-events.ts (both at the ladder description and at the guard).
- **R6 (Qwen): INFRA-BLOCKED — ROOT-CAUSED (2026-11-06, NOT a router
  unloader)**: the Q4 worker is `--parallel 1` (single slot) and THIS MAIN
  SESSION RUNS ON THE SAME Qwen3.8-27B-Q4_K_M (verified: last assistant msg
  model in the session file). While the main session generates, a 60 s
  probe's tiny request queues behind the in-flight generation and times
  out → false "model unreachable" ×4. Evidence: (a) router log has ZERO
  error lines for Q4 across the whole window; (b) Q4 worker pid 3302332
  continuous since 06:07 UTC through both "blocked" windows; (c) a live
  probe during the running lane's activity succeeded with wall=15,352 ms
  (queued); (d) the "blocked" windows coincide exactly with main-session
  generation. FIX: probe timeout 60 s → 300 s in all impl runners (a
  probe may legally queue behind a live lane or the main session).
  Re-run: the WS1-r6-rerun launch had a sed bug (wrong `--round`), but the
  running lane is VALID for WS0 r2 R6 — verified: WS0-scope files are
  byte-identical between 2dd85ea and b8800fc (git diff empty), so the lane
  (round impl-ws0-r2, scope=WS0 files) IS the needed re-review; note it
  reviews pre-f323d68 probe-events.ts (the F2 wording fix postdates the
  reviewed HEAD — if it re-flags, adjudication = "fixed at f323d68").
- **Second-family gate**: WS0 r2: R4=ok (adjudicated), R6=LIVE NOW (this
  lane). WS1 r3: R4=ok CLEAN, R6=pending (fixed runner ready).


### WS0 review round 1 (2026-11-05)
- R4 (Gemma): **CLEAN — NO FINDINGS** (all 7 review items verified against
  the committed artifacts; lane reported "covered well").
- R6 (Qwen): **1 high + 4 med** — 0 rejected, all genuine:
  - **F1 HIGH (applied)**: run-2 negative-control artifacts destroyed by the
    old runner's `rm -rf $PROBE_DIR` (the D-ac claim survived only as a
    transcription) → `probe-negative.ts` + `run-probe-negative.sh`
    regenerate it in-tree (CONFIRMED/REFUTED recorded; REFUTED fails the
    runner — no silent re-fold); runner reworked to per-run subdirectories;
    run-4 artifacts moved to `probe/runs/run-4/`.
  - **F2 MED (applied)**: `check-probe-artifacts.sh` — executable oracle
    asserting every pinned value (619 updates; aborted-partial shape;
    exactly-1 post-boundary error turn, empty content; which=A-agent-settled-
    handler; first-token wall 100–5000ms; nudge prose verbatim; queued send
    dropped; main-env absence; CLI exit=1; child env dump; negative-control
    CONFIRMED + no NEG-NUDGE session line). Exits non-zero on drift.
  - **F3 MED (applied)**: runner was tail-last-action → always exit 0 → now
    post-run sequence assertions → exit 1 on divergence.
  - **F4 MED (scoped)**: no-compliance branch live-exercised only in
    destroyed run-3 → deterministic scripted-model A2.7 test (new plan item);
    probe fallback ladder = scaffolding only (product ships a single send
    point; failed send = cut + loud).
  - **F5 MED (applied)**: dual-signal predicate (`PI_SUBAGENT_NAME` env OR
    session path under `~/.pi/subagent-sessions/`, fired signal logged);
    child env dump committed (`probe/e-lane/env-dump.txt`); line-1834 anchor
    replaced by artifact assertion.
- **RUN-5 INCIDENT (honest record):** first regeneration attempt FAILED its
  assertions ("cut never happened" — false; the cut DID happen) with a
  ZERO-BYTE state log while watchdog/DONE still fired. Three traps, all
  fixed with in-code comments: (1) `st()` used 3-arg
  `appendFileSync(file, data, "\n")` — 3rd arg is options/encoding, so every
  call threw ERR_UNKNOWN_ENCODING, silently eaten by the catch (the
  `+ "\n"` concatenation in probe-events.ts is the correct form); (2)
  `doCut()` omitted `phase = "await-aborted"`, so the neg-send branch never
  armed; (3) tmux panes do NOT inherit `export`ed vars from the runner shell
  when a tmux server already runs — env must ride in the pane command string
  (`LG_PROBE_DIR=... pi ...`), fixed in both runners. Lesson class: silent
  catch blocks around logging + a runner that always exits 0 = invisible
  total failure while the interesting behavior (the aborts) kept working.

### WS1 differential test (2026-11-05, pre-review)
- `diff-test.sh` GREEN 6/6: per-rule fired set + final verdict identical to
  detect.py on all six fixtures, incl. the R4 promotion (r4-only: detect.py
  CLEAN → guard DEGENERATE, as designed). Incremental parity verified
  (`fold(update, lines) === evaluate(lines)`).
- Selftest: `SequenceMatcher.ratio()` parity with Python difflib (0.85
  boundary cases), `cmd_key` cases.

### WS2 A1 build (2026-11-07) — pre-review commit `bbd8d07`
- Extension wiring (3-key config + env + `/degradation`), dual-signal scope
  predicate, incremental `update`/`fold` (closes the §3.3 pin), log/signal
  per §3.5, fail-open, report-only/self-break hooks (D-ah dual channel).
- A1.3 (D-ai): scripted-model DEGENERATE lanes (`scripted/r5-loop` → R5,
  `scripted/r1-burn` → R1) through the real agent loop + real guard wiring,
  report-only, zero actions; 3 live-bait lanes as negative controls.
- A1.4 kill-test: broken-guard error logged with real session label, lane
  completes (KILL-OK).
- Two D-ai-class bugs found + fixed while building (snapshotter anchor,
  safeHandler label).

### WS2 review round 2 (2026-11-07) — object `bbd8d07..291cc32` (D-aj fold)
- **R4 (Gemma)**: ok, 1 med — **REJECTED**: claimed `tlen` should include text
  blocks ("3500 thinking + 1000 text → 4500 → burn"). Reference is
  authoritative (detect.py:61-65): `tlen` = thinking-only sum; `text` is a
  separate quantity used only as `len(text) < 50` (burn = big thinking +
  MINIMAL visible text; the claimed example must NOT fire). Root cause of the
  misread: detector.ts line 7's ambiguous paired-notation comment → clarified
  (wording only; code unchanged — boundary pins already encode the separation).
- **R6 (Qwen)**: ok, **4 findings (3 med + 1 low), ALL VALID, ALL APPLIED**
  (folded as **D-ak**, plan v1.13.9):
  - F1 med: A1.4 never asserted the error line's session attribution (the D-ai
    fix's acceptance property) → assertion added (error session == load
    session, != "unknown"); fail-capability PROVEN (flip → FAIL, restore →
    green).
  - F2 med: signal copy/stale-reject branch unexercised (selftest pointed at a
    never-created file) → 3-case selftest added (absent / matching-copied /
    stale-rejected); fail-capability PROVEN (unconditional cp → FAIL,
    restore → green).
  - F3 med: `scripted-bait.ts --selftest` tautological (R5 run counter always
    5; R1 tiling re-implemented inline) → now runs the exact pinned sequences
    through the REAL `evaluate()`; fail-capability PROVEN (R5 threshold → >=99
    → SELFTEST FAIL, restore → pass).
  - F4 low: snapshotter selftest left `*-selftest` dirs on mid-section death →
    trap-scoped cleanup.
  - SURFACED GAP (R6 worktree preamble, independently confirmed): the
    diff-test reference `tools/k2-loop-test/detect.py` was UNTRACKED —
    worktrees FATAL'd at the preflight; reviewer stubbed it in. → committed
    into the tree.
- **Second-family gate SATISFIED** (R4 ok + R6 ok). Oracle after fold:
  `A1-ORACLE: GREEN`, `PROBE-ARTIFACTS: GREEN`, `DIFF-TEST: GREEN (13/13 +
  selftest)`, scripted-bait SELFTEST (real detector) PASS.
- Note: the watchdog (owner-directed cron-equivalent) delivered this round's
  completion wake end-to-end — first live use of the mechanism.

### WS2 review round 5 (2026-11-07) — object `53483fd..e29ef9f` (D-am fold)
- **R4 (Gemma)**: **CLEAN, count=0** — second consecutive clean R4.
- **R6 (Qwen)**: 2 findings (both med), BOTH VALID, BOTH APPLIED (folded as
  **D-an**, plan v1.13.12):
  - F1: the round's high fix (watchdog markers/two-pass//proc liveness) had
    zero executable protection and no seam → seams `LOOP_GUARD_DIR`/
    `LOOP_GUARD_HERDR` + A1.5 watchdog selftest (5 cases / 6 assertions incl.
    the mark_done↔normalizer string contract and the /proc-EPERM pin);
    selftest itself proven fail-capable by 5 mutations; it CAUGHT a real bug in
    its first run (uutils `date -d ""` exits 0 with today-at-midnight → false
    ESCALATION on fresh entries; empty CREATED would poison deadline math) →
    empty-string + numeric guards.
  - F2: A1.3b non-vacuity fix had no fail-capability pin → checker extracted to
    shared `a13b-negative-check.py` (assertion + fail-capability case run the
    same code); proven.
- **Second-family gate SATISFIED**. All oracles green after fold; every fix in
  the WS2 record now has a committed, executable, mutation-proven pin.
- Convergence: R4 clean ×2; R6 findings 5→4→3→3→2, all now "commit the proof"
  class. Round 6 (re-review of D-an) next; if clean on both families: BANK WS2.
### WS2 review round 6 (2026-11-07) — object `e29ef9f..963c997` (D-an fold)
- **R4 (Gemma)**: **CLEAN, count=0** — third consecutive.
- **R6 (Qwen)**: 1 finding (med), VALID, APPLIED (folded as **D-ao**, plan
  v1.13.13): the D-an empty-string guards had no unconditional positive test —
  case B's pin of the uutils `date -d ""` regression was time-conditional
  (~45-min window/day), and the deadline (CR_E//60) + escalation (sed anchor,
  900s, mtime compare) branches were entirely untested. APPLIED: A1.5 case F
  (created=now−200min → deadline-exceeded wake + herdr call) and case G
  (seeded 30min-old no-space wake line + real session file mtime 40min back →
  ESCALATION wake + herdr call); 3 mutations proven (`/60`→`/600` → F RED;
  `-lt`→`-gt` → G RED; sed anchor broken → G RED). Trap recorded: the seeded
  line must be no-space `"id":"wd-g"` (python json.dumps's spaced form never
  matches the watchdog's grep).
- **Second-family gate SATISFIED**. All oracles green after fold (A1.5 now 8
  cases / 10 assertions). Convergence: R4 clean ×3; R6 findings 5→4→3→3→2→1.
### WS2 review round 7 (2026-11-07) — object `963c997..fe022ca` (D-ao fold)
- **R4 (Gemma)**: 1 med **REJECTED (chimera)** — "case G is a logical
  contradiction" (created postdates the seeded wake → "a correct watchdog
  would ignore the wake"). Direct verification: no created-vs-wake comparison
  exists anywhere in the escalation path; case G is green in the committed
  suite and its mutations are proven. Hypothetical-correctness ≠ finding.
- **R6 (Qwen)**: 2 findings (both med), BOTH VALID, BOTH APPLIED (folded as
  **D-ap**, plan v1.13.14):
  - F-1: the CREATED guard's protective direction had zero pins (removing the
    guard left the suite green — reviewer-proven) → case H (no-`created` entry
    → clean heartbeat) + fixed-clock date shim (only `date -d ""` intercepted →
    fixed 12h past → unconditional at any wall time); proven.
  - F-2: LAST_WAKE newest-wins (`tail -1`) unpinned — a `head -1` regression
    false-escalates on the old wake AND silently stops monitoring via the
    shared mark_done → case I (mirror of G; two seeded wakes; count-based
    assertion — the first version grepped the whole state file and matched its
    own seeds, failing on correct behavior; caught on first oracle run);
    proven (tail→head → RED).
- **Second-family gate SATISFIED**. All oracles green after fold; A1.5 now
  10 cases / 12 assertions. Convergence: R6 findings 5→4→3→3→2→1→2 (the two
  new ones are the *protective directions* of the guards — deeper, not wider).
### WS2 BANKED (2026-11-07) — after round 9 double-clean
- **Round 9 (re-review of D-aq): R4 CLEAN, R6 CLEAN — count=0 on both families**
  (first double-clean of the series; R6 verified the shim pins both directions
  independently and found no medium-or-above seam left open by the diff).
- Bank-point verification (all green, run immediately before the bank commit):
  `A1-ORACLE: GREEN` (incl. A1.5 watchdog 10 cases + shim self-checks +
  fail-capability), `PROBE-ARTIFACTS: GREEN`, `DIFF-TEST: GREEN (13/13 +
  selftest)`, `DECISION-SELFTEST: GREEN (7 vectors)`, secret-scan 0/167.
- **Series summary**: 9 review rounds; R6 findings 5→4→3→3→2→1→2→1→0;
  folds D-aj (r1), D-ak (r2), D-al (r3), D-am (r4), D-an (r5), D-ao (r6),
  D-ap (r7), D-aq (r8); rejections: r1 R4 (misattributed reference semantics),
  r2 R4 (tlen semantics), r4 R4 (chimera: undefined var), r7 R4 (chimera:
  hypothetical correctness). Meta-class progression: product bugs → unwired
  proofs → vacuous assertions → guard protective directions → test-infra
  self-assertion (exhausted at D-aq).
- **Pre-flip checklist (owner action pending)**: remove the `report-only` test
  marker (`/home/sid/.pi/agent/extensions/loop-guard/report-only`) before the
  product flip; `degradation_watch` stays "off" until the owner flips it.
- **Next product work**: WS3 (nudge/abort action path) per `impl/WS3-BRIEF.md` —
  opens on this bank.

### WS2 review round 8 (2026-11-07) — object `fe022ca..5f894a4` (D-ap fold)
- **R4 (Gemma)**: **CLEAN, count=0** (back to clean after the round-7 chimera).
- **R6 (Qwen)**: 1 finding (med), VALID, APPLIED (folded as **D-aq**, plan
  v1.13.15): the shim's interception had no self-assertion — a dead shim +
  removed CREATED guard stays green in a ~2.5h daily window (the
  time-conditionality class, one level up; reviewer reproduced). APPLIED: shim
  self-assertions (intercept returns the EXACT baked epoch; plain calls pass
  through with <30s drift); proven both directions (dead shim → RED at any
  wall time; over-interceptor → passthrough RED + F/G collateral).
- **Second-family gate SATISFIED**. All oracles green after fold. The test
  infrastructure itself (shim) is now self-asserted in both directions — the
  "unpinned mechanism" class should be exhausted after this layer.
- **Incident (round 6 first launch, 2026-11-07)**: worktree prep FATAL'd —
  "invalid reference" on the runner's HEAD. Root cause: the r5→r6 sed stripped
  only the 7-char prefix `HEAD=e29ef9f` of the 40-char hash, leaving the 33-char
  tail behind; the subsequent replacement concatenated the new hash onto that
  tail (73-char monster, `git cat-file` rejected). All other runners use
  7-char abbreviations (unaffected); r5 had been fixed earlier with the `.*`-form
  sed. Fixed (`HEAD=963c997`, commit `f2aad76`), the failed round dir archived
  as `round-impl-ws2-r6-failed-worktree-prep`, relaunched clean.

### WS2 review round 4 (2026-11-07) — object `fba394f..53483fd` (D-al fold)
- **R4 (Gemma)**: 2 findings on `watchdog.sh`:
  - F1 high (mark_done read-modify-write race vs concurrent append): VALID →
    mark-done is now an append-only `done-marker` line; normalizer two-pass
    (markers collected before pending emission — a single pass was proven NOT to
    retroactively exclude a marker appended after its entry). Validating the fix
    also surfaced + fixed: liveness via `/proc` instead of `kill -0` (EPERM was
    conflated with ESRCH — the synthetic pid-1 run was falsely judged dead).
  - F2 med ("undefined $T in watchdog.sh:148"): REJECTED as a CHIMERA — `$T`
    appears nowhere in watchdog.sh (direct grep); the status check is `[ -s $f ]`
    on the status files; `$T/guard.log` exists only in check-ws2.sh's selftest
    (cross-file confusion; the WS0-r2-chimera class).
- **R6 (Qwen)**: 3 findings (1 med + 2 low), ALL VALID, ALL APPLIED, ALL
  mutation-proven: A1.3b non-vacuity (emptied bait dir → RED with explicit
  "vacuous" reason); case-2 not-absence pin (unconditional signal-absent.txt →
  RED); 13/13 asserted in the A1.1 gate (pattern drift → RED).
- **Second-family gate SATISFIED**. All oracles green after fold; glued-line
  robustness re-verified against the new normalizer; secret-scan 0/157.
- Convergence: R4's only valid finding was in the watchdog (not the WS2 code
  under review); R6 findings remain small (coverage-pin nits) and each is now
  mutation-proven. If round 5 is clean on both families: BANK WS2.

### WS2 review round 3 (2026-11-07) — object `291cc32..fba394f` (D-ak fold)
- **R4 (Gemma)**: **CLEAN, count=0** — the D-ak fold passed re-review with zero
  findings (first clean R4 of the WS2 series).
- **R6 (Qwen)**: ok, **3 findings (1 med + 2 low), ALL VALID, ALL APPLIED**
  (folded as **D-al**, plan v1.13.10):
  - F1 med: the D-ak F3 bait↔real-detector selftest was never wired into a
    gate (one-off manual run; R6 proved by mutation: R5_PAIRS 5→4 left the
    oracle green off stale artifacts) → now a gate in check-ws2.sh A1.1;
    fail-capability re-proven through the gate.
  - F2 low: the 3-case snapshotter selftest's no-signal case never asserted
    the absent-record was written → assertion added; fail-capability proven.
  - F3 low: README "12/12" stale vs 13/13 → fixed.
- **Second-family gate SATISFIED**. All oracles green after fold.
- Convergence: R4 clean for the first time; R6 findings shrink 5 → 4 → 3.
- Next: round 4 (re-review of the D-al fold) → bank if clean.

### Watchdog false-alarm incident + fix (2026-11-07)
First live use (ws2-r3) produced a FALSE "runner died" wake while the runner
was alive (R4 ok, R6 in flight). Root causes, both fixed:
1. Registry append glued onto a missing trailing newline → one physical line
   held two JSON objects; the old line-per-entry parser then mixed the
   previous entry's dead runner_pid / statuses into the current one.
2. The mark-done step (grep -v on id) was likewise line-fragile.
Fix: watchdog.sh now normalizes the registry via JSON decode (handles
concatenated objects; emits pending entries one-per-line; mark-done rewrites
by id in python). PROVEN: a deliberately glued test registry is parsed
correctly (only the right entry acted on; the other untouched). Registry
discipline: every append must end with a newline; the watchdog tolerates
gluing regardless. (Honesty note: the mechanism worked — it woke me — but its
first verdict was wrong; the fix makes the verdict trustworthy.)
- Next: round 3 (re-review of the D-ak fold) → bank.

### WS2 review round 1 (2026-11-07) — object `f423d3b..bbd8d07`
- **R4 (Gemma)**: ok, 1 med — **REJECTED**: claimed `update()`'s
  multi-toolCall pairing is a logic bug; that IS detect.py's pinned mechanics
  (last-toolCall-wins / first-result-paired / extras-skipped). Direct
  verification: detect.py and the TS `update` path give identical output on
  `r5-multitoolcall-synthetic.jsonl` (run 5, bestCmd `'bash:echo beta pair
  4'`, DEGENERATE). Same finding class as round-9's "contradiction".
- **R6 (Qwen)**: ok, **5 med, ALL VALID, ALL APPLIED** (folded as **D-aj**,
  plan v1.13.8):
  - F1: tmax drifted to per-message SUM in the incremental refactor (BASE was
    per-BLOCK, matching detect.py). Fixed + `tmax-multithink.jsonl` fixture
    (13/13) + sanity gate; MUTATION-PROVEN (sum → red, restore → green).
  - F2: decision rule (`scanNudgeProse`/`decide`) had zero executable tests
    → exported + `decision-selftest.mts` (7 vectors, exact pi storage form
    verified against E1/E2; in-window→abort, recurrence<0→abort, exact
    distance, window-expired→re-nudge, escaped-prose, null-file fail-open).
  - F3: fail-capability holes → zero-action regex now shared with a mutation
    test; signal check RUN-LOCAL (snapshotter copies a session-tied block;
    oracle ties via the run's first log-line label).
  - F4: snapshotter untestable (hardcoded log path) + the D-ai anchor fix
    had no regression test → `LOOP_GUARD_LOG`/`LOOP_GUARD_SIGNAL` injection
    + in-oracle line-selection selftest.
  - F5: no wall bound + 1-decimal truncation (scripted walls showed 0.0) →
    millisecond precision (actual 0.031/0.002 s) + scripted wall `< 30` bound.
- Re-snapshot incident (caught before banking): the 7 non-scripted lanes
  were re-snapshotted from their COPY paths (basename `session.jsonl`) →
  0-byte log-lines; re-snapshotted from the original session files; run
  identity now rides on the log's full uuid@label.
- **Second-family gate SATISFIED** (R4 ok + R6 ok). Oracle after fold:
  `A1-ORACLE: GREEN` (13/13 diff + 19 parity + decision 7 vectors +
  snapshotter selftest + dual mutations), `PROBE-ARTIFACTS: GREEN`,
  `DIFF-TEST: GREEN (13/13 + selftest)`, secret-scan 0 hits (147 files).
- Next: round 2 (re-review of the D-aj fold) → bank.

## Job watchdog (2026-11-07, owner direction: "monitor the agents and yourself with crons so the main session doesn't idle-wait for something that will never happen")

- Mechanism (all proven before trusting — self-test wakes delivered end-to-end):
  - **Wake channel**: `herdr pane send-text wN:p2 "<msg>"` + `send-keys wN:p2 Enter`
    (arrives as a queued user message in the main session — the E17 delivery path).
  - **Scheduler**: cron CLI blocked by pi-jail; host systemd user bus unreachable
    from the jail (no /run/user, no D-Bus). Units `watchdog.service`/`watchdog.timer`
    left in place for host-side use; the EFFECTIVE scheduler is the supervised loop
    `monitor_start name=watchdog-loop` (sh while-loop, 120 s period).
  - **Logic**: `tools/loop-guard/watchdog.sh` (POSIX sh, no process substitution).
    Registry `watch-registry.jsonl` (one JSON/line per long job: statuses[],
    runner_pid, pane, deadline_min, wake_done, wake_deadline, my_session_file).
    Triggers: all-statuses-present → wake(done); status says error/infra-blocked →
    wake(warn); runner pid dead + statuses incomplete → wake(died); elapsed >
    deadline → wake(deadline); wake sent >15 min ago AND my session mtime
    unchanged → ESCALATION wake (self-monitor). Heartbeat every cycle to
    `watchdog-state.jsonl`.
- **pidfile off-by-one (recurring)**: `monitor_start` records the wrapper pid;
  the actual command is its child (+1 or +2). `monitor_status` therefore shows
  false DEAD for live loops. Verify liveness by `ps` on the child AND by the
  heartbeat in `watchdog-state.jsonl` (which is the real signal anyway).
  (watchdog-loop: recorded 3967101, real 3967102.)
- **STANDING RULE — every turn that touches a long job starts with**:
  1. `monitor_status` (watchdog-loop ALIVE? review runner ALIVE?)
  2. `tail -3 tools/loop-guard/watchdog-state.jsonl` (is the scheduler beating?)
  3. `tail -5 impl/impl-*.log` + the round's `out/*.status` if present.
- A job is REGISTERED with the watchdog the moment it is launched (registry
  entry appended), and REMOVED/marked done by the watchdog on wake. Never end a
  turn on "waiting for X" without (a) a registered watchdog entry and
  (b) the loop verified alive in the same action that ends the turn.

## Rules in force (from 02/03 process standards)

- Banking = review lanes clean + oracle green + NAMED commit, recorded above.
- Fold-authored defects are the dominant late-loop failure mode: every fold gets
  next-round verification as adversarial as the original review; adjudication
  recipes are hypotheses needing falsification; re-check register items against
  folds before applying; sanity assertion before/after writes.
- Know when the oracle is the wrong instrument (edge-case fix → unit test, not
  the curated run).
- Classify design-time claims about pi (a system we don't own): Asked / Tested /
  Silent dependency. WS0 moved the E16-class source readings to "tested" — and
  found one (the turn_end send point) that the source reading had not pinned.
- Task type: this is an IMPLEMENTATION run (not a measurement) — change what the
  brief scopes; flag out-of-scope observations, don't act on them.
- Termination conditions stated as properties, never round numbers.
- Commit between iterations; do not push.
