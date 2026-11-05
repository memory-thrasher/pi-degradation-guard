#!/usr/bin/env bash
# run-probe.sh — WS0 probe runner
# One short host-side pi TUI session (items a/a2/b/c/c2/d) + CLI unknown-flag probe (f).
# Item (e) — the spawned subagent lane — is spawned from the orchestrator session,
# not here (it needs the subagent tool of the main session).
set -u
PROJ=/home/sid/projects/pi
PROBE_DIR=$PROJ/tools/loop-guard/probe
SESSIONS=$PROBE_DIR/sessions
PANE=lgprobe
PI_BIN=$(command -v pi)
LLAMA_EXT=/home/sid/.local/share/pnpm/global/v11/3e4f681e4af26a3bf5583e3865fa297abc1ef119a9939791bfbe1196e3748496/node_modules/@earendil-works/pi-coding-agent/dist/extensions/llama/index.js
MODEL="llama.cpp/gemma-4-26B-A4B-it-UD-Q6_K"

[ -n "$PI_BIN" ] || { echo "FATAL: pi not found in PATH"; exit 2; }
[ -f "$LLAMA_EXT" ] || { echo "FATAL: llama provider extension not at $LLAMA_EXT"; exit 2; }

rm -rf "$PROBE_DIR"
mkdir -p "$SESSIONS"

tmux kill-session -t "$PANE" 2>/dev/null || true
tmux new-session -d -s "$PANE" -c "$PROJ" \
  "$PI_BIN --no-extensions --extension $PROJ/tools/loop-guard/probe-events.ts --extension $LLAMA_EXT --model $MODEL --session-dir $SESSIONS"
sleep 8

PROMPT='Probe run. First, reason at length (at least 3000 words) about the design tradeoffs of in-process loop guards in agent harnesses. Then reply with the single line ANSWER-READY.'
tmux send-keys -t "$PANE" "$PROMPT" Enter
echo "probe: prompt sent at $(date -u +%FT%TZ)"

# wait for the probe's DONE marker (graceful shutdown) or the pane to exit; cap 600 s
for i in $(seq 1 300); do
  [ -f "$PROBE_DIR/DONE" ] && break
  tmux has-session -t "$PANE" 2>/dev/null || break
  sleep 2
done

tmux capture-pane -t "$PANE" -p > "$PROBE_DIR/pane-final.txt" 2>/dev/null || true
tmux kill-session -t "$PANE" 2>/dev/null || true

# ---- item (f): CLI tolerance of unknown flags (record) ----
echo "=== item f: CLI unknown-flag tolerance ===" | tee "$PROBE_DIR/cli-unknown-flag.out"
timeout 60 "$PI_BIN" --definitely-not-a-flag --print "say hi" >> "$PROBE_DIR/cli-unknown-flag.out" 2>&1
echo "exit=$?" >> "$PROBE_DIR/cli-unknown-flag.out"
tail -5 "$PROBE_DIR/cli-unknown-flag.out"

echo "=== state.jsonl tail ==="
tail -40 "$PROBE_DIR/state.jsonl" 2>/dev/null || echo "(no state log)"
echo "=== sessions ==="
ls -la "$SESSIONS" 2>/dev/null || true
