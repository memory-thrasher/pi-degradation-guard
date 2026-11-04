# Round 7 findings (adjudication record) — v1.8 input

Run: 2026-11-04 ~11:45–14:23 UTC (164 min; P2 never completed). Diff:
318d263..351cd00 (v1.7 D-t fold). Mapping: P1/P3/P4 Gemma, P2 Qwen
(rotated, as rounds 4/6).

**Outcome: NOT clean on both counts.** (a) P1 reported 1 high → 0h
post-adjudication (high downgraded per round-4 precedent; all four findings
applied as pinning). (b) Family gate failed: P2 (Qwen) OOM ×3 (infra —
root-caused below).

## Lanes

- P3 (Gemma): ok, CLEAN. P1 (Gemma): ok, 1h+2m+1l (line refs 182/117/116
  exact; 242 → actual 213–215; quoted content verified real).
- P4 (Gemma): **failed — degenerated 3/3** (E13-shape thinking-burn:
  attractors = trailer text / plan text: `s=clean count=0`, ` chars (tail,
  not head — the w`, `NGS\n\nEND-OF-REVIEW status=clea`; 159,905 / 173,519
  / 158,197 thinking chars, all stop=length cap-bounded). Third live
  degeneration in the fleet (E13 r5-P3 thinking-burn; E14 r6-P3 action-loop;
  this: r7-P4 thinking-burn). Gemma degeneration in the audit fleet is
  escalating (r5: 2/2 P3; r6: 1/2 P3; r7: 3/3 P4) — data for the E1/E2
  reliability story, not a plan defect.
- P2 (Qwen): failed — **GPU OOM ×3** (see infra below).

## P1 findings — adjudication (all applied; 0h post-adjudication)

### P1-F1 (high → MED, applied) — handoff "fixed template" unpinned
The lane verified: §3.4 pins the template's COMPOSITION (excerpt source +
tail-2000, rule-hit evidence, anti-loop directive quoted verbatim,
no-model-call D-d); unpinned = the surrounding greeting/framing text. Same
class as round 4 P1-F1 ("handoff prompt completely unpinned") and round 6
P1-F1 (registration) — both were downgraded/rejected because the template is
an **owned WS4 deliverable with pinned properties**, not an unforked blank.
Downgraded to med; the one real hazard (framing that directs the fresh lane
to CONTINUE the degenerate work — re-triggering the loop) is now closed by
explicit constraints: template text must NOT direct continuation of the
degenerate work; must identify the incident (lane/session id, rules fired,
time); rule-hit evidence block = one line per fired rule (id + trigger).

### P1-F2 (med, applied) — signal-file last-action format
Valid gap (deferred to the existing convention, not pinned). Pinned: ≤ 8
lines — timestamp; lane/session id; fired rule + trigger; verdict; mode;
action taken; state-file pointer.

### P1-F3 (med, applied) — R5 "consecutive" semantics
detect.py's docstring already pinned it; the table row lacked the pointer.
Now explicit: pairwise vs immediate predecessor (run += 1 if it matches
prev, else run = 1), not all-pairs.

### P1-F4 (low, applied) — R4 "4000" units
Pinned as chars (detect.py measures thinking in chars; banked burn = 7,962
chars).

## Infra — Qwen OOM root cause (NEW, owner action requested)

P2.err (×3): `decode() failed: vk::Device::allocateMemory:
ErrorOutOfDeviceMemory`. All three P2 sessions detect.py **CLEAN** (real
work: 59/56/1 assistant msgs, 88/70/0 tool calls; attempts 1–2 ran ~59 min
each). NOT the unloader (probe passed 1/4; no model-not-loaded). NOT the
lane's context (max input seen: 13,259 tokens).

GPU state (nvidia-smi, 2026-11-04):
```
0, GTX 1080:     4990 / 8192 MiB   (Drive, ctx 32768)
1, 3090Ti:      23556 / 24564 MiB  (96% full)
```
3090Ti hosts BOTH: Q4 (21,493 MiB: 27B Q4 + MTP draft, --ctx-size 216320)
+ Gemma (7 MiB GPU-side; weights RAM-resident, --cache-ram 19152). Headroom
for Q4 decode (logits/attention compute buffers, MTP draft+verify peaks)
≈ 1 GB. Long/heavy Q4 requests OOM at decode; short requests succeed
(rounds 3/5 P1 Qwen lanes completed).

Mitigations:
- **Applied (my config):** audit pi-cfg now caps Qwen contextWindow 131072
  / maxTokens 49152 (was uncapped 216320/216320 from models-store) — pi
  auto-compacts earlier; per-turn output bounded (Gemma-parity).
- **Requested (owner):** shrink Q4's `--ctx-size` in `llama.sh`
  (216320 → 131072, freeing ~1.9 GB of KV VRAM; audit lanes need ~30–60k).
  Apply via `sh llama.sh` (the standing single apply step). The 3090Ti
  cannot hold Q4@216k-ctx + Gemma + decode headroom simultaneously.

## Tally (post-adjudication)

0 crit, 0 high (1 reported high → med); 3 med + 1 low applied; +1 infra
root cause + config mitigation; +1 degeneration (P4 3/3, E13-shape — not
banked as a new E-row: E13 already covers the shape; the count is tracked
here and in loop-state).

## Convergence (plan-text)

R2 1c/1h/8m/3l → R3 6m → R4 0h/6m/4l → R5 0h/5m/3l → R6 0h (1 rejected)/3m
→ R7 0h (1→med)/4m. Four consecutive rounds with zero surviving mechanism
defects; every surviving finding is wording/format pinning. The plan text
has converged; the remaining not-clean-ness is infra (Qwen VRAM) + Gemma
degeneration variance (which is the guard's target population, being banked
as data).
