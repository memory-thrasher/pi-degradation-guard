#!/bin/sh
# run-impl-ws3-r3-r5-rerun.sh — re-run ONLY lane R5 (Claude, cold-read) over
# the round-3 object after the round-3 Claude lane infra-failed (401 OAuth
# token expired, $0.00).
#
# Standing rule (owner, 2026-12-04, recorded in MODEL-FAMILIES.md "Lane-5
# replacement"): when claude cannot authenticate at launch, the lane is
# REPLACED, not blocked — provided (a) the 3+ family count holds (the
# replacement must be a model family distinct from the other lanes) and (b)
# the review prompt did not ask for Claude specifically. Here the original
# round-3 brief DID specify Claude, and the owner re-authenticated within the
# hour — so the lane re-runs on Claude as specified. Fallback (if still 401
# at launch): log the reason, mark the lane failed-infra, and hand back to
# the orchestrator with the logged-replacement instruction (a fresh DeepInfra
# draw from a distinct family: MiMo/Seed/MiniMax).
#
# Object: f4352e9..0ef9fde (unchanged — same worktree, same brief).
# Outputs are NEW names (R5-rerun.*) so the original failed record stands.
#
# dash/POSIX safe. No process discovery, no kills.

PROJ=/home/sid/projects/pi
RD=/home/sid/.local/share/agent-audit/pi/round-impl-ws3-r3
CLAUDE_TTL=1200

log() { echo "[r5-rerun] $*"; }

# ---------- auth probe (2 attempts, 30 s apart) ----------
probe() {
  timeout --kill-after=15 90 claude -p --output-format json "Reply with exactly one word: PONG" 2>/dev/null | \
    python3 -c "
import json,sys
try:
    d=json.loads(sys.stdin.read())
    print('ok' if not d.get('is_error') else 'err')
except Exception:
    print('err')
"
}

log "probing claude auth (attempt 1)"
P1=$(probe)
if [ "$P1" != "ok" ]; then
  log "attempt 1 not ok — waiting 30 s — attempt 2"
  sleep 30
  P2=$(probe)
  [ "$P2" = "ok" ] && P1="ok"
fi

if [ "$P1" != "ok" ]; then
  log "STANDING RULE TRIGGERED: claude 401 at launch (both probes failed)"
  log "fallback (logged): replace with a fresh DeepInfra draw from a family"
  log "distinct from Qwen + DeepSeek (MiMo-V2.6-Flash / Seed-2.0-code /"
  log "MiniMax-M3), same cold-read brief $RD/brief-R5.md, then continue the"
  log "round per MODEL-FAMILIES.md 'Lane-5 replacement'."
  echo "failed-infra" > "$RD/out/R5-rerun.status"
  exit 2
fi

log "claude authenticated — running the lane (TTL $CLAUDE_TTL s)"
cd "$RD/worktree" || exit 3
timeout --kill-after=10 "$CLAUDE_TTL" claude -p --output-format stream-json --verbose \
  "$(cat "$RD/brief-R5.md")" \
  --allowedTools "Read,Grep,Glob,Bash(git diff:*),Bash(git show:*),Bash(git log:*),Bash(git status:*)" \
  > "$RD/out/R5-rerun.jsonl" 2> "$RD/out/R5-rerun.err"
ec=$?
log "claude exit=$ec"

# extract the result (same shape as the round-3 runner)
python3 - "$RD/out/R5-rerun.jsonl" "$RD/out/R5-rerun.txt" <<'PYEOF'
import json, sys
src, dst = sys.argv[1], sys.argv[2]
result, cost = None, None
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
        cost = d.get("total_cost_usd")
with open(dst, "w") as fh:
    if result is not None:
        fh.write(result + "\n")
if cost is not None:
    with open(dst + ".cost", "w") as fh:
        fh.write(f"{cost}\n")
PYEOF

if [ $ec -eq 0 ] && grep -q "^END-OF-REVIEW " "$RD/out/R5-rerun.txt" 2>/dev/null; then
  echo "ok" > "$RD/out/R5-rerun.status"
else
  echo "failed" > "$RD/out/R5-rerun.status"
fi
log "status=$(cat "$RD/out/R5-rerun.status") cost=$(cat "$RD/out/R5-rerun.txt.cost" 2>/dev/null || echo -)"
log "trailer=[$(grep -m1 '^END-OF-REVIEW' "$RD/out/R5-rerun.txt" 2>/dev/null || echo NONE)]"
exit 0
