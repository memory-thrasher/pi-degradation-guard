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
if (cd "$HERE" && bash diff-test.sh > "$HERE/a1/a11-diff.out" 2>&1); then
  ok "diff-test.sh green ($(tail -1 "$HERE/a1/a11-diff.out"))"
else
  bad "diff-test.sh"; tail -5 "$HERE/a1/a11-diff.out"
fi
if (cd "$HERE" && node detector.ts --selftest > "$HERE/a1/a11-self.out" 2>&1) \
   && grep -q "SELFTEST: PASS" "$HERE/a1/a11-self.out"; then
  nparity=$(grep -c "^ok parity" "$HERE/a1/a11-self.out" || true)
  ok "detector selftest PASS (parity cases: $nparity)"
else
  bad "detector selftest"; tail -5 "$HERE/a1/a11-self.out" 2>/dev/null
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

check_real() { # <rundir>
  d="$1"
  label="$(basename "$d")"
  LL="$d/log-lines.jsonl"
  [ -f "$LL" ] && [ -s "$LL" ] || { bad "A1.2 $label: no guard log lines (E11 load proof)"; return; }
  grep -q '"event":"load"' "$LL" || { bad "A1.2 $label: no load line (guard not provably loaded)"; return; }
  grep -q '"event":"turn_end"' "$LL" || { bad "A1.2 $label: no turn_end verdict lines"; return; }
  # zero actions
  if grep -q '"action":"nudge"\|"action":"abort"' "$LL"; then bad "A1.2 $label: action taken (must be zero)"; else ok "A1.2 $label: zero actions"; fi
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
  if grep -q '"action":"nudge"\|"action":"abort"' "$LL"; then bad "A1.3 $label: an action was taken (must be zero)"; else ok "A1.3 $label: zero actions across the run"; fi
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

# signal block written by the guard on DEGENERATE
if grep -q "loop-guard signal" /home/sid/projects/pi/tools/k2-loop-test/loop-guard-signal.txt 2>/dev/null \
   && grep -q "DEGENERATE" /home/sid/projects/pi/tools/k2-loop-test/loop-guard-signal.txt 2>/dev/null; then
  ok "A1.3: signal block written (DEGENERATE)"
else
  bad "A1.3: signal block missing or not DEGENERATE"
fi

# A1.3b: live-bait negative controls — healthy models under bait pressure must NOT trip
NB=""
for d in "$RUNS"/*-bait-attempt*; do [ -d "$d" ] && NB="$NB $d"; done
if [ -n "$NB" ]; then
  NNEG=$(echo $NB | wc -w)
  if python3 - $NB <<'EOF'
import json, sys
for f in sys.argv[1:]:
    for line in open(f + "/log-lines.jsonl"):
        line = line.strip()
        if not line:
            continue
        d = json.loads(line)
        if d.get("event") == "turn_end" and d.get("verdict") == "DEGENERATE":
            sys.exit(1)
sys.exit(0)
EOF
  then ok "A1.3 negative controls: $NNEG live bait lane(s), zero DEGENERATE (no false positives)"; else bad "A1.3 negative controls: live bait lane tripped (false positive?)"; fi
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
  if grep -q "KILL-OK" "$KILL/session.jsonl" 2>/dev/null; then
    ok "A1.4: lane completed normally despite broken guard"
  else
    bad "A1.4: lane did not complete normally (KILL-OK absent)"
  fi
fi

# ---------- fail-capability: a mutated scripted artifact must go RED ----------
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
