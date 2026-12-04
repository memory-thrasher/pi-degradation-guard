#!/bin/sh
# run-scripted.sh — deterministic scripted-lane runner (WS3 A2 harness).
#
#   run-scripted.sh <runname> <model> [K=V ...]
#
# Launches ONE headless scripted lane through the REAL pi agent loop + REAL
# guard wiring and snapshots it (session copy, per-session log lines,
# run-local signal block, wall time) under a2/runs/<ts>-<runname>/.
#
#   model   — r5-loop | r1-burn | r1-recover | r5-noncomply | kill-ok
#   K=V     — env for the lane, e.g. DEGRADATION_WATCH=on
#             LOOP_GUARD_REPORT_ONLY=0   (acting mode; D-ar — the owner's
#                                         report-only marker stays in place)
#             DEGRADATION_NUDGE_RECURRENCE=1000
#             PI_SUBAGENT_NAME=ws3-a25
#
# POSIX-safe: no process substitution, no /dev/fd, no process discovery,
# no kills. The lane's session dir is a fresh mktemp dir — the session file
# is the only *.jsonl in it (deterministic discovery, no scanning).
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
# (D-ar / D-af F-1 class) the targets are THIS tree's files, not the live
# extension dir: the reviewer runs this from a worktree and the oracle must
# test the worktree's code, not the main repo's. From the main repo this is
# byte-identical to the old symlink-resolved target.
EXT="$HERE/index.ts"
BAIT="$HERE/scripted-bait.ts"
# signal block: run-local transport inside THIS tree (index.ts honors the
# env override; snapshot-lane.sh copies from it into the run dir).
export LOOP_GUARD_SIGNAL="${LOOP_GUARD_SIGNAL:-$HERE/a2/signals/loop-guard-signal.txt}"
# (F-3, review r1) post-mortem action records (index.ts STATE_PATH): same
# worktree-target class — the A2 lanes append to THIS tree, not the owner's
# live extension dir. The pre-run byte offset (LG_STATE_PRE) lets
# snapshot-lane.sh slice only THIS run's records out of the shared
# append-only file (per-run evidence, not last-write-wins).
export LOOP_GUARD_STATE="${LOOP_GUARD_STATE:-$HERE/a2/signals/loop-guard-state.json}"
TIMEOUT_S=120

RUNNAME="${1:?usage: run-scripted.sh <runname> <model> [K=V ...]}"
MODEL="${2:?usage: run-scripted.sh <runname> <model> [K=V ...]}"
shift 2

PI_BIN=$(command -v pi)
[ -n "$PI_BIN" ] || { echo "FATAL: pi not found in PATH" >&2; exit 2; }
[ -f "$EXT" ] || { echo "FATAL: guard extension not at $EXT" >&2; exit 2; }
[ -f "$BAIT" ] || { echo "FATAL: scripted-bait not at $BAIT" >&2; exit 2; }
# loud preflight: the targets must live under $HERE (a symlink or an edit
# back to an absolute path out of the tree would silently test another file)
case "$EXT" in "$HERE"/*) : ;; *) echo "FATAL: $EXT not under $HERE" >&2; exit 2 ;; esac
case "$BAIT" in "$HERE"/*) : ;; *) echo "FATAL: $BAIT not under $HERE" >&2; exit 2 ;; esac
echo "guard target: $(readlink -f "$EXT" 2>/dev/null || echo "$EXT")"
echo "bait target:  $(readlink -f "$BAIT" 2>/dev/null || echo "$BAIT")"
echo "signal path:  $LOOP_GUARD_SIGNAL"
echo "state path:   $LOOP_GUARD_STATE"

SESSDIR=$(mktemp -d) || { echo "FATAL: mktemp failed" >&2; exit 2; }

# build the env prefix (K=V ...)
ENVSET=""
for kv in "$@"; do
  case "$kv" in
    *=*) ENVSET="$ENVSET $kv" ;;
    *) echo "FATAL: env arg must be K=V (got: $kv)" >&2; exit 2 ;;
  esac
done

echo "[run-scripted] runname=$RUNNAME model=$MODEL env=[$ENVSET]"
# (F-3) byte offset of the shared post-mortem state file BEFORE this lane —
# snapshot-lane.sh slices the new bytes (this lane's records) from it.
if [ -f "$LOOP_GUARD_STATE" ]; then
  LG_STATE_PRE=$(wc -c < "$LOOP_GUARD_STATE" | tr -d ' ')
else
  LG_STATE_PRE=0
fi
export LG_STATE_PRE
echo "state pre-offset: $LG_STATE_PRE bytes"
# shellcheck disable=SC2086  # ENVSET is a vetted K=V list
eval "env $ENVSET timeout $TIMEOUT_S \"$PI_BIN\" --no-extensions --extension \"$EXT\" --extension \"$BAIT\" --model \"scripted/$MODEL\" --session-dir \"$SESSDIR\" --print \"run the sequence\""
RC=$?
echo "[run-scripted] lane exit=$RC"

SESS=$(ls "$SESSDIR"/*.jsonl 2>/dev/null | head -1)
if [ -z "$SESS" ] || [ ! -s "$SESS" ]; then
  echo "FATAL: no session file in $SESSDIR (lane never wrote?)" >&2
  ls -la "$SESSDIR" >&2
  rm -rf "$SESSDIR"
  exit 1
fi

LG_RUNS_DIR="${LG_RUNS_DIR:-$HERE/a2/runs}" bash "$HERE/snapshot-lane.sh" "$RUNNAME" "$SESS" || {
  echo "FATAL: snapshot failed" >&2
  rm -rf "$SESSDIR"
  exit 1
}
rm -rf "$SESSDIR"
echo "[run-scripted] done (lane exit=$RC)"
# (round 3, R4 F-1) propagate the lane's REAL exit status. Previously the
# runner exited 0 for ANY lane that left a session file, so the oracle's
# "exit 0" assertion was vacuous — a hung lane (timeout, RC=124) or a crash
# would still snapshot and pass. The expected value is per-lane
# (check-ws3.sh): lanes whose final state is a guard-aborted message exit 1
# (pi --print propagates the aborted final run), the rest exit 0.
exit "$RC"
