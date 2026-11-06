#!/bin/sh
# run-impl-ws0.sh — implementation review round 2, WS0 (probe-events) — re-review of the D-ae fold.
#
# Object under review: the CODE diff 23f394c .. 2dd85ea scoped to the WS0
# files (probe-events.ts, run-probe.sh, PROBE-RESULTS.md, probe artifacts).
# The oracle claims (E17) feed the plan of record, so they are reviewed like
# product claims. Roles: R4 (correctness) + R6 (evidence adequacy).
#
# Qwen-overlap guard (round-7 lesson — 3090Ti headroom ~1 GB, long/heavy Q4
# requests OOM at decode): the Qwen lane (R6) is launched only AFTER the
# WS1 review round has finished (both WS1 lanes' status files present).
# Gemma lane (R4) runs in parallel with WS1 — no OOM class observed on the
# Gemma side.
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
AUDIT=/home/sid/.local/share/agent-tools/audit-run
RD=/home/sid/.local/share/agent-audit/pi/round-impl-ws0-r2
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg
WS1_RD=/home/sid/.local/share/agent-audit/pi/round-impl-ws1-r2
BASE=23f394c
HEAD=2dd85ea
Q4=llama.cpp/Qwen3.8-27B-Q4_K_M
GEMMA=llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K

log() { echo "[impl-ws0] $*"; }

probe() { # $1 = model id (no provider)
  timeout 300 env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy node -e "
fetch('http://127.0.0.1:8000/v1/chat/completions', {
  method: 'POST', headers: {'content-type': 'application/json'},
  body: JSON.stringify({model: '$1', messages: [{role:'user', content:'Reply OK'}], max_tokens: 3, stream: false})
}).then(r => r.json()).then(d => { if (d.choices) process.exit(0); process.exit(1); }).catch(() => process.exit(1));
" 2>/dev/null
}

run_lane() { # $1 = lane, $2 = provider/model
  lane="$1"; model="$2"
  env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy \
    PI_CODING_AGENT_DIR="$CFG" \
    bash "$AUDIT/audit-run.sh" \
      --repo "$PROJ" --round impl-ws0-r2 --base "$BASE" --head "$HEAD" \
      --lanes "$lane" --family-b-lane "$lane" \
      --model-a "$Q4" --model-b "$model" \
      --scope "tools/loop-guard/probe-events.ts tools/loop-guard/probe-negative.ts tools/loop-guard/run-probe.sh tools/loop-guard/run-probe-negative.sh tools/loop-guard/check-probe-artifacts.sh tools/loop-guard/PROBE-RESULTS.md tools/loop-guard/probe/runs/ tools/loop-guard/probe/e-lane/" \
      --lane-timeout 5400
  return $?
}

status_of() { cat "$RD/out/$1.status" 2>/dev/null || echo missing; }
err_has_noload() { grep -qi "model is not loaded" "$RD/out/$1.err" 2>/dev/null; }

run_with_probe() { # $1 = lane, $2 = model, $3 = model id
  lane="$1"; model="$2"; mid="$3"
  p=0; ok=0
  while [ $p -lt 4 ]; do
    p=$((p + 1))
    if probe "$mid"; then ok=1; break; fi
    if [ $p -lt 4 ]; then log "$lane: probe failed ($p/4), wait 60s"; sleep 60; fi
  done
  if [ $ok -lt 1 ]; then
    log "$lane: SKIP — model unreachable after 4 probe attempts (infra-blocked)"
    echo "infra-blocked" > "$RD/out/$lane.status"
    return 1
  fi
  attempt=0
  while [ $attempt -lt 3 ]; do
    run_lane "$lane" "$model" || true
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

# R4 (Gemma) first — safe to run in parallel with the WS1 round.
log "==== R4 ($GEMMA) ===="
run_with_probe R4 "$GEMMA" "gemma-4-26B-A4B-it-UD-Q6_K" || true
log "R4: status=$(status_of R4)"

# Qwen-overlap guard: wait for the WS1 round to finish (both lanes' status
# files present — ok, infra-blocked, or any terminal status).
w=0
while [ $w -lt 120 ]; do
  if [ -f "$WS1_RD/out/R4.status" ] && [ -f "$WS1_RD/out/R6.status" ]; then
    log "WS1 round complete (R4=$(cat "$WS1_RD/out/R4.status" 2>/dev/null) R6=$(cat "$WS1_RD/out/R6.status" 2>/dev/null)) — launching R6 (Qwen)"
    break
  fi
  w=$((w + 1))
  log "waiting for WS1 round to finish ($w/120, ~$((w * 60)) s)"
  sleep 60
done
if [ $w -ge 120 ]; then
  log "WS1 round did not finish within 7200 s — launching R6 anyway (gate is a VRAM guard, not a correctness gate)"
fi

log "==== R6 ($Q4) ===="
run_with_probe R6 "$Q4" "Qwen3.8-27B-Q4_K_M" || true
log "R6: status=$(status_of R6)"

log "==== IMPL-W0 SUMMARY ===="
for lane in R4 R6; do
  log "$lane: $(status_of "$lane") exit=$(cat "$RD/out/$lane.txt.exit" 2>/dev/null || echo -) trailer=[$(grep -m1 '^END-OF-REVIEW ' "$RD/out/$lane.txt" 2>/dev/null || echo NONE)]"
done
r4=$(status_of R4); r6=$(status_of R6)
if [ "$r4" = "ok" ] && [ "$r6" = "ok" ]; then
  log "second-family gate: SATISFIED (Gemma R4 ok, Qwen R6 ok)"
else
  log "second-family gate: R4=$r4 R6=$r6 — report to orchestrator"
fi
log "done"
