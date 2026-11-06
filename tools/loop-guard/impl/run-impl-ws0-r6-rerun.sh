#!/bin/sh
# run-impl-ws0-r6-rerun.sh — WS0 round 2, R6 (Qwen) RE-RUN only.
#
# Round 2 (impl-ws0-r2): R4 (Gemma) ok (2 findings — adjudicated: 1 rejected
# as a chimera across the two probe files, 1 applied as a wording fix);
# R6 (Qwen) INFRA-BLOCKED (model unreachable after 4 probe attempts — the
# known transient router unload, not a model failure). This runner re-runs
# ONLY the R6 lane into the same round dir, updating its status in place.
#
# Qwen-overlap guard (round-7 lesson): waits for the WS1 r3 round to
# complete before launching the Qwen lane.
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
AUDIT=/home/sid/.local/share/agent-tools/audit-run
RD=/home/sid/.local/share/agent-audit/pi/round-impl-ws0-r2
WS1_RD=/home/sid/.local/share/agent-audit/pi/round-impl-ws1-r3
BASE=23f394c
HEAD=2dd85ea
Q4=llama.cpp/Qwen3.8-27B-Q4_K_M
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg

log() { echo "[ws0-r6-rerun] $*"; }

probe() { # $1 = model id (no provider)
  timeout 300 env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy node -e "
fetch('http://127.0.0.1:8000/v1/chat/completions', {
  method: 'POST', headers: {'content-type': 'application/json'},
  body: JSON.stringify({model: '$1', messages: [{role:'user', content:'Reply OK'}], max_tokens: 3, stream: false})
}).then(r => r.json()).then(d => { if (d.choices) process.exit(0); process.exit(1); }).catch(() => process.exit(1));
" 2>/dev/null
}

run_lane() {
  env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy \
    PI_CODING_AGENT_DIR="$CFG" \
    bash "$AUDIT/audit-run.sh" \
      --repo "$PROJ" --round impl-ws0-r2 --base "$BASE" --head "$HEAD" \
      --lanes R6 --family-b-lane R6 \
      --model-a "$Q4" --model-b "$Q4" \
      --scope "tools/loop-guard/probe-events.ts tools/loop-guard/probe-negative.ts tools/loop-guard/run-probe.sh tools/loop-guard/run-probe-negative.sh tools/loop-guard/check-probe-artifacts.sh tools/loop-guard/PROBE-RESULTS.md tools/loop-guard/probe/runs/ tools/loop-guard/probe/e-lane/" \
      --lane-timeout 5400
  return $?
}

# wait for WS1 r3 to finish (both lanes' status files present)
w=0
while [ $w -lt 120 ]; do
  if [ -f "$WS1_RD/out/R4.status" ] && [ -f "$WS1_RD/out/R6.status" ]; then
    log "WS1 r3 complete (R4=$(cat "$WS1_RD/out/R4.status" 2>/dev/null) R6=$(cat "$WS1_RD/out/R6.status" 2>/dev/null)) — launching R6 (Qwen)"
    break
  fi
  w=$((w + 1))
  log "waiting for WS1 r3 ($w/120, ~$((w * 60)) s)"
  sleep 60
done
if [ $w -ge 120 ]; then
  log "WS1 r3 did not finish within 7200 s — launching R6 anyway (VRAM guard, not a correctness gate)"
fi

# probe loop (4 attempts, 60 s apart)
p=0; ok=0
while [ $p -lt 4 ]; do
  p=$((p + 1))
  if probe "Qwen3.8-27B-Q4_K_M"; then ok=1; break; fi
  if [ $p -lt 4 ]; then log "probe failed ($p/4), wait 60s"; sleep 60; fi
done
if [ $ok -lt 1 ]; then
  log "SKIP — Qwen unreachable after 4 probe attempts (infra-blocked)"
  echo "infra-blocked" > "$RD/out/R6.status"
  exit 1
fi

run_lane || true
st=$(cat "$RD/out/R6.status" 2>/dev/null || echo missing)
log "R6: status=$st"
if [ "$st" = "ok" ]; then
  log "trailer=[$(grep -m1 '^END-OF-REVIEW ' "$RD/out/R6.txt" 2>/dev/null || echo NONE)]"
fi
log "done"
