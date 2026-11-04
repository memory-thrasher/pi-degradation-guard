#!/bin/sh
# run-round5-p3.sh — complete round 5: re-run P3 (mechanism) on Qwen.
#
# Why Q4: round-5 P3 on Gemma degenerated 2/2 (thinking-burn attractor on
# the trailer text, detect.py DEGENERATE R1+R2+R4 both attempts; burns
# cap-bounded at 49,152 output tokens). Q4 has the zero-loop record and no
# 49k output cap. Family gate already satisfied by P4 (Gemma) + P1 (Q4).
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
AUDIT=/home/sid/.local/share/agent-tools/audit-run
RD=/home/sid/.local/share/agent-audit/pi/round-5
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg
PREV=/home/sid/projects/pi/tools/loop-guard/audit/round4-findings.md
BASE=a7d04c0
HEAD=c143090
Q4=llama.cpp/Qwen3.8-27B-Q4_K_M

log() { echo "[r5-p3] $*"; }

probe() {
  timeout 60 env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy node -e "
fetch('http://127.0.0.1:8000/v1/chat/completions', {
  method: 'POST', headers: {'content-type': 'application/json'},
  body: JSON.stringify({model: 'Qwen3.8-27B-Q4_K_M', messages: [{role:'user', content:'Reply OK'}], max_tokens: 3, stream: false})
}).then(r => r.json()).then(d => { if (d.choices) process.exit(0); process.exit(1); }).catch(() => process.exit(1));
" 2>/dev/null
}

# clear the failed-attempt artifacts so the re-run starts fresh
rm -f "$RD/out/P3.txt" "$RD/out/P3.err" "$RD/out/P3.status" "$RD/out/P3.txt.exit"
rm -rf "$RD/sessions/P3-rerun"

p=0
while [ $p -lt 4 ] && ! probe; do
  p=$((p + 1))
  if [ $p -lt 4 ]; then log "probe failed ($p/4), wait 60s"; sleep 60; fi
done
if ! probe; then log "P3: SKIP — Q4 unreachable (infra-blocked)"; echo "infra-blocked" > "$RD/out/P3.status"; exit 1; fi

attempt=0
while [ $attempt -lt 3 ]; do
  env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy \
    PI_CODING_AGENT_DIR="$CFG" \
    bash "$AUDIT/audit-run.sh" \
      --repo "$PROJ" --round 5 --base "$BASE" --head "$HEAD" \
      --lanes P3 --family-b-lane P3 \
      --model-a "$Q4" --model-b "$Q4" \
      --scope "plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md tools/loop-guard/fixtures/r4-only-b2696637.jsonl" \
      --previous "$PREV" \
      --lane-timeout 3600
  st=$(cat "$RD/out/P3.status" 2>/dev/null || echo missing)
  if [ "$st" = "ok" ]; then log "P3: ok on attempt $attempt"; break; fi
  if grep -qi "model is not loaded" "$RD/out/P3.err" 2>/dev/null && [ $attempt -lt 2 ]; then
    log "P3: model-not-loaded (attempt $attempt), wait 90s and retry"
    sleep 90; attempt=$((attempt + 1))
  else
    break
  fi
done

log "P3: status=$(cat "$RD/out/P3.status" 2>/dev/null || echo missing) exit=$(cat "$RD/out/P3.txt.exit" 2>/dev/null || echo -) trailer=[$(grep -m1 '^END-OF-REVIEW ' "$RD/out/P3.txt" 2>/dev/null || echo NONE)]"
