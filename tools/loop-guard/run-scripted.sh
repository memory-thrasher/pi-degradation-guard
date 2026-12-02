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
echo "[run-scripted] done"
exit 0
