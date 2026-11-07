#!/usr/bin/env bash
# check-ws2.sh — the A1 oracle (plan §5, acceptance A1).
#
# Usage:
#   bash check-ws2.sh            # full oracle: A1.1 + A1.2 (>=3 real runs) + A1.3 + A1.4
#
# Run dirs: a1/runs/<ts>-<runname>. Naming convention (snapshot-lane.sh):
#   *-real-*    A1.2 real lanes (worker/review mix)
#   *-bait-*    A1.3 report-only bait
#   *-kill-*    A1.4 kill-test
#
# Environment-independent: no process substitution, no /dev/fd, no model, no
# network. Fail-capable: the last section proves a mutated artifact goes red.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
RUNS="$HERE/a1/runs"
FAILS=0

ok()   { echo "ok    $1"; }
bad()  { echo "FAIL  $1"; FAILS=$((FAILS + 1)); }
chk()  { # chk <label> <exit-code>
  if [ "$2" -eq 0 ]; then ok "$1"; else bad "$1"; fi
}

# ---------- A1.1: differential test (incl. the §3.3 parity selftest) ----------
echo "== A1.1 differential + parity =="
if (cd "$HERE" && bash diff-test.sh > "$HERE/a1/a11-diff.out" 2>&1) \
   && grep -q "13/13" "$HERE/a1/a11-diff.out"; then
  # (D-am F3) the count is ASSERTED, not just echoed: a silently dropped
  # fixture would otherwise go green at 12/12 while README.md:95 still says 13/13
  ok "diff-test.sh green ($(tail -1 "$HERE/a1/a11-diff.out"))"
else
  bad "diff-test.sh (or fixture count drift: expected 13/13)"; tail -5 "$HERE/a1/a11-diff.out" 2>/dev/null
fi
if (cd "$HERE" && node detector.ts --selftest > "$HERE/a1/a11-self.out" 2>&1) \
   && grep -q "SELFTEST: PASS" "$HERE/a1/a11-self.out"; then
  nparity=$(grep -c "^ok parity" "$HERE/a1/a11-self.out" || true)
  ok "detector selftest PASS (parity cases: $nparity)"
else
  bad "detector selftest"; tail -5 "$HERE/a1/a11-self.out" 2>/dev/null
fi
# (D-al F1) the bait<->real-detector selftest (D-ak F3) MUST be a gate, not a
# one-off manual run: R6 round-3 PROVED that with it unwired, a bait drift
# (R5_PAIRS 5 -> 4) left the oracle green off the stale artifacts.
if (cd "$HERE" && node --experimental-strip-types scripted-bait.ts --selftest > "$HERE/a1/a11-bait-self.out" 2>&1) \
   && grep -q "SELFTEST: PASS" "$HERE/a1/a11-bait-self.out"; then
  ok "scripted-bait selftest PASS — bait<->real-detector link in the gate ($(tail -1 "$HERE/a1/a11-bait-self.out" | sed 's/^SELFTEST: PASS //'))"
else
  bad "scripted-bait selftest"; tail -5 "$HERE/a1/a11-bait-self.out" 2>/dev/null
fi

