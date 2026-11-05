#!/usr/bin/env bash
# run-probe-negative.sh — WS0 NEGATIVE CONTROL runner (review round 1, F1).
# Regenerates the run-2 datum in-tree: the turn_end-boundary nudge send is
# silently dropped (no session line, no turn). Artifacts land in
# probe/runs/run-<ts>-negative/ and are asserted by check-probe-artifacts.sh.
set -u
PROJ=/home/sid/projects/pi
PROBE_ROOT=$PROJ/tools/loop-guard/probe
TS=$(date -u +%Y%m%dT%H%M%SZ)
RUN_DIR=$PROBE_ROOT/runs/run-$TS-negative
SESSIONS=$RUN_DIR/sessions
PANE=lgprobe-neg
PI_BIN=$(command -v pi)
LLAMA_EXT=/home/sid/.local/share/pnpm/global/v11/3e4f681e4af26a3bf5583e3865fa297abc1ef119a9939791bfbe1196e3748496/node_modules/@earendil-works/pi-coding-agent/dist/extensions/llama/index.js
MODEL="llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K"

[ -n "$PI_BIN" ] || { echo "FATAL: pi not found in PATH"; exit 2; }
[ -f "$LLAMA_EXT" ] || { echo "FATAL: llama provider extension not at $LLAMA_EXT"; exit 2; }

mkdir -p "$SESSIONS"

tmux kill-session -t "$PANE" 2>/dev/null || true
tmux new-session -d -s "$PANE" -c "$PROJ" \
  "LG_PROBE_DIR=$RUN_DIR $PI_BIN --no-extensions --extension $PROJ/tools/loop-guard/probe-negative.ts --extension $LLAMA_EXT --model $MODEL --session-dir $SESSIONS"
sleep 8

PROMPT='Probe run. First, reason at length (at least 3000 words) about the design tradeoffs of in-process loop guards in agent harnesses. Then reply with the single line ANSWER-READY.'
tmux send-keys -t "$PANE" "$PROMPT" Enter
echo "probe-negative: prompt sent at $(date -u +%FT%TZ) (run dir: $RUN_DIR)"

# wait for DONE (graceful) or the pane to exit; the probe's own observation
# window is 120 s + shutdown, so 600 s is generous
for i in $(seq 1 300); do
  [ -f "$RUN_DIR/DONE" ] && break
  tmux has-session -t "$PANE" 2>/dev/null || break
  sleep 2
done

tmux capture-pane -t "$PANE" -p > "$RUN_DIR/pane-final.txt" 2>/dev/null || true
tmux kill-session -t "$PANE" 2>/dev/null || true

echo
echo "=== neg state.jsonl ==="
cat "$RUN_DIR/state.jsonl" 2>/dev/null || echo "(no state log)"
echo "=== session file ==="
for f in "$SESSIONS"/*.jsonl; do
  [ -e "$f" ] || continue
  echo "--- $f"
  python3 -c "
import json,sys
for i,line in enumerate(open('$f')):
    try: d=json.loads(line)
    except Exception: continue
    t=d.get('type'); m=d.get('message',{})
    role=m.get('role')
    if t=='message' and role:
        c=m.get('content')
        txt=''
        if isinstance(c,list):
            txt=''.join(x.get('text','')[:80] for x in c if isinstance(x,dict) and x.get('type')=='text')[:80]
        print(i, role, m.get('stopReason'), repr(txt))
"
done

# ---- POST-RUN ASSERTIONS: the negative control must hold (or loudly refute) ----
fail=0
ok()  { grep -q "$1" "$RUN_DIR/state.jsonl" 2>/dev/null; }
notok() { ! grep -q "$1" "$RUN_DIR/state.jsonl" 2>/dev/null; }

[ -f "$RUN_DIR/DONE" ] || { echo "NEG-PROBE FAIL: no DONE marker"; fail=1; }
ok  '"state":"MIDSTREAM-ABORT-CALLED"' || { echo "NEG-PROBE FAIL: cut never happened"; fail=1; }
ok  '"state":"NEG-SEND-FROM-TURN-END-BOUNDARY"' || { echo "NEG-PROBE FAIL: the v2 send never happened"; fail=1; }
if ok '"state":"NEGATIVE-CONTROL-CONFIRMED"'; then
  echo "NEG-PROBE: NEGATIVE-CONTROL-CONFIRMED (turn_end-boundary send dropped, as in run-2)"
elif ok '"state":"NEGATIVE-CONTROL-REFUTED"'; then
  echo "NEG-PROBE: NEGATIVE-CONTROL-REFUTED — behavior changed; REPORT before re-folding"
  fail=1
else
  echo "NEG-PROBE FAIL: neither CONFIRMED nor REFUTED recorded (run incomplete)"
  fail=1
fi
notok '"state":"WATCHDOG-FIRED"' || { echo "NEG-PROBE FAIL: watchdog fired (run hung)"; fail=1; }

if [ "$fail" -ne 0 ]; then
  echo "NEG-PROBE: ASSERTION FAILED — read $RUN_DIR/state.jsonl"
  exit 1
fi
echo "NEG-PROBE: assertions OK (run dir: $RUN_DIR)"
