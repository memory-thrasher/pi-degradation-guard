#!/bin/sh
# resume-round2.sh — complete the P1/P2/P3 round-2 reviews killed by the
# 1800s lane-timeout (slow Q4 under external router cycling, not 400s).
#
# Each lane is RESUMED from its furthest-along session (pi --session <path>
# --print; docs: "resumes it in its working directory") so no completed work
# is redone. Sequential on Q4. Probe-before (the probe doubles as the
# router's on-demand wake-up call). 3600s per lane (round-2 evidence: a full
# fresh review needs >1800s under current Q4 conditions; a resume needs less).
#
# POSIX sh, dash-safe. No process discovery, no kills.

RD=/home/sid/.local/share/agent-audit/pi/round-2
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg

S_P1="$RD/sessions/P1-retry2/2026-11-03T17-56-20-983Z_01a1a28e-0d77-719e-a397-61f7b40f702a.jsonl"
S_P2="$RD/sessions/P2-retry2/2026-11-03T19-27-52-366Z_01a1a2e1-d82e-73f6-b45e-2a4d3069590f.jsonl"
S_P3="$RD/sessions/P3/2026-11-03T19-58-12-845Z_01a1a2fd-9f6d-75b8-b27f-6fde96de2377.jsonl"

CONTINUE_PROMPT="Your previous review attempt was force-killed by the harness timeout mid-work (infrastructure interruption, not a failure of your work). Continue the review from where you left off; your context contains the audit brief and all completed work. Do not redo work already completed. Finish the remaining checks, then end with the mandatory status trailer as the LAST line of your reply, exactly in this shape:
END-OF-REVIEW status=<clean|findings> count=<n> severity-max=<none|med|high|crit>"

log() { echo "[resume-r2] $*"; }

probe_q4() {
  timeout 60 env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy node -e "
fetch('http://127.0.0.1:8000/v1/chat/completions', {
  method: 'POST', headers: {'content-type': 'application/json'},
  body: JSON.stringify({model: 'Qwen3.8-27B-Q4_K_M', messages: [{role:'user', content:'Reply OK'}], max_tokens: 3, stream: false})
}).then(r => r.json()).then(d => { if (d.choices) process.exit(0); process.exit(1); }).catch(() => process.exit(1));
" 2>/dev/null
}

run_resume() { # $1 = lane, $2 = session file
  lane="$1"; sess="$2"
  out="$RD/out/${lane}-resume.txt"
  ec=0
  env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy \
    PI_CODING_AGENT_DIR="$CFG" \
    timeout -k 30 3600 pi --session "$sess" --print "$CONTINUE_PROMPT" \
    --name "audit-r2-${lane}-resume" \
    > "$out" 2> "$RD/out/${lane}-resume.err" || ec=$?
  echo "$ec" > "$RD/out/${lane}-resume.txt.exit"
  return 0
}

for entry in "P1:$S_P1" "P2:$S_P2" "P3:$S_P3"; do
  lane="${entry%%:*}"; sess="${entry#*:}"
  if [ ! -f "$sess" ]; then
    log "$lane: SKIP — session file missing: $sess"
    continue
  fi
  p=0
  while [ $p -lt 4 ] && ! probe_q4; do
    p=$((p + 1))
    if [ $p -lt 4 ]; then log "$lane: probe failed ($p/4), wait 60s"; sleep 60; fi
  done
  if ! probe_q4; then
    log "$lane: SKIP — Q4 unreachable after 4 probes (infra-blocked)"
    continue
  fi
  log "$lane: resuming from $sess"
  run_resume "$lane" "$sess"
  ec=$(cat "$RD/out/${lane}-resume.txt.exit" 2>/dev/null || echo "?")
  if grep -q "^END-OF-REVIEW " "$RD/out/${lane}-resume.txt" 2>/dev/null; then
    log "$lane: DONE (exit=$ec) trailer: $(grep -m1 '^END-OF-REVIEW ' "$RD/out/${lane}-resume.txt")"
  else
    log "$lane: NO-TRAILER (exit=$ec) — see $RD/out/${lane}-resume.err and the session file"
  fi
done

log "==== RESUME SUMMARY ===="
for lane in P1 P2 P3; do
  ec=$(cat "$RD/out/${lane}-resume.txt.exit" 2>/dev/null || echo -)
  tr=$(grep -m1 "^END-OF-REVIEW " "$RD/out/${lane}-resume.txt" 2>/dev/null || echo NO-TRAILER)
  log "$lane: exit=$ec trailer=[$tr]"
done
log "done"
