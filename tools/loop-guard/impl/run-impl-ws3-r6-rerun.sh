#!/bin/sh
# run-impl-ws3-r6-rerun.sh — re-run ONLY lane R6 (Qwen, PRIMARY) over the
# round-6 object after the round-6 R6 lane was INFRA-BLOCKED: the Qwen rung
# (pool-image-text-qwen-md) was unreachable across all 4 runner probe attempts
# (60 s apart, ~00:20-00:24 UTC) — yet it passed a pre-launch PONG test AND a
# post-round re-test (HTTP 200, Qwen4-35B-A3B-UD-IQ2_M, rung listed in
# /v1/models), i.e. transient router/rung unavailability, NOT a config fault.
#
# Precedent: the round-3 R5 re-run (run-impl-ws3-r3-r5-rerun.sh). The original
# infra-blocked record is preserved (R6.status -> R6-infrablock.status); the
# re-run writes fresh R6.* outputs.
#
# Object: 081690d..4f6f2c7 (unchanged — same worktree, same brief, same
# previous-findings). R4 (4 med) + R5 (clean) already ran in the round-6 run
# and are NOT re-run.
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
AUDIT=/home/sid/.local/share/agent-tools/audit-run
RD=/home/sid/.local/share/agent-audit/pi/round-impl-ws3-r6
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg
BASE=081690d5c9f3ea719709f8376a272e29e38605c2
HEAD=4f6f2c7d16ef64dc184a4b289c0aad7f6d5e4759
QWEN=llama.cpp/pool-image-text-qwen-md
PREV=$RD/previous-findings-all.txt
SCOPE="tools/loop-guard/index.ts tools/loop-guard/detector.ts tools/loop-guard/scripted-bait.ts tools/loop-guard/check-ws3.sh tools/loop-guard/a2-check.py tools/loop-guard/predicate-selftest.mts tools/loop-guard/action-gate-selftest.mts tools/loop-guard/decision-selftest.mts tools/loop-guard/run-scripted.sh tools/loop-guard/snapshot-lane.sh tools/loop-guard/README.md tools/loop-guard/impl/WS3-BRIEF.md tools/loop-guard/impl/loop-state.md tools/loop-guard/a2/ tools/loop-guard/a1/ plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md"

log() { echo "[r6-rerun] $*"; }
status_of() { cat "$RD/out/$1.status" 2>/dev/null || echo missing; }

probe_qwen() {
  timeout 300 env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy node -e "
fetch('http://127.0.0.1:8000/v1/chat/completions', {
  method: 'POST', headers: {'content-type': 'application/json'},
  body: JSON.stringify({model: 'pool-image-text-qwen-md', messages: [{role:'user', content:'Reply OK'}], max_tokens: 3, stream: false})
}).then(r => r.json()).then(d => { if (d.choices) process.exit(0); process.exit(1); }).catch(() => process.exit(1));
" 2>/dev/null
}

# preserve the original infra-block record
if [ -f "$RD/out/R6.status" ] && [ ! -f "$RD/out/R6-infrablock.status" ]; then
  mv "$RD/out/R6.status" "$RD/out/R6-infrablock.status"
  log "preserved original R6.status as R6-infrablock.status"
fi

# probe the rung (4 attempts, 60 s apart — same ladder as the round runner)
log "probing Qwen rung"
qwenok=0
p=0
while [ $p -lt 4 ]; do
  p=$((p + 1))
  if probe_qwen; then qwenok=1; break; fi
  if [ $p -lt 4 ]; then log "probe failed ($p/4), wait 60s"; sleep 60; fi
done
if [ $qwenok -lt 1 ]; then
  log "R6: STILL infra-blocked — rung unreachable after 4 probe attempts"
  echo "infra-blocked" > "$RD/out/R6.status"
  exit 2
fi
log "Qwen rung reachable — running the R6 lane (the round-6 PRIMARY lane)"

env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy \
  PI_CODING_AGENT_DIR="$CFG" \
  bash "$AUDIT/audit-run.sh" \
    --repo "$PROJ" --round impl-ws3-r6 --base "$BASE" --head "$HEAD" \
    --lanes R6 --family-b-lane R6 \
    --model-a "$QWEN" --model-b "$QWEN" \
    --previous "$PREV" \
    --scope "$SCOPE" \
    --lane-timeout 5400 \
  > "$RD/out/R6.audit.out" 2> "$RD/out/R6.audit.err"
ec=$?
log "audit-run.sh exit=$ec status=$(status_of R6)"
log "trailer=[$(grep -m1 '^END-OF-REVIEW' "$RD/out/R6.txt" 2>/dev/null || echo NONE)]"
exit 0