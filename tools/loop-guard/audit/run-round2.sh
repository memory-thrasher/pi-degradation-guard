#!/bin/sh
# run-round2.sh — round-2 plan audit with Q4 unload resilience.
#
# Context (2026-11-03): round 1's Q4 lanes were killed by an external
# Q4 unload/respawn cycle on the router (not a review failure). This runner:
#   1. runs P4 (Gemma) first — stable, satisfies the second-family gate in
#      the shared round-2 dir (audit-run.sh's gate reads the persisted
#      P4.status on later single-lane runs);
#   2. runs P1, P2, P3 SEQUENTIALLY on Q4, each preceded by a liveness probe
#      (short completion, 60s) with up to 4 probe attempts;
#   3. on a lane that dies with "model is not loaded" (exit via .err) waits
#      90s and re-runs the lane, up to 2 extra times.
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
AUDIT=/home/sid/.local/share/agent-tools/audit-run
RD=/home/sid/.local/share/agent-audit/pi/round-2
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg
PREV=/home/sid/projects/pi/tools/loop-guard/audit/round1-findings.md
BASE=18f84a1
HEAD=dd16030

log() { echo "[round2] $*"; }

probe_q4() {
  # same network recipe as the lanes (sandbox -> router via socat forwarder);
  # the probe also doubles as a wake-up call: if Q4 is unloaded, this
  # request triggers the router's on-demand respawn.
  timeout 60 env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy node -e "
fetch('http://127.0.0.1:8000/v1/chat/completions', {
  method: 'POST', headers: {'content-type': 'application/json'},
  body: JSON.stringify({model: 'Qwen3.8-27B-Q4_K_M', messages: [{role:'user', content:'Reply OK'}], max_tokens: 3, stream: false})
}).then(r => r.json()).then(d => { if (d.choices) process.exit(0); process.exit(1); }).catch(() => process.exit(1));
" 2>/dev/null
}

run_lane() { # $1 = lane name, $2 = model (provider/id)
  lane="$1"; model="$2"
  provider="${model%%/*}"; m="${model#*/}"
  env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy \
    PI_CODING_AGENT_DIR="$CFG" \
    bash "$AUDIT/audit-run.sh" \
      --repo "$PROJ" --round 2 --base "$BASE" --head "$HEAD" \
      --lanes "$lane" --family-b-lane P4 \
      --model-a llama.cpp/Qwen3.8-27B-Q4_K_M \
      --model-b llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K \
      --scope "plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md tools/loop-guard/fixtures/r4-only-b2696637.jsonl" \
      --previous "$PREV" \
      --lane-timeout 1800
  return $?
}

status_of() { cat "$RD/out/$1.status" 2>/dev/null || echo missing; }
err_has_noload() { grep -qi "model is not loaded" "$RD/out/$1.err" 2>/dev/null; }

# ---------- P4 (Gemma) ----------
log "P4 (Gemma)"
if [ "$(status_of P4)" = "ok" ]; then
  log "P4 already ok; skipping"
else
  run_lane P4 llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K
  log "P4 status: $(status_of P4)"
fi

# ---------- P1, P2, P3 (Q4, sequential, probe + retry) ----------
for lane in P1 P2 P3; do
  ok=0
  attempt=0
  while [ $ok -eq 0 ] && [ $attempt -lt 3 ]; do
    attempt=$((attempt + 1))
    log "$lane: probe Q4 (attempt $attempt)"
    p=0
    while [ $p -lt 4 ] && ! probe_q4; do
      p=$((p + 1))
      if [ $p -lt 4 ]; then log "$lane: probe failed ($p/4), wait 60s"; sleep 60; fi
    done
    if ! probe_q4; then
      log "$lane: SKIP — Q4 unreachable after 4 probes (infra-blocked, attempt $attempt)"
      break
    fi
    run_lane "$lane" llama.cpp/Qwen3.8-27B-Q4_K_M
    st=$(status_of "$lane")
    log "$lane status: $st (attempt $attempt)"
    if [ "$st" = "ok" ]; then
      ok=1
      break
    fi
    if err_has_noload "$lane"; then
      log "$lane: died on 'model is not loaded' — wait 90s, re-run"
      sleep 90
      continue
    fi
    # other failure: do not burn retries blindly
    log "$lane: non-400 failure — stopping retries for this lane"
    break
  done
done

# ---------- summary ----------
log "==== ROUND 2 SUMMARY ===="
for lane in P1 P2 P3 P4; do
  ec=$(cat "$RD/out/$lane.exit" 2>/dev/null || echo -)
  tr=$(grep -m1 "^END-OF-REVIEW " "$RD/out/$lane.txt" 2>/dev/null || echo "NO-TRAILER")
  log "$lane: status=$(status_of $lane) exit=$ec trailer=[$tr]"
done
log "run complete"
