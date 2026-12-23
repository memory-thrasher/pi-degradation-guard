#!/bin/sh
# run-impl-ws3-r5.sh — implementation review round 5, WS3 (nudge/abort action
# path). THE BANK GATE: a clean pass (no unresolved real-high findings) over
# the folded object = WS3 is banked; the owner then gets the pre-flip checklist.
#
# Object under review: f4352e9 .. 081690d — the WHOLE WS3 implementation plus
# every fold, including the D-av fold (round 4):
#   25d7d06 WS3 implemented (pre-review)
#   d6d3781 D-as  review round 1 fold
#   0ef9fde D-at  review round 2 fold
#   1a56df7 D-au  review round 3 fold (convergence pass)
#   951d666 round-3 R5 re-run runner
#   27a6def always-abort-when-nudging + burn_chars config + F-1 fixes
#   2666966 D-av: burn_chars detector-leak fix (F-1) + null/empty fail-open (F-3)
#             + regenerated a2/oracle evidence
#   081690d plan: D-av fold record
# Round 4's findings (ALL LANES) + the owner's F-2/F-4 no-test dispositions are
# passed to every lane as "already fixed/dispositioned — do not repeat; if a fix
# or disposition is wrong, report THAT with the finding id".
#
# Lanes (3 families, all parallel — MODEL-FAMILIES.md roster, qwen-primary):
#   R6 (PRIMARY): llama.cpp/pool-image-text-qwen-md (pool rung — owner directive
#      2026-12-23: reference the rung, not a version-pinned model) —
#      testing/evidence adequacy.
#   R4: deepinfra/deepseek-ai/DeepSeek-V4.1-Flash-1017 — code correctness.
#      Fresh logged draw: seed 1798057627958 (r3/r4's model carried over — proven
#      at $0.35, certified non-Qwen; Qwen excluded as primary, Kimi-K3/gemini-3.1-pro
#      excluded per roster budget).
#   R5: Claude (claude -p headless, read-only allowedTools) — cold-read, generic
#      lens. Lane-5 replacement rule (owner 2026-12-04) applies if claude 401s at
#      launch: replace with a logged distinct-family model, never block the gate.
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
AUDIT=/home/sid/.local/share/agent-tools/audit-run
RD=/home/sid/.local/share/agent-audit/pi/round-impl-ws3-r5
CFG=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg
CFGDI=/home/sid/projects/pi/tools/loop-guard/audit/pi-cfg-di
BASE=f4352e9b241a9f3ccf1a75097a1d46f0fd48933b
HEAD=081690d5c9f3ea719709f8376a272e29e38605c2
# Owner 2026-12-23: the Qwen lane references the POOL RUNG, not a version-pinned
# model, so no model version is ever assigned to the lane. The rung routes to
# whatever Qwen the router currently serves. pi-cfg's models.json statically
# defines the rung (+ baseUrl + key) so a fresh pi invocation resolves it.
QWEN=llama.cpp/pool-image-text-qwen-md
DI=deepinfra/deepseek-ai/DeepSeek-V4.1-Flash-1017
PREV=$RD/previous-findings-all.txt
CLAUDE_TTL=1200

SCOPE="tools/loop-guard/index.ts tools/loop-guard/detector.ts tools/loop-guard/scripted-bait.ts tools/loop-guard/check-ws3.sh tools/loop-guard/a2-check.py tools/loop-guard/predicate-selftest.mts tools/loop-guard/action-gate-selftest.mts tools/loop-guard/decision-selftest.mts tools/loop-guard/run-scripted.sh tools/loop-guard/snapshot-lane.sh tools/loop-guard/README.md tools/loop-guard/impl/WS3-BRIEF.md tools/loop-guard/impl/loop-state.md tools/loop-guard/a2/ tools/loop-guard/a1/ plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md"

log() { echo "[impl-ws3-r5] $*"; }

probe_qwen() {
  timeout 300 env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy node -e "
fetch('http://127.0.0.1:8000/v1/chat/completions', {
  method: 'POST', headers: {'content-type': 'application/json'},
  body: JSON.stringify({model: 'pool-image-text-qwen-md', messages: [{role:'user', content:'Reply OK'}], max_tokens: 3, stream: false})
}).then(r => r.json()).then(d => { if (d.choices) process.exit(0); process.exit(1); }).catch(() => process.exit(1));
" 2>/dev/null
}

