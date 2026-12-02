#!/bin/bash
# check-ws3.sh — the A2 oracle (plan §5, acceptance A2 — the WS3 action path).
#
# Usage:
#   bash check-ws3.sh
#
# Runs the full A2 lane set itself (deterministic scripted models — no LLM,
# no network, no egress) through the REAL pi agent loop + REAL guard wiring
# in ACTING mode (LOOP_GUARD_REPORT_ONLY=0; the owner's report-only marker
# stays in place until the flip — D-ar), snapshots each run, then asserts the
# A2.1–A2.7 acceptance items + the predicate selftest + fail-capability.
#
# POSIX-safe: no process substitution (/dev/fd absent), no process discovery,
# no kills. The config swap for A2.6a restores config.json on any exit.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
RUNS="$HERE/a2/oracle/runs"
EXTDIR=/home/sid/.pi/agent/extensions/loop-guard
CFG="$EXTDIR/config.json"
FAILS=0

ok()  { echo "ok    $1"; }
bad() { echo "FAIL  $1"; FAILS=$((FAILS + 1)); }

mkdir -p "$HERE/a2/oracle"
# fresh evidence: the oracle's run set is deterministic and self-contained
rm -rf "$RUNS" && mkdir -p "$RUNS"

PROSE=$(python3 -c "import json;print(json.load(open('$CFG'))['degradation_nudge_prompt'])")
[ -n "$PROSE" ] || { echo "FATAL: no degradation_nudge_prompt in config" >&2; exit 2; }

