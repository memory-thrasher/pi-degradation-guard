#!/bin/sh
# run-impl-ws3-r1.sh — implementation review round 1, WS3 (nudge/abort action path).
#
# Object under review: the CODE diff f4352e9 .. 25d7d06 (single commit
# "WS3 implemented (pre-review)"), scoped to the WS3 files: the action path in
# the extension (index.ts), the midstream tile helper (detector.ts), the
# deterministic scripted provider (scripted-bait.ts), the A2 oracle +
# assertion engine + lane runner (check-ws3.sh, a2-check.py, run-scripted.sh,
# snapshot-lane.sh), the predicate selftest, the A2 evidence, the README
# runbook, the brief, loop-state, and the plan of record (D-ar).
# Roles: R4 (code correctness) on Gemma + R6 (testing/evidence adequacy) on
# Qwen. Second-family gate: both ok.
#
# Single-slot queue lesson (2026-11-06): probes use a 300 s timeout; the
# main session shares the Q4 slot — keep main-session turns short while the
# Qwen lane runs.
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
AUDIT=/home/sid/.local/share/agent-tools/audit-run
RD=/home/sid/.local/share/agent-audit/pi/round-impl-ws3-r1
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg
BASE=f4352e9
HEAD=25d7d0688eb4af261bf7652db55eae8df5172c40
Q4=llama.cpp/Qwen3.8-27B-Q4_K_M
GEMMA=llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K

log() { echo "[impl-ws3] $*"; }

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
      --repo "$PROJ" --round impl-ws3-r1 --base "$BASE" --head "$HEAD" \
      --lanes "$lane" --family-b-lane "$lane" \
      --model-a "$Q4" --model-b "$model" \
      --scope "tools/loop-guard/index.ts tools/loop-guard/detector.ts tools/loop-guard/scripted-bait.ts tools/loop-guard/check-ws3.sh tools/loop-guard/a2-check.py tools/loop-guard/predicate-selftest.mts tools/loop-guard/run-scripted.sh tools/loop-guard/snapshot-lane.sh tools/loop-guard/README.md tools/loop-guard/impl/WS3-BRIEF.md tools/loop-guard/a2/ tools/loop-guard/a1/ tools/loop-guard/impl/loop-state.md plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md" \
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

log "==== R4 ($GEMMA) ===="
run_with_probe R4 "$GEMMA" "gemma-4-26B-A4B-it-UD-Q6_K" || true
log "R4: status=$(status_of R4)"

log "==== R6 ($Q4) ===="
run_with_probe R6 "$Q4" "Qwen3.8-27B-Q4_K_M" || true
log "R6: status=$(status_of R6)"

log "==== IMPL-W3 SUMMARY ===="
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
