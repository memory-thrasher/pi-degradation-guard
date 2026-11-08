#!/bin/sh
# cron-watchdog.sh — independent monitor for long jobs AND for the main
# session itself. Runs every 120 s (supervised loop; see unit files for
# host-side systemd use). POSIX sh; NO process substitution (sandbox may
# lack /dev/fd); python3 for JSON handling (registry entries can be
# concatenated on one line — a naive line-per-entry parser produced a
# FALSE "runner died" wake on 2026-11-07 when an append glued onto a
# missing trailing newline; the parser now normalizes via JSON decode).
#
# Registry: watch-registry.jsonl (one JSON object per long job).
#   {id, job, statuses:[files], runner_pid: n|null, pane, deadline_min,
#    wake_done, wake_deadline, created, my_session_file, state}
#
# State: watchdog-state.jsonl (heartbeat + every action, with reason).
#
# Per pending entry, first match wins:
#   1. all status files present + non-empty            -> wake (done)
#   2. any status file says error/infra-blocked        -> wake (done, warning)
#   3. runner_pid set and dead, statuses incomplete    -> wake (runner died)
#   4. elapsed > deadline_min                          -> wake (deadline)
#   5. wake already sent >15min ago AND my_session_file
#      mtime unchanged since that wake                 -> wake (ESCALATION, once)
#   6. otherwise                                        -> heartbeat only
#
# Wake = herdr pane send-text <pane> "<msg>" + send-keys Enter (arrives as a
# queued user message in the main session — the E17-proven delivery path).

# (D-an F1) seams: LOOP_GUARD_DIR / LOOP_GUARD_HERDR make the script
# executable in a scratch dir with a fake herdr — the same pattern as
# snapshot-lane.sh's LOOP_GUARD_LOG/SIGNAL (D-aj F4). The selftest that uses
# them lives in check-ws2.sh (A1.5): two-pass marker, no over-exclusion,
# glued lines, the mark_done<->normalizer string contract, and the /proc
# liveness pin (signal-0 gets EPERM on pid 1 here and falsely said "dead").
DIR=${LOOP_GUARD_DIR:-/home/sid/projects/pi/tools/loop-guard}
REG=$DIR/watch-registry.jsonl
STATE=$DIR/watchdog-state.jsonl
HERDR=${LOOP_GUARD_HERDR:-/home/sid/.local/bin/herdr}
LOCK=$DIR/.watchdog.lock

log() {
  printf '{"ts":"%s","%s":"%s"}\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" >> "$STATE" 2>/dev/null || true
}

# --- single instance ---
if [ -f "$LOCK" ]; then
  OLD=$(cat "$LOCK" 2>/dev/null)
  if [ -n "$OLD" ] && kill -0 "$OLD" 2>/dev/null; then
    exit 0
  fi
fi
echo $$ > "$LOCK" 2>/dev/null || true

[ -f "$REG" ] || exit 0
touch "$STATE" 2>/dev/null || true

# --- send one wake (text + Enter) ---
send_wake() {
  "$HERDR" pane send-text "$1" "$2" >/dev/null 2>&1
  "$HERDR" pane send-keys "$1" Enter >/dev/null 2>&1
}

# --- normalize: emit pending entries, one JSON object per line ---
PEND=$DIR/.watchdog-pending.tmp
python3 - "$REG" "$PEND" <<'PYEOF'
import json, sys
reg, out = sys.argv[1], sys.argv[2]
dec = json.JSONDecoder()
try:
    raw = open(reg).read()
except Exception:
    raw = ''
bad = 0
entries = []
done_ids = set()
for l in raw.split('\n'):
    i = 0
    while i < len(l):
        while i < len(l) and l[i] in ' \t':
            i += 1
        if i >= len(l):
            break
        try:
            o, i = dec.raw_decode(l, i)
        except Exception:
            bad += 1
            break
        if o.get('type') == 'done-marker':
            done_ids.add(o.get('id'))
        else:
            entries.append(o)
# (two-pass: markers may sit AFTER the entry they close — a single forward
# pass would not retroactively exclude earlier pending entries; proven by the
# am-test run where the appended marker left the entry pending)
w = open(out, 'w')
for o in entries:
    if o.get('state') == 'pending' and o.get('id') not in done_ids:
        w.write(json.dumps(o) + '\n')
w.close()
if bad:
    sys.stderr.write('registry-malformed-segments:%d\n' % bad)
PYEOF
PENDING=$(wc -l < "$PEND" 2>/dev/null) || PENDING=0
[ "$PENDING" -gt 0 ] || { rm -f "$PEND" 2>/dev/null; log heartbeat "no pending jobs"; exit 0; }

# --- mark an entry done: APPEND-ONLY marker line (D-am F1: the previous
# read-modify-write could clobber a concurrent main-session append; append
# with O_APPEND never loses either writer) ---
mark_done() {
  printf '{"ts":"%s","id":"%s","type":"done-marker"}\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" >> "$REG"
}