status_of() { cat "$RD/out/$1.status" 2>/dev/null || echo missing; }

# ---------- lane R6 (Qwen, primary) ----------
lane_r6() {
  env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy \
    PI_CODING_AGENT_DIR="$CFG" \
    bash "$AUDIT/audit-run.sh" \
      --repo "$PROJ" --round impl-ws3-r5 --base "$BASE" --head "$HEAD" \
      --lanes R6 --family-b-lane R6 \
      --model-a "$QWEN" --model-b "$QWEN" \
      --previous "$PREV" \
      --scope "$SCOPE" \
      --lane-timeout 5400 \
    > "$RD/out/R6.audit.out" 2> "$RD/out/R6.audit.err"
  ec=$?
  log "R6: audit-run.sh exit=$ec status=$(status_of R6)"
  return $ec
}

# ---------- lane R4 (DeepInfra draw) ----------
lane_r4() {
  env -u no_proxy -u NO_PROXY NODE_OPTIONS=--use-env-proxy PI_OFFLINE=1 \
    PI_CODING_AGENT_DIR="$CFGDI" \
    bash "$AUDIT/audit-run.sh" \
      --repo "$PROJ" --round impl-ws3-r5 --base "$BASE" --head "$HEAD" \
      --lanes R4 --family-b-lane R4 \
      --model-a "$DI" --model-b "$DI" \
      --previous "$PREV" \
      --scope "$SCOPE" \
      --lane-timeout 3600 \
    > "$RD/out/R4.audit.out" 2> "$RD/out/R4.audit.err"
  ec=$?
  log "R4: audit-run.sh exit=$ec status=$(status_of R4)"
  return $ec
}

# ---------- lane R5 (Claude, cold-read generic lens) ----------
lane_r5() {
  PROMPT="$RD/brief-R5.md"
  {
    echo "# Audit brief — round impl-ws3-r5, lane R5 (Claude, cold-read)"
    echo
    echo "- repo: $PROJ"
    echo "- worktree (read this tree; your cwd is inside it): $RD/worktree"
    echo "- diff against base ($BASE..$HEAD): $RD/diff.patch"
    echo "- in-scope files: $SCOPE"
    echo
    echo "## Your role — cold-read, generic lens"
    echo
    echo "You are the cold-read lane: no specialization. Read the diff and the"
    echo "in-scope files, and find real defects at or above medium severity."
    echo "Quote file and line; explain the concrete failure scenario."
    echo
    if [ -f "$PREV" ]; then
      echo
      echo "## Previous round's findings (do NOT repeat these)"
      echo
      echo "These were found in round 3 and ALREADY FIXED in the object under"
      echo "review. Do not re-report them. If you believe one was fixed wrong,"
      echo "report THAT instead, citing the finding id."
      echo '```'
      cat "$PREV"
      echo '```'
    fi
    echo
    echo "## Reviewer contract"
    cat "$AUDIT/common-preamble.md"
    echo
    echo "## Output"
    echo
    echo "End your final message with exactly one status trailer line:"
    echo "  END-OF-REVIEW status=clean count=0"
    echo "or"
    echo "  END-OF-REVIEW status=findings count=N severity-max=med|high|crit"
    echo "A clean lane reports exactly 'NO FINDINGS' before the trailer."
  } > "$PROMPT"
  # dispatch shape per MODEL-FAMILIES.md: prompt BEFORE --allowedTools
  # cwd = worktree, so Read/Grep/Glob and the git read commands see the tree
  cd "$RD/worktree"
  timeout --kill-after=10 "$CLAUDE_TTL" claude -p --output-format stream-json --verbose \
    "$(cat "$PROMPT")" \
    --allowedTools "Read,Grep,Glob,Bash(git diff:*),Bash(git show:*),Bash(git log:*),Bash(git status:*)" \
    > "$RD/out/R5.jsonl" 2> "$RD/out/R5.err"
  ec=$?
  # extract the result line -> unified out file + status
  python3 - "$RD/out/R5.jsonl" "$RD/out/R5.txt" <<'PYEOF'
import json, sys
src, dst = sys.argv[1], sys.argv[2]
result, is_error, cost = None, False, None
for line in open(src):
    line = line.strip()
    if not line:
        continue
    try:
        d = json.loads(line)
    except Exception:
        continue
    if d.get("type") == "result":
        result = d.get("result") or ""
        is_error = bool(d.get("is_error"))
        cost = d.get("total_cost_usd")
with open(dst, "w") as fh:
    if result is not None:
        fh.write(result + "\n")
if cost is not None:
    with open(dst + ".cost", "w") as fh:
        fh.write(f"{cost}\n")
PYEOF
  if [ $ec -eq 0 ] && grep -q "^END-OF-REVIEW " "$RD/out/R5.txt" 2>/dev/null; then
    echo "ok" > "$RD/out/R5.status"
  else
    echo "failed" > "$RD/out/R5.status"
  fi
  log "R5: claude exit=$ec status=$(status_of R5) cost=$(cat "$RD/out/R5.txt.cost" 2>/dev/null || echo -)"
  return 0
}

