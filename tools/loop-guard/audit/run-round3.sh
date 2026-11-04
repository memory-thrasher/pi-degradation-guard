#!/bin/sh
# run-round3.sh — round-3 plan audit (first clean-round candidate).
#
# Diff under review: dd16030 (v1.1) .. 2bc281a (v1.2) — the D-j..D-o folds.
# Model mapping (day's infra lesson: Q4 slow/cycling; keep Q4 exposure to ONE
# lane, run it LAST after the stable Gemma lanes):
#   P4 -> Gemma (family B, mandatory)
#   P2 -> Gemma
#   P3 -> Gemma
#   P1 -> Qwen (cold-read — the lens that found the crit)
# Second-family rule enforced here at round level: P4 ok AND P1 ok; if P1 is
# infra-blocked we report it, we do not silently proceed single-family.
#
# Runner uses the FIXED audit-run.sh (B1/B2 fixed: attempt-1 exit codes
# visible, session-recovery reachable).
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
AUDIT=/home/sid/.local/share/agent-tools/audit-run
RD=/home/sid/.local/share/agent-audit/pi/round-3
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg
PREV=/home/sid/projects/pi/tools/loop-guard/audit/round2-findings.md
BASE=dd16030
HEAD=2bc281a
Q4=llama.cpp/Qwen3.8-27B-Q4_K_M
GEMMA=llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K

log() { echo "[round3] $*"; }

probe() { # $1 = model id (no provider)
  timeout 60 env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy node -e "
fetch('http://127.0.0.1:8000/v1/chat/completions', {
  method: 'POST', headers: {'content-type': 'application/json'},
  body: JSON.stringify({model: '$1', messages: [{role:'user', content:'Reply OK'}], max_tokens: 3, stream: false})
}).then(r => r.json()).then(d => { if (d.choices) process.exit(0); process.exit(1); }).catch(() => process.exit(1));
" 2>/dev/null
}

run_lane() { # $1 = lane, $2 = provider/model, $3 = model id for probe
  lane="$1"; model="$2"; mid="$3"
  provider="${model%%/*}"; m="${model#*/}"
  env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy \
    PI_CODING_AGENT_DIR="$CFG" \
    bash "$AUDIT/audit-run.sh" \
      --repo "$PROJ" --round 3 --base "$BASE" --head "$HEAD" \
      --lanes "$lane" --family-b-lane "$lane" \
      --model-a "$Q4" --model-b "$model" \
      --scope "plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md tools/loop-guard/fixtures/r4-only-b2696637.jsonl" \
      --previous "$PREV" \
      --lane-timeout 3600
  return $?
}

status_of() { cat "$RD/out/$1.status" 2>/dev/null || echo missing; }
err_has_noload() { grep -qi "model is not loaded" "$RD/out/$1.err" 2>/dev/null; }

run_with_probe() { # $1 = lane, $2 = model, $3 = model id
  lane="$1"; model="$2"; mid="$3"
  p=0
  while [ $p -lt 4 ] && ! probe "$mid"; do
    p=$((p + 1))
    if [ $p -lt 4 ]; then log "$lane: probe failed ($p/4), wait 60s"; sleep 60; fi
  done
  if ! probe "$mid"; then
    log "$lane: SKIP — model unreachable after 4 probes (infra-blocked)"
    echo "infra-blocked" > "$RD/out/$lane.status"
    return 1
  fi
  # up to 2 extra retries on "model is not loaded" (external unloader)
  attempt=0
  while [ $attempt -lt 3 ]; do
    run_lane "$lane" "$model" "$mid" || true
    st=$(status_of "$lane")
    if [ "$st" = "ok" ]; then return 0; fi
    if err_has_noload "$lane" && [ $attempt -lt 2 ]; then
      log "$lane: model-not-loaded (attempt $attempt), wait 90s and retry"
      sleep 90
      attempt=$((attempt + 1))
    else
      break
    fi
  done
  return 0
}

for spec in "P4:$GEMMA:gemma-4-26B-A4B-it-UD-Q6_K" \
            "P2:$GEMMA:gemma-4-26B-A4B-it-UD-Q6_K" \
            "P3:$GEMMA:gemma-4-26B-A4B-it-UD-Q6_K" \
            "P1:$Q4:Qwen3.8-27B-Q4_K_M"; do
  lane="${spec%%:*}"; rest="${spec#*:}"; model="${rest%%:*}"; mid="${rest#*:}"
  if [ "$(status_of "$lane")" = "ok" ]; then log "$lane: already ok; skipping"; continue; fi
  log "==== $lane ($model) ===="
  run_with_probe "$lane" "$model" "$mid" || true
  log "$lane: status=$(status_of "$lane")"
done

log "==== ROUND 3 SUMMARY ===="
for lane in P4 P2 P3 P1; do
  log "$lane: $(status_of "$lane") exit=$(cat "$RD/out/$lane.txt.exit" 2>/dev/null || echo -) trailer=[$(grep -m1 '^END-OF-REVIEW ' "$RD/out/$lane.txt" 2>/dev/null || echo NONE)]"
done
fb=$(status_of P4)
p1=$(status_of P1)
if [ "$fb" = "ok" ] && [ "$p1" = "ok" ]; then
  log "second-family gate: SATISFIED (Gemma P4 ok, Qwen P1 ok)"
else
  log "second-family gate: P4=$fb P1=$p1 — report to orchestrator; do NOT treat round 3 as a clean round on single-family evidence"
fi
log "done"
