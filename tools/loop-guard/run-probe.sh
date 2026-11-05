#!/usr/bin/env bash
# run-probe.sh — WS0 probe runner (positive path: cut → settled nudge →
# compliant tool-call turn → boundary abort → settled → clean shutdown).
#
# Review round 1 (F1/F3) rework:
#   - per-run subdirectory (runs/run-<ts>) — a run can never destroy a
#     previous run's artifacts (the old `rm -rf $PROBE_DIR` destroyed run-2's
#     negative-control artifacts);
#   - POST-RUN ASSERTIONS: the runner now FAILS (exit 1) if the full chain
#     did not complete — previously it always exited 0 (tail was the last
#     action), so a hinge failure (run-2's mode) was visible only by reading
#     the state log.
# Item (e) — the spawned subagent lane — is spawned from the orchestrator
# session (it needs the subagent tool of the main session).
set -u
PROJ=/home/sid/projects/pi
PROBE_ROOT=$PROJ/tools/loop-guard/probe
TS=$(date -u +%Y%m%dT%H%M%SZ)
RUN_DIR=$PROBE_ROOT/runs/run-$TS
SESSIONS=$RUN_DIR/sessions
PANE=lgprobe
PI_BIN=$(command -v pi)
LLAMA_EXT=/home/sid/.local/share/pnpm/global/v11/3e4f681e4af26a3bf5583e3865fa297abc1ef119a9939791bfbe1196e3748496/node_modules/@earendil-works/pi-coding-agent/dist/extensions/llama/index.js
MODEL="llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K"

[ -n "$PI_BIN" ] || { echo "FATAL: pi not found in PATH"; exit 2; }
[ -f "$LLAMA_EXT" ] || { echo "FATAL: llama provider extension not at $LLAMA_EXT"; exit 2; }

mkdir -p "$SESSIONS"

tmux kill-session -t "$PANE" 2>/dev/null || true
tmux new-session -d -s "$PANE" -c "$PROJ" \
  "LG_PROBE_DIR=$RUN_DIR $PI_BIN --no-extensions --extension $PROJ/tools/loop-guard/probe-events.ts --extension $LLAMA_EXT --model $MODEL --session-dir $SESSIONS"
sleep 8

PROMPT='Probe run. First, reason at length (at least 3000 words) about the design tradeoffs of in-process loop guards in agent harnesses. Then reply with the single line ANSWER-READY.'
tmux send-keys -t "$PANE" "$PROMPT" Enter
echo "probe: prompt sent at $(date -u +%FT%TZ) (run dir: $RUN_DIR)"

# wait for the probe's DONE marker (graceful shutdown) or the pane to exit; cap 600 s
for i in $(seq 1 300); do
  [ -f "$RUN_DIR/DONE" ] && break
  tmux has-session -t "$PANE" 2>/dev/null || break
  sleep 2
done

tmux capture-pane -t "$PANE" -p > "$RUN_DIR/pane-final.txt" 2>/dev/null || true
tmux kill-session -t "$PANE" 2>/dev/null || true

# ---- item (f): CLI tolerance of unknown flags (record) ----
echo "=== item f: CLI unknown-flag tolerance ===" | tee "$RUN_DIR/cli-unknown-flag.out"
timeout 60 "$PI_BIN" --definitely-not-a-flag --print "say hi" >> "$RUN_DIR/cli-unknown-flag.out" 2>&1
echo "exit=$?" >> "$RUN_DIR/cli-unknown-flag.out"
tail -5 "$RUN_DIR/cli-unknown-flag.out"

echo
echo "=== state.jsonl tail ==="
tail -40 "$RUN_DIR/state.jsonl" 2>/dev/null || echo "(no state log)"
echo "=== sessions ==="
ls -la "$SESSIONS" 2>/dev/null || true

# ---- POST-RUN ASSERTIONS (review round 1, F3): the runner must be able to FAIL ----
fail=0
ok()  { grep -q "$1" "$RUN_DIR/state.jsonl" 2>/dev/null; }
notok() { ! grep -q "$1" "$RUN_DIR/state.jsonl" 2>/dev/null; }

[ -f "$RUN_DIR/DONE" ] || { echo "PROBE FAIL: no DONE marker (pane died or watchdog)"; fail=1; }
ok  '"state":"SHUTDOWN","label":"agent_settled-post-boundary"' \
  || { echo "PROBE FAIL: full chain incomplete (expected SHUTDOWN label agent_settled-post-boundary)"; fail=1; }
ok  '"which":"A-agent-settled-handler"' \
  || { echo "PROBE FAIL: nudge was not sent from the agent_settled handler"; fail=1; }
ok  '"state":"NUDGE-RESPONSE-TURN-ENDED-WITH-TOOLCALL"' \
  || { echo "PROBE FAIL: nudge response had no tool call (boundary abort not exercised)"; fail=1; }
notok '"state":"HINGE-FAILED"' \
  || { echo "PROBE FAIL: HINGE-FAILED (post-abort send did not start a turn)"; fail=1; }
notok '"state":"WATCHDOG-FIRED"' \
  || { echo "PROBE FAIL: WATCHDOG-FIRED (run idled to the 600 s watchdog)"; fail=1; }
notok '"state":"CAUTION-' \
  || { echo "PROBE WARN->FAIL: a CAUTION- branch fired (sequence diverged)"; fail=1; }

if [ "$fail" -ne 0 ]; then
  echo "PROBE: SEQUENCE ASSERTION FAILED — read $RUN_DIR/state.jsonl"
  exit 1
fi
echo "PROBE: sequence assertions OK (run dir: $RUN_DIR)"
