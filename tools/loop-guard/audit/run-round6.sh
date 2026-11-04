#!/bin/sh
# run-round6.sh — round-6 plan audit (FINAL rotated pass — termination candidate).
#
# Rotation (process-standards 03: "rotated or reframed lenses"): the
# lens<->model assignment is swapped for the two highest-yield lenses —
#   P1 (cold-read)   : Qwen (round 3) -> Gemma
#   P2 (data-claims) : Gemma (round 3) -> Qwen
#   P3 (mechanism)   : Gemma (kept)
#   P4 (tests/ops)   : Gemma (kept)
# Second-family rule: P2 (Qwen) ok AND at least one Gemma lane ok.
#
# Diff under review: c143090 (v1.4) .. 318d263 (v1.6) — the D-r + D-s folds (the only folds not yet reviewed by any lane).
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
AUDIT=/home/sid/.local/share/agent-tools/audit-run
RD=/home/sid/.local/share/agent-audit/pi/round-6
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg
PREV=/home/sid/projects/pi/tools/loop-guard/audit/round5-findings.md
BASE=c143090
HEAD=318d263
Q4=llama.cpp/Qwen3.8-27B-Q4_K_M
GEMMA=llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K

log() { echo "[round6] $*"; }

probe() { # $1 = model id (no provider)
  timeout 60 env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy node -e "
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
      --repo "$PROJ" --round 6 --base "$BASE" --head "$HEAD" \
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

# Gemma lanes first (stable, fast), Qwen last (slow/cycling lesson).
for spec in "P4:$GEMMA:gemma-4-26B-A4B-it-UD-Q6_K" \
            "P3:$GEMMA:gemma-4-26B-A4B-it-UD-Q6_K" \
            "P1:$GEMMA:gemma-4-26B-A4B-it-UD-Q6_K" \
            "P2:$Q4:Qwen3.8-27B-Q4_K_M"; do
  lane="${spec%%:*}"; rest="${spec#*:}"; model="${rest%%:*}"; mid="${rest#*:}"
  if [ "$(status_of "$lane")" = "ok" ]; then log "$lane: already ok; skipping"; continue; fi
  log "==== $lane ($model) ===="
  run_with_probe "$lane" "$model" "$mid" || true
  log "$lane: status=$(status_of "$lane")"
done

log "==== ROUND 6 SUMMARY ===="
for lane in P4 P3 P1 P2; do
  log "$lane: $(status_of "$lane") exit=$(cat "$RD/out/$lane.txt.exit" 2>/dev/null || echo -) trailer=[$(grep -m1 '^END-OF-REVIEW ' "$RD/out/$lane.txt" 2>/dev/null || echo NONE)]"
done
p2=$(status_of P2)
gemma_ok="no"
for lane in P4 P3 P1; do [ "$(status_of "$lane")" = "ok" ] && gemma_ok="yes"; done
if [ "$p2" = "ok" ] && [ "$gemma_ok" = "yes" ]; then
  log "second-family gate: SATISFIED (Qwen P2 ok, Gemma lanes ok)"
else
  log "second-family gate: P2=$p2 gemma_ok=$gemma_ok — report to orchestrator"
fi
log "done"