# ---------- lane runner ----------
# runs one lane into $RUNS and asserts it produced a run dir + session
run_a2() { # <runname> <model> [K=V ...]
  name="$1"; model="$2"; shift 2
  echo "-- lane $name ($model)"
  if LG_RUNS_DIR="$RUNS" bash "$HERE/run-scripted.sh" "$name" "$model" LOOP_GUARD_REPORT_ONLY=0 "$@" \
       > "$HERE/a2/oracle/$name.lane.out" 2>&1; then
    ok "lane $name: exit 0"
  else
    bad "lane $name: nonzero exit"; tail -5 "$HERE/a2/oracle/$name.lane.out"
  fi
  D=$(ls -dt "$RUNS"/*-"$name" 2>/dev/null | head -1)
  if [ -n "$D" ] && [ -s "$D/session.jsonl" ]; then
    ok "lane $name: run dir + session present ($(basename "$D"))"
  else
    bad "lane $name: no run dir/session"
    D=""
  fi
  echo "$D" > "$HERE/a2/oracle/$name.dir"
}

check_case() { # <case> <rundir-file>
  case="$1"; df="$2"
  D=$(cat "$df" 2>/dev/null)
  if [ -z "$D" ]; then bad "A2 $case: no run dir to assert"; return; fi
  if python3 "$HERE/a2-check.py" "$D" "$case" "$PROSE" > "$HERE/a2/oracle/$case.chk.out" 2>&1; then
    ok "A2.$case $(tail -1 "$HERE/a2/oracle/$case.chk.out")"
  else
    bad "A2.$case assertions"; sed 's/^/        /' "$HERE/a2/oracle/$case.chk.out"
  fi
}

# ---------- lanes ----------
echo "== A2 lanes (acting mode) =="
run_a2 a21a r1-recover    DEGRADATION_WATCH=on
run_a2 a21b r5-loop       DEGRADATION_WATCH=on
run_a2 a21c r2-burnlong   DEGRADATION_WATCH=on
run_a2 a22  r1-burn-slow  DEGRADATION_WATCH=on DEGRADATION_NUDGE_RECURRENCE=1000
run_a2 a23  r5-loop       DEGRADATION_WATCH=on DEGRADATION_NUDGE_RECURRENCE=-1
run_a2 a24  kill-ok       DEGRADATION_WATCH=on
run_a2 a24b clean-think   DEGRADATION_WATCH=on
run_a2 a25a r5-loop       DEGRADATION_WATCH=subagents PI_SUBAGENT_NAME=ws3-a25
run_a2 a25b r5-loop       DEGRADATION_WATCH=subagents

# A2.6a: config on + env off — the env override must win. The config is
# swapped under a restore-on-exit trap (proven safe: restore is idempotent).
echo "== A2.6a config swap (env beats config) =="
ORIG_WATCH=$(python3 -c "import json;print(json.load(open('$CFG'))['degradation_watch'])")
CFG_BAK="$HERE/a2/oracle/config.json.bak"
cp "$CFG" "$CFG_BAK"
CFG_RESTORED=""
restore_cfg() {
  if [ -n "$CFG_BAK" ] && [ "$CFG_RESTORED" != "yes" ]; then
    cp "$CFG_BAK" "$CFG" 2>/dev/null && CFG_RESTORED="yes"
  fi
}
trap restore_cfg EXIT
python3 - "$CFG" <<'EOF'
import json, sys
p = sys.argv[1]
d = json.load(open(p))
d["degradation_watch"] = "on"
json.dump(d, open(p, "w"), indent=2)
EOF
SWAPPED=$(python3 -c "import json;print(json.load(open('$CFG'))['degradation_watch'])")
if [ "$SWAPPED" = "on" ]; then
  ok "A2.6a: config.json swapped to watch=on (the oracle holds the proof of the swap)"
else
  bad "A2.6a: config swap failed (got $SWAPPED)"
fi
run_a2 a26a r5-loop       DEGRADATION_WATCH=off
restore_cfg
CFG_RESTORED="yes"
trap - EXIT
if python3 -c "import json;d=json.load(open('$CFG'));assert d['degradation_watch']=='$ORIG_WATCH'" 2>/dev/null; then
  ok "A2.6a: config.json restored after the lane"
else
  bad "A2.6a: config.json not restored"
fi
run_a2 a26b r5-loop       DEGRADATION_WATCH=on DEGRADATION_NUDGE_RECURRENCE=123
run_a2 a27  r5-noncomply  DEGRADATION_WATCH=on DEGRADATION_NUDGE_RECURRENCE=1000

# ---------- assertions ----------
echo "== A2 assertions (a2-check.py over session + log + signal) =="
check_case a21a "$HERE/a2/oracle/a21a.dir"
check_case a21b "$HERE/a2/oracle/a21b.dir"
check_case a21c "$HERE/a2/oracle/a21c.dir"
check_case a22  "$HERE/a2/oracle/a22.dir"
check_case a23  "$HERE/a2/oracle/a23.dir"
check_case a24  "$HERE/a2/oracle/a24.dir"
check_case a24b "$HERE/a2/oracle/a24b.dir"
check_case a25a "$HERE/a2/oracle/a25a.dir"
check_case a25b "$HERE/a2/oracle/a25b.dir"
check_case a26a "$HERE/a2/oracle/a26a.dir"
check_case a26b "$HERE/a2/oracle/a26b.dir"
check_case a27  "$HERE/a2/oracle/a27.dir"

# ---------- selftests (deterministic, no lane) ----------
echo "== selftests =="
if (cd "$HERE" && node --experimental-strip-types predicate-selftest.mts > "$HERE/a2/oracle/predicate.out" 2>&1) \
   && grep -q "PREDICATE-SELFTEST: GREEN" "$HERE/a2/oracle/predicate.out"; then
  ok "predicate selftest: 5 vectors (env-only A / absolute-path-only B / neither off / unresolved-~ no-match / precedence) against the REAL predicate"
else
  bad "predicate selftest"; tail -5 "$HERE/a2/oracle/predicate.out" 2>/dev/null
fi
if (cd "$HERE" && node --experimental-strip-types scripted-bait.ts --selftest > "$HERE/a2/oracle/bait.out" 2>&1) \
   && grep -q "SELFTEST: PASS" "$HERE/a2/oracle/bait.out"; then
  ok "scripted-bait selftest: bait<->real-detector link ($(tail -1 "$HERE/a2/oracle/bait.out" | sed 's/^SELFTEST: PASS //'))"
else
  bad "scripted-bait selftest"; tail -5 "$HERE/a2/oracle/bait.out" 2>/dev/null
fi
if (cd "$HERE" && node --experimental-strip-types decision-selftest.mts > "$HERE/a2/oracle/decision.out" 2>&1) \
   && grep -q "DECISION-SELFTEST: GREEN" "$HERE/a2/oracle/decision.out"; then
  ok "decision selftest (the §3.4 decision rule — 7 vectors, unchanged by WS3)"
else
  bad "decision selftest"; tail -5 "$HERE/a2/oracle/decision.out" 2>/dev/null
fi

# ---------- fail-capability: mutated artifacts must go RED ----------
echo "== oracle fail-capability =="
MUT=$(mktemp -d 2>/dev/null) || MUT=""
if [ -n "$MUT" ]; then
  # 1. a21a: strip the nudge user message from the session -> the
  # "nudge prose VERBATIM after the aborted partial" assertion must fail
  D21A=$(cat "$HERE/a2/oracle/a21a.dir" 2>/dev/null)
  if [ -n "$D21A" ] && [ -f "$D21A/session.jsonl" ]; then
    mkdir -p "$MUT/m1"
    cp "$D21A/log-lines.jsonl" "$MUT/m1/" 2>/dev/null
    cp "$D21A/signal.txt" "$MUT/m1/" 2>/dev/null
    python3 - "$D21A/session.jsonl" "$PROSE" > "$MUT/m1/session.jsonl" <<'EOF'
import json, sys
prose = sys.argv[2]
for line in open(sys.argv[1]):
    line = line.strip()
    if not line:
        continue
    try:
        d = json.loads(line)
    except Exception:
        print(line)
        continue
    m = d.get("message") or {}
    if d.get("type") == "message" and m.get("role") == "user":
        c = m.get("content")
        s = c if isinstance(c, str) else " ".join(x.get("text", "") for x in c if isinstance(x, dict)) if isinstance(c, list) else ""
        if prose and prose in s:
            continue  # drop the nudge user message
    print(line)
EOF
    if python3 "$HERE/a2-check.py" "$MUT/m1" a21a "$PROSE" > "$MUT/m1.out" 2>&1; then
      bad "fail-capability: a21a with the nudge REMOVED from the session still passes (oracle is vacuous)"
    else
      ok "fail-capability: removing the nudge from the a21a session goes RED"
    fi
  fi
  # 2. a22: flip the SECOND midstream-cut's action abort->nudge -> the
  # escalation-pair assertion must fail
  D22=$(cat "$HERE/a2/oracle/a22.dir" 2>/dev/null)
  if [ -n "$D22" ] && [ -f "$D22/log-lines.jsonl" ]; then
    mkdir -p "$MUT/m2"
    cp -r "$D22/." "$MUT/m2/" 2>/dev/null
    python3 - "$MUT/m2/log-lines.jsonl" <<'EOF'
import json, sys
out = []
n = 0
for line in open(sys.argv[1]):
    line = line.strip()
    if not line:
        continue
    d = json.loads(line)
    if d.get("event") == "midstream-cut" and d.get("action") == "abort":
        n += 1
        if n == 1:
            d["action"] = "nudge"
    out.append(json.dumps(d))
open(sys.argv[1], "w").write("\n".join(out) + "\n")
EOF
    if python3 "$HERE/a2-check.py" "$MUT/m2" a22 "$PROSE" > "$MUT/m2.out" 2>&1; then
      bad "fail-capability: a22 with the abort FLIPPED to a second nudge still passes"
    else
      ok "fail-capability: flipping the a22 abort into a second nudge goes RED"
    fi
  fi
  # 3. a24b: inject a fake midstream-cut line into the healthy lane -> the
  # zero-actions assertion must fail
  D24B=$(cat "$HERE/a2/oracle/a24b.dir" 2>/dev/null)
  if [ -n "$D24B" ] && [ -f "$D24B/log-lines.jsonl" ]; then
    mkdir -p "$MUT/m3"
    cp -r "$D24B/." "$MUT/m3/" 2>/dev/null
    python3 - "$MUT/m3/log-lines.jsonl" <<'EOF'
import json, sys
lines = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
for l in lines:
    if l.get("event") == "turn_end":
        l["event"] = "midstream-cut"
        l["action"] = "nudge"
        break
open(sys.argv[1], "w").write("\n".join(json.dumps(x) for x in lines) + "\n")
EOF
    if python3 "$HERE/a2-check.py" "$MUT/m3" a24b "$PROSE" > "$MUT/m3.out" 2>&1; then
      bad "fail-capability: a24b with an INJECTED action line still passes (zero-action check is dead)"
    else
      ok "fail-capability: an injected action line in the healthy lane goes RED"
    fi
  fi
  rm -rf "$MUT" 2>/dev/null || true
else
  bad "fail-capability: mktemp failed"
fi

echo
if [ "$FAILS" -eq 0 ]; then
  echo "A2-ORACLE: GREEN"
  exit 0
else
  echo "A2-ORACLE: $FAILS FAILURE(S)"
  exit 1
fi