while IFS= read -r entry; do
  ID=$(printf '%s' "$entry" | python3 -c "import json,sys; print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
  [ -z "$ID" ] && continue

  NST=$(printf '%s' "$entry" | python3 -c "import json,sys; print(' '.join(json.load(sys.stdin).get('statuses',[])))" 2>/dev/null)
  NALL=0; NOK=0; WARN=""
  for f in $NST; do
    NALL=$((NALL+1))
    if [ -s "$f" ]; then
      NOK=$((NOK+1))
      case "$(cat "$f" 2>/dev/null)" in
        *error*|*infra-blocked*|*timeout*) WARN="$f" ;;
      esac
    fi
  done

  RP=$(printf '%s' "$entry" | python3 -c "import json,sys; v=json.load(sys.stdin).get('runner_pid'); print(v if v is not None else '')" 2>/dev/null)
  RUNNER_DEAD=0
  # (D-am F1b) liveness via /proc, NOT kill -0: kill -0 returns non-zero both
  # for ESRCH (dead) and EPERM (alive but not signalable — false "dead"),
  # proven by the am-test run using pid 1
  [ -n "$RP" ] && { [ -d "/proc/$RP" ] || RUNNER_DEAD=1; }

  CREATED=$(printf '%s' "$entry" | python3 -c "import json,sys; print(json.load(sys.stdin).get('created',''))" 2>/dev/null)
  DL=$(printf '%s' "$entry" | python3 -c "import json,sys; print(json.load(sys.stdin).get('deadline_min',150))" 2>/dev/null)
  NOW_E=$(date +%s)
  # (D-an F1) empty-string guard: uutils `date -d ""` exits 0 with TODAY at
  # midnight — a missing CREATED would then poison the deadline math
  CR_E=0
  if [ -n "$CREATED" ]; then
    CE=$(date -d "$CREATED" +%s 2>/dev/null)
    case "$CE" in ''|*[!0-9]*) : ;; *) CR_E=$CE ;; esac
  fi
  ELAPSED_MIN=0
  [ "$CR_E" -gt 0 ] && ELAPSED_MIN=$(( (NOW_E - CR_E) / 60 ))
  [ -z "$DL" ] && DL=150

  MYPATH=$(printf '%s' "$entry" | python3 -c "import json,sys,os; print(os.path.expanduser(json.load(sys.stdin).get('my_session_file','')))" 2>/dev/null)

  LAST_WAKE=$(grep "\"id\":\"$ID\"" "$STATE" 2>/dev/null | grep '"action":"wake"' | tail -1 | sed 's/.*"ts":"\([^"]*\)".*/\1/')
  # (D-an F1) empty-string guard: uutils `date -d ""` exits 0 with TODAY at
  # midnight — a missing LAST_WAKE would then read as "woke 15min+ ago" and
  # fire a FALSE ESCALATION on a fresh entry (proven by watchdog selftest B)
  LAST_WAKE_E=0
  if [ -n "$LAST_WAKE" ]; then
    LE=$(date -d "$LAST_WAKE" +%s 2>/dev/null)
    case "$LE" in ''|*[!0-9]*) : ;; *) LAST_WAKE_E=$LE ;; esac
  fi
  MY_MTIME_E=$(stat -c %Y "$MYPATH" 2>/dev/null) || MY_MTIME_E=0

  PANE=$(printf '%s' "$entry" | python3 -c "import json,sys; print(json.load(sys.stdin).get('pane',''))" 2>/dev/null)
  W1=$(printf '%s' "$entry" | python3 -c "import json,sys; print(json.load(sys.stdin).get('wake_done',''))" 2>/dev/null)
  W2=$(printf '%s' "$entry" | python3 -c "import json,sys; print(json.load(sys.stdin).get('wake_deadline',''))" 2>/dev/null)

  ACT=""; REASON=""
  if [ "$NALL" -gt 0 ] && [ "$NOK" -eq "$NALL" ]; then
    ACT="wake"; REASON="all-statuses-present"; MSG="$W1"
  elif [ -n "$WARN" ]; then
    ACT="wake"; REASON="status-error-in:$WARN"; MSG="$W1 (WARNING: a status file says error/infra-blocked — adjudicate)"
  elif [ "$RUNNER_DEAD" -eq 1 ]; then
    ACT="wake"; REASON="runner-pid-dead-statuses-incomplete"; MSG="[watchdog] $ID: RUNNER DIED with incomplete statuses — inspect runner log + lane sessions before concluding."
  elif [ "$ELAPSED_MIN" -gt "$DL" ]; then
    ACT="wake"; REASON="deadline-exceeded-${ELAPSED_MIN}min"; MSG="$W2"
  elif [ "$LAST_WAKE_E" -gt 0 ] && [ $((NOW_E - LAST_WAKE_E)) -gt 900 ] && [ "$MY_MTIME_E" -lt "$LAST_WAKE_E" ]; then
    ACT="wake"; REASON="ESCALATION-wake-ignored-15min"; MSG="[watchdog] ESCALATION: previous wake for $ID got no response from the main session for >15min (session mtime unchanged). Job may be done or stalled — check now: registry $DIR/watch-registry.jsonl"
  else
    ACT="heartbeat"; REASON="pending-elapsed-${ELAPSED_MIN}min-ok=$NOK/$NALL"
  fi

  if [ "$ACT" = "wake" ]; then
    send_wake "$PANE" "$MSG"
    printf '{"ts":"%s","id":"%s","action":"wake","reason":"%s"}\n' \
      "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$ID" "$REASON" >> "$STATE"
    mark_done "$ID"
  else
    log "heartbeat" "id=$ID $REASON"
  fi
done < "$PEND"
rm -f "$PEND" 2>/dev/null

log heartbeat "cycle-complete"
rm -f "$LOCK" 2>/dev/null || true
exit 0
