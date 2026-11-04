# Round 2 findings (adjudication record)

**ALL APPLIED — v1.2 (commit pending at time of this line).** Final tally:
1×crit, 1×high, 8 distinct×med (9 lane-reported), 3×low.

## Lane P4 (Gemma, family B) — ok, 2 findings (both med), ADJUDICATED

### R2-P4-F1 — A1.2 shadow test has no degenerate-turn requirement (med)
- Quote (plan:177): "≥ 3 real lanes run under shadow … log shows correct
  verdicts per lane (CLEAN lanes CLEAN; **any** degenerate lane flagged with
  the right rule)" — conditional; vacuous if no degenerate lane appears
  during the shadow window.
- Orchestrator verification: CONFIRMED. A "green" A1.2 on clean lanes only
  proves absence of false positives, not live end-to-end flagging
  (turn_end → detector → log on a real degenerate turn).
- APPLIED (v1.2): A1.2 gains a self-contained 4th lane — a bait lane
  (finalization shape, E1/E2) run in SHADOW: must be logged DEGENERATE with
  the right rule(s), zero actions (shadow never acts). No reliance on
  natural degeneration.

### R2-P4-F2 — no verdict precedence between loop-guard and watchdog (med)
- Quote (plan:267): "The guard's own log lines are greppable by the existing
  watchdog script if ever wanted for correlation (no dependency either
  way)." — no rule for a live incident where the two disagree.
- Orchestrator verification: CONFIRMED as an operational-clarity gap. The
  concrete conflict class is guard=DEGENERATE / watchdog=CLEAN (the R4
  promotion: detect.py is report-only on R4; the guard counts it — D-f),
  plus timing (guard judges per-turn live; watchdog samples ~60 s).
- APPLIED (v1.2): union rule — either reporting DEGENERATE ⇒ treat the lane
  as degenerate; guard log carries rule-level detail; the
  guard=DEGENERATE/watchdog=CLEAN case is the documented R4 promotion,
  expected not a fault.

## Lane P1 (cold-read) — killed mid-work ×3 (infra: Q4 cycling slowness)

No final report (recoverable via resume). Verified mid-flight discovery
(orchestrator-verified independently): subagent lanes launch with
`--no-extensions`; only configured extensions load (live config: llama
provider only). ⇒ plan §3.1 placement premise wrong for subagent lanes.
**HIGH** — applied in v1.2 (placement = global extension + explicit
enumeration in pi-interactive-subagents `subagentExtensions` config;
rollout step added; A1.2 verification extended to prove the guard LOGGED A
LOAD in a subagent lane).

## Lane P2 (data-claims) — killed mid-work ×3 (infra)

Verified mid-flight: D-g note accurate per docs; fixture b2696637 provenance
checks in progress at kill ("checking the remaining cross-references"). No
findings on record yet; completion pending (resume).

## Lane P3 (mechanism) — killed mid-work (infra)

Verified mid-flight: `buildChildExtensionArgs` always emits
`--no-extensions` + explicit `--extension` list (same HIGH as P1).
`ctx.newSession()` semantics check was in progress at kill. No findings on
record yet; completion pending (resume).

## Orchestrator process notes

- Sampling variance observed (P4 attempt-1 CLEAN vs retained run 2×med):
  round findings are a sample; termination criterion (zero HIGH) is robust to
  med-level variance; two-clean-rounds rule retained.
- Runner bugs B1/B2 fixed in audit-run.sh (see loop-state.md); functional
  test green (exit 124 and 0 captured under set -e).
