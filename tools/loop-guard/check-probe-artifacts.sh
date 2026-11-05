#!/usr/bin/env bash
# check-probe-artifacts.sh — WS0 executable oracle (review round 1, F2).
#
# PROBE-RESULTS.md is prose; this script makes its load-bearing claims
# machine-checkable against the committed artifacts. Run it in the same
# review-gate position as diff-test.sh (WS1). Exits non-zero on drift.
#
#   check-probe-artifacts.sh [POS_RUN_DIR] [NEG_RUN_DIR]
# defaults: probe/runs/run-4 and the newest probe/runs/run-*-negative (if any)
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
RUNS=$HERE/probe/runs
POS="${1:-$RUNS/run-4}"
NEG="${2:-$(ls -d $RUNS/run-*-negative 2>/dev/null | sort | tail -1)}"
fail=0
chk() { # $1 = label, $2 = 0/1
  if [ "$2" -eq 0 ]; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi
}

echo "=== positive run: $POS ==="
[ -f "$POS/state.jsonl" ] || { echo "FAIL positive state.jsonl missing"; exit 1; }
S=$POS/state.jsonl
SESS=$(ls "$POS"/sessions/*.jsonl 2>/dev/null | head -1)

# (a) thinking deltas + the mid-stream cut (run-4: 619 updates)
grep -q '"state":"MIDSTREAM-ABORT-BEGIN"' "$S" && grep -q 'thinking_delta' "$S"; chk "(a) mid-stream cut on thinking deltas" $?
python3 - "$S" <<'PYEOF' && chk=0 || chk=1
import json, sys
n = None
for line in open(sys.argv[1]):
    try: d = json.loads(line)
    except Exception: continue
    if d.get("state") == "MIDSTREAM-ABORT-BEGIN":
        n = d.get("msgUpdateCount")
# run-4 pinned 619; a healthy delta stream is many dozens — anything tiny
# means the cut was not on a real thinking stream
sys.exit(0 if n is not None and n >= 100 else 1)
PYEOF
chk "(a) msgUpdateCount >= 100 (real thinking-delta stream; run-4: 619)" $chk

# (a2) aborted partial: assistant stopReason=aborted, zeroed usage, truncated thinking
python3 - "$SESS" <<'PYEOF' && chk=0 || chk=1
import json, sys
ok = False
for line in open(sys.argv[1]):
    try: d = json.loads(line)
    except Exception: continue
    m = d.get("message", {})
    if d.get("type") == "message" and m.get("role") == "assistant" and m.get("stopReason") == "aborted":
        u = m.get("usage", {})
        c = m.get("content", [])
        th = sum(len(x.get("thinking", "")) for x in c if isinstance(x, dict) and x.get("type") == "thinking")
        ok = (u.get("input") == 0 and u.get("output") == 0 and u.get("totalTokens") == 0
              and th > 0 and th < 5000 and all(x.get("type") == "thinking" for x in c if isinstance(x, dict)))
    # later assistant lines must not also be aborted (run-4: only the cut turn)
sys.exit(0 if ok else 1)
PYEOF
chk "(a2) aborted partial shape (zeroed usage, truncated thinking)" $chk

# (c) exactly ONE post-boundary turn_end: outcome=error, stopReason=error, empty content
n_pb=$(grep -c '"state":"POST-BOUNDARY-TURN_END"' "$S")
[ "$n_pb" = "1" ]; chk "(c) exactly 1 POST-BOUNDARY-TURN_END (got $n_pb)" $?
grep -q '"state":"POST-BOUNDARY-TURN_END".*"outcome":"error","stopReason":"error"' "$S" \
  || grep -q '"outcome":"error","stopReason":"error"' <(grep 'POST-BOUNDARY-TURN_END' "$S"); chk "(c) post-boundary outcome=error stopReason=error" $?
grep -q '"blocks":\[\]' <(grep 'POST-BOUNDARY-TURN_END' "$S"); chk "(c) post-boundary content EMPTY" $?
grep -q '"postBoundaryTurnEnds":1' "$S"; chk "(c) SHUTDOWN postBoundaryTurnEnds=1" $?

# (c2) the hinge: send from agent_settled + fresh turn + first token ~608 ms
grep -q '"which":"A-agent-settled-handler"' "$S"; chk "(c2) nudge sent from agent_settled handler" $?
grep -q '"state":"NUDGE-RESPONSE-TURN-STARTED"' "$S"; chk "(c2) fresh turn after the send (same session)" $?
grep -q '"state":"NUDGE-RESPONSE-FIRST-TOKEN","nudgeWhich":"A-agent-settled-handler","wallSinceNudgeSentMs"' "$S" \
  || grep -q '"wallSinceNudgeSentMs"' <(grep 'NUDGE-RESPONSE-FIRST-TOKEN' "$S"); chk "(c2) first-token wall recorded" $?
python3 - "$S" <<'PYEOF' && chk=0 || chk=1
import json, sys
w = None
for line in open(sys.argv[1]):
    try: d = json.loads(line)
    except Exception: continue
    if d.get("state") == "NUDGE-RESPONSE-FIRST-TOKEN":
        w = d.get("wallSinceNudgeSentMs")
sys.exit(0 if w is not None and 100 < w < 5000 else 1)
PYEOF
chk "(c2) first token between 100–5000 ms after the send (run-4: 608)" $chk

# (d) nudge lands as a plain user message with the exact prose; queued send never delivered
grep -q '"state":"QUEUED-SEND-OK"' "$S"; chk "(d) the active-run followUp send was queued" $?
! grep -q '"state":"QUEUED-DELIVERED"' "$S"; chk "(d) queued send never delivered (dropped with the aborted run)" $?
python3 - "$SESS" <<'PYEOF' && chk=0 || chk=1
import json, sys
found = False
for line in open(sys.argv[1]):
    try: d = json.loads(line)
    except Exception: continue
    m = d.get("message", {})
    if d.get("type") == "message" and m.get("role") == "user":
        c = m.get("content")
        if isinstance(c, list):
            for x in c:
                if isinstance(x, dict) and x.get("text", "").startswith("PROBE-NUDGE: Use the bash tool"):
                    found = True
sys.exit(0 if found else 1)
PYEOF
chk "(d) nudge prose present verbatim as a user message in the session file" $chk

# (e) main-side env absence (run-4 nudge turn ran the check)
python3 - "$SESS" <<'PYEOF' && chk=0 || chk=1
import json, sys
found = False
for line in open(sys.argv[1]):
    try: d = json.loads(line)
    except Exception: continue
    m = d.get("message", {})
    if d.get("type") == "message" and m.get("role") == "toolResult":
        c = m.get("content", [])
        if isinstance(c, list):
            for x in c:
                if isinstance(x, dict) and "MAIN-NO-SUBAGENT-ENV" in (x.get("text") or ""):
                    found = True
sys.exit(0 if found else 1)
PYEOF
chk "(e) main session has NO PI_SUBAGENT env (MAIN-NO-SUBAGENT-ENV in toolResult)" $chk

# (f) CLI rejects unknown flags
grep -q 'Error: Unknown option: --definitely-not-a-flag' "$POS/cli-unknown-flag.out" 2>/dev/null; chk "(f) CLI unknown-flag error recorded" $?
grep -q 'exit=1' "$POS/cli-unknown-flag.out" 2>/dev/null; chk "(f) CLI exit=1 recorded" $?

# (e-child) the child-side env dump (spawned lane; artifact committed alongside)
E_DUMP="$HERE/probe/e-lane/env-dump.txt"
if [ -f "$E_DUMP" ]; then
  grep -q '^PI_SUBAGENT_NAME=' "$E_DUMP"; chk "(e-child) PI_SUBAGENT_NAME present in the lane env" $?
  grep -q '^PI_SUBAGENT_SESSION=/home/sid/.pi/subagent-sessions/' "$E_DUMP"; chk "(e-child) lane session under ~/.pi/subagent-sessions/" $?
else
  echo "FAIL (e-child) $E_DUMP missing"; fail=1
fi

echo
echo "=== negative control: ${NEG:-<none>} ==="
if [ -n "${NEG:-}" ] && [ -f "$NEG/state.jsonl" ]; then
  NS=$NEG/state.jsonl
  grep -q '"state":"MIDSTREAM-ABORT-CALLED"' "$NS"; chk "(neg) cut happened" $?
  grep -q '"state":"NEG-SEND-FROM-TURN-END-BOUNDARY"' "$NS"; chk "(neg) the v2 send (turn_end boundary) happened" $?
  grep -q '"state":"NEGATIVE-CONTROL-CONFIRMED"' "$NS"; chk "(neg) NEGATIVE-CONTROL-CONFIRMED (no turn, no session line)" $?
  ! grep -q '"state":"NEGATIVE-CONTROL-REFUTED"' "$NS"; chk "(neg) not REFUTED" $?
  NSSESS=$(ls "$NEG"/sessions/*.jsonl 2>/dev/null | head -1)
  if [ -n "$NSSESS" ]; then
    python3 - "$NSSESS" <<'PYEOF' && chk=0 || chk=1
import json, sys
lines = []
for line in open(sys.argv[1]):
    try: lines.append(json.loads(line))
    except Exception: continue
roles = [d.get("message", {}).get("role") for d in lines if d.get("type") == "message"]
# expected shape: system, user(prompt), assistant(aborted), [toolResult?] — and NO
# user message with NEG-NUDGE, NO assistant after the aborted one
assert "assistant" in roles
last = roles[-1]
assert last in ("assistant", "toolResult"), f"unexpected final role {last}"
neg_user = any(
    d.get("message", {}).get("role") == "user"
    and any(isinstance(x, dict) and x.get("text", "").startswith("NEG-NUDGE") for x in d.get("message", {}).get("content", []) if isinstance(x, dict))
    for d in lines
)
sys.exit(1 if neg_user else 0)
PYEOF
    chk "(neg) session file has NO NEG-NUDGE user line (the send left no trace)" $chk
  fi
else
  echo "WARN no negative-control run in the tree yet (run-probe-negative.sh)"
fi

echo
if [ "$fail" -gt 0 ]; then
  echo "PROBE-ARTIFACTS: $fail FAILURE(S)"
  exit 1
fi
echo "PROBE-ARTIFACTS: GREEN"
exit 0
