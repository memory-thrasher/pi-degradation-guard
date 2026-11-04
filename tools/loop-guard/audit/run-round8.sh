#!/bin/sh
# run-round8.sh — round-8 plan audit (rotated pass — termination candidate).
# Probe-logic fix vs round 6: the old run_with_probe did `while ! probe` (up to 4)
# and THEN a single-shot `if ! probe` confirmation — a transient failure on the
# confirmation (after a success) SKIPped with no retry (round-6 P2: probe #1 ok,
# probe #2 fail -> SKIP). Now: up to 4 attempts in ONE loop; SKIP only after 4
# consecutive failures.
#
# Rotation (process-standards 03: "rotated or reframed lenses"): the
# lens<->model assignment is swapped for the two highest-yield lenses —
#   P1 (cold-read)   : Qwen (round 3) -> Gemma
#   P2 (data-claims) : Gemma (round 3) -> Qwen
#   P3 (mechanism)   : Gemma (kept)
#   P4 (tests/ops)   : Gemma (kept)
# Second-family rule: P2 (Qwen) ok AND at least one Gemma lane ok.
#
# Diff under review: 351cd00 (v1.7) .. c3f555f (v1.8) — the D-u fold (template constraints, signal format, R5 pairwise, R4 units, Qwen context cap).
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
AUDIT=/home/sid/.local/share/agent-tools/audit-run
RD=/home/sid/.local/share/agent-audit/pi/round-8
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg
PREV=/home/sid/projects/pi/tools/loop-guard/audit/round7-findings.md
BASE=351cd00
HEAD=c3f555f
Q4=llama.cpp/Qwen3.8-27B-Q4_K_M
GEMMA=llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K

log() { echo "[round8] $*"; }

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
      --repo "$PROJ" --round 8 --base "$BASE" --head "$HEAD" \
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

log "==== ROUND 8 SUMMARY ===="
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