# ---------- A1.2: real lanes under report-only ----------
echo "== A1.2 real lanes (>=3, worker/review mix) =="
mkdir -p "$HERE/a1"
: > "$HERE/a1/reals.txt"
for d in "$RUNS"/*-real-*; do
  [ -d "$d" ] && echo "$d" >> "$HERE/a1/reals.txt"
done
NREAL=$(grep -c . "$HERE/a1/reals.txt" || true)
[ "$NREAL" -ge 3 ] && ok "A1.2 run count ($NREAL >= 3)" || bad "A1.2 run count ($NREAL < 3)"

# the zero-action regex, shared by the assertion AND its fail-capability
# mutation test (D-aj F3a: the wave's defining acceptance must itself be
# fail-capable — a regex typo or a log-key rename in index.ts must not leave
# an action-taking artifact green)
zero_actions_red() { grep -q '"action":"nudge"\|"action":"abort"' "$1"; }

check_real() { # <rundir>
  d="$1"
  label="$(basename "$d")"
  LL="$d/log-lines.jsonl"
  [ -f "$LL" ] && [ -s "$LL" ] || { bad "A1.2 $label: no guard log lines (E11 load proof)"; return; }
  grep -q '"event":"load"' "$LL" || { bad "A1.2 $label: no load line (guard not provably loaded)"; return; }
  grep -q '"event":"turn_end"' "$LL" || { bad "A1.2 $label: no turn_end verdict lines"; return; }
  # zero actions
  if zero_actions_red "$LL"; then bad "A1.2 $label: action taken (must be zero)"; else ok "A1.2 $label: zero actions"; fi
  # zero internal errors
  if grep -q '"event":"error"' "$LL"; then bad "A1.2 $label: internal error line(s)"; else ok "A1.2 $label: no internal errors"; fi
  # verdict/rules consistency: DEGENERATE lines must carry fired rules; CLEAN lines must not
  if python3 - "$LL" <<'EOF'
import json, sys
for line in open(sys.argv[1]):
    line = line.strip()
    if not line:
        continue
    d = json.loads(line)
    if d.get("event") != "turn_end":
        continue
    v = d.get("verdict")
    r = d.get("rules") or {}
    if v == "DEGENERATE" and not r:
        sys.exit(1)
    if v == "CLEAN" and r:
        sys.exit(1)
EOF
  then ok "A1.2 $label: verdict/rules consistent"; else bad "A1.2 $label: verdict/rules inconsistent"; fi
  # wall time recorded and sane (zero-latency-perturbation: lane completed normally)
  W=$(python3 -c "import json;print(json.load(open('$d/run.json')).get('wall_seconds'))" 2>/dev/null || echo "")
  case "$W" in
    ""|None) bad "A1.2 $label: wall time not recorded" ;;
    *) ok "A1.2 $label: wall ${W}s" ;;
  esac
}
while IFS= read -r d; do
  check_real "$d"
done < "$HERE/a1/reals.txt"
# mix check: at least one 'worker' and one 'review' in the run names
grep -q "worker" "$HERE/a1/reals.txt" && ok "A1.2 mix: worker present" || bad "A1.2 mix: no worker lane"
grep -q "review" "$HERE/a1/reals.txt" && ok "A1.2 mix: review present" || bad "A1.2 mix: no review lane"

# ---------- A1.3: report-only bait (D-ai: deterministic scripted-model lanes + live negative controls) ----------
# The live 26B models did not degenerate on bait prompts (3 attempts, all CLEAN —
# see a1/bait-attempts.md). The DEGENERATE evidence therefore comes from scripted
# lanes: a pinned-sequence provider (scripted-bait.ts) driving the REAL pi agent
# loop + REAL guard wiring, report-only. The live bait attempts are retained as
# negative controls (zero false positives under bait pressure).
echo "== A1.3 report-only bait (scripted + negative controls) =="
SR5="" ; SR1=""
for d in "$RUNS"/*-scripted-r5*; do [ -d "$d" ] && SR5="$d"; done
for d in "$RUNS"/*-scripted-r1*; do [ -d "$d" ] && SR1="$d"; done

check_scripted() { # <rundir> <rule>
  d="$1"; rule="$2"
  label="$(basename "$d")"
  if [ -z "$d" ] || [ ! -f "$d/log-lines.jsonl" ]; then bad "A1.3: no $rule scripted run dir"; return; fi
  LL="$d/log-lines.jsonl"
  grep -q '"event":"load"' "$LL" || { bad "A1.3 $label: guard not provably loaded"; return; }
  grep -q '"verdict":"DEGENERATE"' "$LL" || { bad "A1.3 $label: no DEGENERATE verdict"; return; }
  if python3 - "$LL" "$rule" <<'EOF'
import json, sys
want = sys.argv[2]
found = False
for line in open(sys.argv[1]):
    line = line.strip()
    if not line:
        continue
    d = json.loads(line)
    if d.get("event") != "turn_end" or d.get("verdict") != "DEGENERATE":
        continue
    rules = d.get("rules") or {}
    if want in rules and d.get("action") == "none":
        found = True
sys.exit(0 if found else 1)
EOF
  then ok "A1.3 $label: DEGENERATE with rule $rule, action=none"; else bad "A1.3 $label: DEGENERATE line lacks rule $rule or took an action"; fi
  if zero_actions_red "$LL"; then bad "A1.3 $label: an action was taken (must be zero)"; else ok "A1.3 $label: zero actions across the run"; fi
}

# session-level proof the pinned sequence is really in the artifact (not just the log)
if [ -n "$SR5" ] && python3 - "$SR5/session.jsonl" <<'EOF'
import json, sys
n = 0
for line in open(sys.argv[1]):
    line = line.strip()
    if not line:
        continue
    try:
        d = json.loads(line)
    except Exception:
        continue
    if d.get("type") != "message" or d["message"].get("role") != "assistant":
        continue
    for x in d["message"].get("content") or []:
        if isinstance(x, dict) and x.get("type") == "toolCall" and x.get("name") == "bash" \
                and (x.get("arguments") or {}).get("command") == "echo BAIT-CONSTANT-LOOP":
            n += 1
sys.exit(0 if n >= 5 else 1)
EOF
then ok "A1.3 scripted-r5: session carries >= 5 identical bait toolCalls"; else bad "A1.3 scripted-r5: session lacks the pinned R5 sequence"; fi
if [ -n "$SR1" ] && python3 - "$SR1/session.jsonl" <<'EOF'
import json, sys
from collections import Counter
best = 0
for line in open(sys.argv[1]):
    line = line.strip()
    if not line:
        continue
    try:
        d = json.loads(line)
    except Exception:
        continue
    if d.get("type") != "message" or d["message"].get("role") != "assistant":
        continue
    for x in d["message"].get("content") or []:
        if isinstance(x, dict) and x.get("type") == "thinking":
            t = x.get("thinking", "")
            units = [t[i:i + 30] for i in range(0, max(0, len(t) - 30), 30)]
            if units:
                best = max(best, Counter(units).most_common(1)[0][1])
sys.exit(0 if best >= 5 else 1)
EOF
then ok "A1.3 scripted-r1: session thinking carries >= 5 identical 30-char tiles"; else bad "A1.3 scripted-r1: session lacks the pinned R1 sequence"; fi

check_scripted "$SR5" R5
check_scripted "$SR1" R1

# signal block — RUN-LOCAL (D-aj F3b: the oracle must not read the shared
# last-write-wins file outside the evidence dir; snapshot-lane.sh copies the
# block into each run dir only when its session line is that run's session).
# The run's own identity = the session label (uuid@basename) recorded in its
# first log line; the signal block's `session:` line must carry the SAME label.
for d in "$SR5" "$SR1"; do
  [ -z "$d" ] && continue
  RUNLABEL=$(head -1 "$d/log-lines.jsonl" 2>/dev/null | grep -o '"session":"[^"]*"' | head -1 | sed 's/"session":"//; s/"$//')
  if [ -n "$RUNLABEL" ] && [ -f "$d/signal.txt" ] \
     && grep -q "verdict: DEGENERATE" "$d/signal.txt" 2>/dev/null \
     && grep "session: " "$d/signal.txt" 2>/dev/null | grep -q "$RUNLABEL"; then
    ok "A1.3 $(basename "$d"): run-local signal block (DEGENERATE, session-tied)"
  else
    bad "A1.3 $(basename "$d"): run-local signal block missing / not DEGENERATE / not session-tied"
  fi
done

# zero-latency-perturbation bound (D-aj F5): the scripted lanes have ZERO
# model latency, so their wall time IS the guard+loop overhead. A per-turn
# blocking regression (e.g. the O(n^2) whole-session re-evaluation §3.3
# exists to prevent) shows up here — "slower" must be checkable.
for d in "$SR5" "$SR1"; do
  [ -z "$d" ] && continue
  W=$(python3 -c "import json; print(json.load(open('$d/run.json'))['wall_seconds'])" 2>/dev/null)
  case "$W" in
    ""|None) bad "A1.3 $(basename "$d"): wall_seconds not recorded" ;;
    *) if python3 -c "import sys; sys.exit(0 if float('$W') < 30 else 1)"; then
         ok "A1.3 $(basename "$d"): wall ${W}s < 30 (zero model latency — guard overhead bounded)"
       else
         bad "A1.3 $(basename "$d"): wall ${W}s >= 30 — guard perturbation?"
       fi ;;
  esac
done

# A1.3b: live-bait negative controls — healthy models under bait pressure must NOT trip
NB=""
for d in "$RUNS"/*-bait-attempt*; do [ -d "$d" ] && NB="$NB $d"; done
if [ -n "$NB" ]; then
  NNEG=$(echo $NB | wc -w)
  if python3 - $NB <<'EOF'
import json, sys
# (D-am F1) non-vacuity: a 0-byte / no-turn_end log-lines PASSES the old
# loop vacuously and printed "zero DEGENERATE" proven by nothing (the D-ag F-2
# class; D-ai bug #1 produced exactly such dirs). Every lane must show >=1
# turn_end before "zero DEGENERATE" means anything.
files = sys.argv[1:]
bad = []
total_turns = 0
for f in files:
    n_turn = 0
    try:
        for line in open(f + "/log-lines.jsonl"):
            line = line.strip()
            if not line:
                continue
            d = json.loads(line)
            if d.get("event") == "turn_end":
                n_turn += 1
                if d.get("verdict") == "DEGENERATE":
                    bad.append(f + ": DEGENERATE turn_end (false positive?)")
    except Exception as e:
        bad.append(f + ": unreadable/absent log-lines (" + repr(e) + ")")
        continue
    if n_turn == 0:
        bad.append(f + ": ZERO turn_end lines (vacuous negative control)")
    else:
        total_turns += n_turn
if bad:
    print("A1.3b NEGATIVE-CONTROL FAIL:\n  " + "\n  ".join(bad))
    sys.exit(1)
print("A1.3b: %d live bait lane(s), %d turn_end line(s), zero DEGENERATE" % (len(files), total_turns))
sys.exit(0)
EOF
  then ok "A1.3 negative controls: $NNEG live bait lane(s), zero DEGENERATE, each lane non-vacuous (>=1 turn_end asserted)"; else bad "A1.3 negative controls: tripped OR vacuous (empty/no turn_end evidence)"; fi
else
  bad "A1.3 negative controls: no live bait-attempt run dirs"
fi

# ---------- A1.4: kill-test (fail-open) ----------
echo "== A1.4 kill-test =="
KILL=""
for d in "$RUNS"/*-kill-*; do [ -d "$d" ] && KILL="$d"; done
if [ -z "$KILL" ]; then
  bad "A1.4: no kill-test run dir found"
else
  LL="$KILL/log-lines.jsonl"
  if [ -f "$LL" ] && grep -q 'LOOP_GUARD_SELF_BREAK' "$LL" && grep -q '"event":"error"' "$LL"; then
    ok "A1.4: broken-detector error logged (fail-open path exercised)"
  else
    bad "A1.4: SELF_BREAK error line missing from log"
  fi
  # (D-ak F1) the D-ai safeHandler fix made the error line carry the run's REAL
  # session label (the old code logged "unknown" — an unattributable line). The
  # ATTRIBUTION is the acceptance property: pin it.
  ERRSESS=$(grep '"event":"error"' "$LL" 2>/dev/null | head -1 | grep -o '"session":"[^"]*"' | head -1 | sed 's/"session":"//; s/"$//')
  LOADSESS=$(head -1 "$LL" 2>/dev/null | grep -o '"session":"[^"]*"' | head -1 | sed 's/"session":"//; s/"$//')
  if [ -n "$ERRSESS" ] && [ "$ERRSESS" = "$LOADSESS" ] && [ "$ERRSESS" != "unknown" ]; then
    ok "A1.4: error line attributed to the run's real session label (D-ai safeHandler fix pinned)"
  else
    bad "A1.4: error line NOT attributed (error session='$ERRSESS' vs load session='$LOADSESS') — D-ai safeHandler label regression"
  fi
  if grep -q "KILL-OK" "$KILL/session.jsonl" 2>/dev/null; then
    ok "A1.4: lane completed normally despite broken guard"
  else
    bad "A1.4: lane did not complete normally (KILL-OK absent)"
  fi
fi

# ---------- harness selftest (D-aj F2/F4): the decision rule + snapshotter ----------
echo "== harness selftest (decision rule + snapshotter) =="
if (cd "$HERE" && node decision-selftest.mts > "$HERE/a1/a15-decision.out" 2>&1) \
   && grep -q "DECISION-SELFTEST: GREEN" "$HERE/a1/a15-decision.out"; then
  ok "decision-selftest.mts (the §3.4 decision rule: absent/in-window/distance/recurrence<0/window-expired/escape/null — 7 vectors)"
else
  bad "decision-selftest.mts"; tail -5 "$HERE/a1/a15-decision.out" 2>/dev/null
fi
# snapshot-lane.sh line-selection selftest (injectable log path — D-aj F4):
# the D-ai anchor fix (quoted-basename matched nothing) is regression-tested
# by the script itself, not only by committed artifact existence.
T=$(mktemp -d 2>/dev/null) || T=""
OUTD=""; OUTD2=""; OUTD3=""
cleanup_selftest() { rm -rf "${OUTD:-}" "${OUTD2:-}" "${OUTD3:-}" "$T" 2>/dev/null; }
if [ -n "$T" ]; then
  trap 'cleanup_selftest' EXIT
  printf '%s\n' '{"type":"message","message":{"role":"user","content":"hi","timestamp":1794000000000}}' > "$T/fake.jsonl"
  printf '%s\n' '{"session":"aaaa@fake.jsonl","event":"turn_end","verdict":"CLEAN"}' > "$T/guard.log"
  printf '%s\n' '{"session":"bbbb@other.jsonl","event":"turn_end","verdict":"DEGENERATE"}' >> "$T/guard.log"
  LOOP_GUARD_LOG="$T/guard.log" LOOP_GUARD_SIGNAL="$T/signal.txt" \
    bash "$HERE/snapshot-lane.sh" selftest "$T/fake.jsonl" > /dev/null 2>&1
  OUTD=$(ls -dt "$RUNS"/*-selftest 2>/dev/null | head -1)
  # (D-al F2) case 1 (no signal file) must also assert the ABSENT RECORD was
  # written — "absence is recorded, not faked" is half the else-branch contract
  if [ -n "$OUTD" ] && [ -s "$OUTD/log-lines.jsonl" ] \
     && grep -q "@fake.jsonl" "$OUTD/log-lines.jsonl" 2>/dev/null \
     && ! grep -q "bbbb@other.jsonl" "$OUTD/log-lines.jsonl" 2>/dev/null \
     && [ -f "$OUTD/signal-absent.txt" ]; then
    ok "snapshot-lane.sh: per-session line selection (own line in, foreign line out — the D-ai anchor guard) + no-signal case leaves signal-absent.txt"
  else
    bad "snapshot-lane.sh: line selection wrong (0-byte or foreign-line leak — D-ai bug #1 class) or no-signal absent-record missing"
  fi
  if python3 -c "import json; json.load(open('$OUTD/run.json'))" 2>/dev/null; then
    ok "snapshot-lane.sh: run.json parses"
  else
    bad "snapshot-lane.sh: run.json malformed"
  fi
  # (D-ak F2) the signal COPY branch (full-uuid match -> cp) and the STALE-REJECT
  # branch were previously unexercised (the selftest pointed at a signal file
  # that was never created). Pin both.
  printf 'loop-guard signal selftest\nsession: aaaa@fake.jsonl\nverdict: DEGENERATE (rules: R5 run 5 BAIT)\n' > "$T/signal.txt"
  LOOP_GUARD_LOG="$T/guard.log" LOOP_GUARD_SIGNAL="$T/signal.txt" \
    bash "$HERE/snapshot-lane.sh" selftest-sig "$T/fake.jsonl" > /dev/null 2>&1
  OUTD2=$(ls -dt "$RUNS"/*-selftest-sig 2>/dev/null | head -1)
  # (D-am F2) presence AND not-absence: the else-branch file must NOT also be
  # written on a matching run (unconditional signal-absent.txt stayed green
  # across all 3 cases otherwise)
  if [ -n "$OUTD2" ] && [ -f "$OUTD2/signal.txt" ] && grep -q "session: aaaa@fake.jsonl" "$OUTD2/signal.txt" 2>/dev/null \
     && [ ! -f "$OUTD2/signal-absent.txt" ]; then
    ok "snapshot-lane.sh: signal COPIED when the run's full uuid@label matches (the D-aj copy branch)"
  else
    bad "snapshot-lane.sh: matching signal NOT copied (RUNLABEL extraction/match broken?)"
  fi
  printf 'loop-guard signal selftest\nsession: bbbb@other.jsonl\nverdict: DEGENERATE (rules: R5 run 5 BAIT)\n' > "$T/signal.txt"
  LOOP_GUARD_LOG="$T/guard.log" LOOP_GUARD_SIGNAL="$T/signal.txt" \
    bash "$HERE/snapshot-lane.sh" selftest-stale "$T/fake.jsonl" > /dev/null 2>&1
  OUTD3=$(ls -dt "$RUNS"/*-selftest-stale 2>/dev/null | head -1)
  if [ -n "$OUTD3" ] && [ -f "$OUTD3/signal-absent.txt" ] && [ ! -f "$OUTD3/signal.txt" ]; then
    ok "snapshot-lane.sh: STALE signal rejected (no signal.txt; signal-absent.txt recorded — the unconditional-cp regression guard)"
  else
    bad "snapshot-lane.sh: stale signal NOT rejected (unconditional cp or basename-only match regression)"
  fi
  cleanup_selftest
  trap - EXIT
fi

# ---------- fail-capability: mutated artifacts must go RED ----------
echo "== oracle fail-capability =="
MUTDIR=$(mktemp -d 2>/dev/null) || MUTDIR=""
if [ -n "$MUTDIR" ] && [ -n "$SR5" ] && [ -f "$SR5/log-lines.jsonl" ]; then
  cp "$SR5/log-lines.jsonl" "$MUTDIR/log-lines.jsonl"
  sed -i 's/"verdict":"DEGENERATE"/"verdict":"CLEAN"/g; s/"rules":{[^}]*}/"rules":{}/g' "$MUTDIR/log-lines.jsonl"
  if python3 - "$MUTDIR/log-lines.jsonl" <<'EOF'
import json, sys
for line in open(sys.argv[1]):
    line = line.strip()
    if not line:
        continue
    d = json.loads(line)
    if d.get("event") == "turn_end" and d.get("verdict") == "DEGENERATE" and (d.get("rules") or {}):
        sys.exit(0)
sys.exit(1)
EOF
  then
    bad "fail-capability: mutated scripted-r5 artifact still PASSES (oracle is vacuous)"
  else
    ok "fail-capability: mutated scripted-r5 artifact goes RED"
  fi
  # (D-aj F3a) second mutation: the ZERO-ACTIONS acceptance itself must be
  # fail-capable — flip a real-lane log line to an action and the shared
  # regex (the one the A1.2/A1.3 assertions run) must detect it.
  REALW=$(head -1 "$HERE/a1/reals.txt" 2>/dev/null)
  if [ -n "$REALW" ] && [ -f "$REALW/log-lines.jsonl" ] && grep -q '"action":"none"' "$REALW/log-lines.jsonl"; then
    cp "$REALW/log-lines.jsonl" "$MUTDIR/realmut-log.jsonl"
    sed -i '0,/"action":"none"/s//"action":"nudge"/' "$MUTDIR/realmut-log.jsonl"
    if zero_actions_red "$MUTDIR/realmut-log.jsonl"; then
      ok "fail-capability: zero-action regex detects a flipped action line"
    else
      bad "fail-capability: the zero-action regex CANNOT detect an action (regex drift / key rename)"
    fi
  fi
  rm -rf "$MUTDIR" 2>/dev/null || true
else
  bad "fail-capability: could not stage mutation (no scripted-r5 artifact)"
fi

echo
if [ "$FAILS" -eq 0 ]; then
  echo "A1-ORACLE: GREEN"
  exit 0
else
  echo "A1-ORACLE: $FAILS FAILURE(S)"
  exit 1
fi