log "==== round 5: worktree + diff ===="
mkdir -p "$RD"/{out,sessions,pids}
if [ ! -d "$RD/worktree" ]; then
  git -C "$PROJ" worktree add --detach "$RD/worktree" "$HEAD"
fi
git -C "$PROJ" diff "$BASE" "$HEAD" > "$RD/diff.patch"
log "diff: $(wc -l < "$RD/diff.patch") lines"

log "==== probe: Qwen rung router ===="
p=0; qwenok=0
while [ $p -lt 4 ]; do
  p=$((p + 1))
  if probe_qwen; then qwenok=1; break; fi
  if [ $p -lt 4 ]; then log "Qwen probe failed ($p/4), wait 60s"; sleep 60; fi
done
if [ $qwenok -lt 1 ]; then
  log "R6: SKIP — Qwen rung unreachable after 4 probe attempts (infra-blocked)"
  echo "infra-blocked" > "$RD/out/R6.status"
fi

log "==== launching 3 lanes in parallel ===="
if [ $qwenok -eq 1 ]; then
  ( lane_r6 ) > "$RD/out/R6.lane.out" 2>&1 &
  R6PID=$!
  echo "$R6PID" > "$RD/pids/R6.pid"
else
  R6PID=""
fi
( lane_r4 ) > "$RD/out/R4.lane.out" 2>&1 &
R4PID=$!
echo "$R4PID" > "$RD/pids/R4.pid"
( lane_r5 ) > "$RD/out/R5.lane.out" 2>&1 &
R5PID=$!
echo "$R5PID" > "$RD/pids/R5.pid"
log "pids: R6=${R6PID:-skipped} R4=$R4PID R5=$R5PID"

[ -n "$R6PID" ] && wait "$R6PID" || true
wait "$R4PID" || true
wait "$R5PID" || true

log "==== IMPL-WS3-R5 SUMMARY ===="
for lane in R6 R4 R5; do
  log "$lane: $(status_of $lane) trailer=[$(grep -m1 '^END-OF-REVIEW ' "$RD/out/$lane.txt" 2>/dev/null || echo NONE)]"
done
# DeepInfra draw cost (bench convention: usage.cost in the session jsonls)
python3 - "$RD/sessions/R4" <<'PYEOF' 2>/dev/null | sed 's/^/R4-cost: /'
import glob, json, os, sys
total = 0.0
for f in glob.glob(os.path.join(sys.argv[1], "**", "*.jsonl"), recursive=True):
    for line in open(f):
        try:
            d = json.loads(line)
        except Exception:
            continue
        m = d.get("message", {})
        u = (m.get("usage") or {}) if isinstance(m, dict) else {}
        c = u.get("cost")
        if isinstance(c, (int, float)):
            total += c
if total:
    print(f"deepinfra usage.cost sum: {total:.4f}")
PYEOF
r6=$(status_of R6); r4=$(status_of R4); r5=$(status_of R5)
if [ "$r6" = "ok" ] && [ "$r4" = "ok" ] && [ "$r5" = "ok" ]; then
  log "3-family gate: SATISFIED (Qwen R6 + DeepInfra R4 + Claude R5, all ok)"
else
  log "3-family gate: R6=$r6 R4=$r4 R5=$r5 — report to orchestrator"
fi
log "done"
