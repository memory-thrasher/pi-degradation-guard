#!/bin/sh
# cron-watchdog.sh — independent monitor for long jobs AND for the main
# session itself. Runs every 2 min under system cron (absolute paths only —
# cron has a minimal env; NO process substitution — sandbox may lack /dev/fd).
#
# Registry: watch-registry.jsonl (one JSON per line, appended by the main
# session when it launches a long job).
#   {id, job, statuses:[files], runner_pid: n|null, pane, deadline_min,
#    wake_done, wake_deadline, created, my_session_file}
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
# Wake = herdr pane send-text <pane> "<msg>" + send-keys Enter  (arrives as a
# queued user message in the main session — the E17-proven delivery path).

DIR=/home/sid/projects/pi/tools/loop-guard
REG=$DIR/watch-registry.jsonl
STATE=$DIR/watchdog-state.jsonl
HERDR=/home/sid/.local/bin/herdr
LOCK=$DIR/.watchdog.lock

log() {
  printf '{"ts":"%s","%s":"%s"}\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" >> "$STATE" 2>/dev/null || true
}

# --- single instance ---
if [ -f "$LOCK" ]; then
  OLD=$(cat "$LOCK" 2>/dev/null)
  if [ -n "$OLD" ] && kill -0 "$OLD" 2>/dev/null; then
    exit 0   # another watchdog still running
  fi
fi
echo $$ > "$LOCK" 2>/dev/null || true

[ -f "$REG" ] || exit 0
touch "$STATE" 2>/dev/null || true

# --- send one wake (text + Enter) ---
send_wake() {
  pane="$1"; msg="$2"
  # quote-safe: herdr takes TEXT positionally
  "$HERDR" pane send-text "$pane" "$msg" >/dev/null 2>&1
  "$HERDR" pane send-keys "$pane" Enter >/dev/null 2>&1
}

PENDING=$(grep -c '"state":"pending"' "$REG" 2>/dev/null) || PENDING=0
[ "$PENDING" -gt 0 ] || { log heartbeat "no pending jobs"; exit 0; }

# process each pending entry (line-based; entries are one-line JSON)
grep '"state":"pending"' "$REG" 2>/dev/null | while IFS= read -r entry; do
  ID=$(printf '%s' "$entry" | sed 's/.*"id":"\([^"]*\)".*/\1/')
  [ -z "$ID" ] && continue

  # statuses
  NST=$(printf '%s' "$entry" | grep -o '"statuses":\[[^]]*\]' | grep -o '"[^"]*\.status"' | tr -d '"')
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

  # runner liveness
  RP=$(printf '%s' "$entry" | grep -o '"runner_pid":[0-9]*' | sed 's/.*://')
  RUNNER_DEAD=0
  if [ -n "$RP" ] && [ "$RP" != "null" ]; then
    kill -0 "$RP" 2>/dev/null || RUNNER_DEAD=1
  fi

  # deadline
  CREATED=$(printf '%s' "$entry" | sed 's/.*"created":"\([^"]*\)".*/\1/')
  DL=$(printf '%s' "$entry" | grep -o '"deadline_min":[0-9]*' | sed 's/.*://')
  NOW_E=$(date +%s)
  CR_E=$(date -d "$CREATED" +%s 2>/dev/null) || CR_E=0
  ELAPSED_MIN=0
  [ "$CR_E" -gt 0 ] && ELAPSED_MIN=$(( (NOW_E - CR_E) / 60 ))
  [ -z "$DL" ] && DL=150

  # my session mtime (self-monitor)
  MYF=$(printf '%s' "$entry" | sed 's/.*"my_session_file":"\([^"]*\)".*/\1/')
  MYPATH=$(printf '%s' "$MYF" | sed 's|~|/home/sid|')

  # last wake time for this id (from state)
  LAST_WAKE=$(grep "\"id\":\"$ID\"" "$STATE" 2>/dev/null | grep '"action":"wake"' | tail -1 | sed 's/.*"ts":"\([^"]*\)".*/\1/')
  LAST_WAKE_E=$(date -d "$LAST_WAKE" +%s 2>/dev/null) || LAST_WAKE_E=0
  MY_MTIME_E=$(stat -c %Y "$MYPATH" 2>/dev/null) || MY_MTIME_E=0

  PANE=$(printf '%s' "$entry" | sed 's/.*"pane":"\([^"]*\)".*/\1/')
  W1=$(printf '%s' "$entry" | sed 's/.*"wake_done":"\([^"]*\)".*/\1/')
  W2=$(printf '%s' "$entry" | sed 's/.*"wake_deadline":"\([^"]*\)".*/\1/')

  ACT=""
  REASON=""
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
    # mark entry done (replace state in registry copy)
    grep -v "\"id\":\"$ID\"" "$REG" > "$REG.tmp" 2>/dev/null || true
    printf '%s' "$entry" | sed 's/"state":"pending"/"state":"done"/' >> "$REG.tmp"
    mv "$REG.tmp" "$REG"
  else
    log "heartbeat" "id=$ID $REASON"
  fi
done

log heartbeat "cycle-complete"
rm -f "$LOCK" 2>/dev/null || true
exit 0
