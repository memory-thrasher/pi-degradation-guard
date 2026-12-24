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
# A2.1–A2.7 acceptance items (incl. the review-r1 additions: a21d the cut
# that loses the race, a24c the 4-tile E5 boundary, the R1 x5 threshold pin,
# the post-mortem state sequences; and the review-r2 additions: a21e the
# natural-stop action branch (cut: none, both directions), a26c the scope
# gate on the thinking class, a26d the report-only inertness on the thinking
# class, the cut-timer identity — a21d's compliant reply streams ~200 ms so
# a stale-timer regression aborts it) + the four selftests + fail-capability
# (incl. code-level mutations M9–M11: mutate index.ts, re-run the lane,
# expect RED, restore byte-identical).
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
run_a2() { # <runname> <model> <expect_exit> [K=V ...]
  name="$1"; model="$2"; want="$3"; shift 3
  echo "-- lane $name ($model)"
  LG_RUNS_DIR="$RUNS" bash "$HERE/run-scripted.sh" "$name" "$model" LOOP_GUARD_REPORT_ONLY=0 "$@" \
       > "$HERE/a2/oracle/$name.lane.out" 2>&1
  RC=$?
  # (round 3, R4 F-1) the lane's REAL exit status is asserted: a lane whose
  # final assistant message is a guard ABORTED message exits 1 (pi --print
  # propagates the aborted final run; banked: a22/a23/a27), the rest exit 0.
  # The runner used to exit 0 for any lane that left a session file, so this
  # assertion was vacuous — a hung lane (timeout → 124) or a crash would
  # still snapshot and pass.
  if [ "$RC" -eq "$want" ]; then
    ok "lane $name: exit $RC (expected $want)"
  else
    bad "lane $name: exit $RC (want $want)"; tail -5 "$HERE/a2/oracle/$name.lane.out"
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
# expect_exit: lanes whose final assistant message is stopReason=aborted (the
# guard cut Landed midstream: a22 reloop, a23 direct, a27 reloop) exit 1; a
# final natural stop (incl. a turn_end-only abort decision, a21e) exits 0.
run_a2 a21a r1-recover    0 DEGRADATION_WATCH=on
run_a2 a21b r5-loop       0 DEGRADATION_WATCH=on
run_a2 a21c r2-burnlong   0 DEGRADATION_WATCH=on
run_a2 a21d r1-sync-recover 0 DEGRADATION_WATCH=on
run_a2 a21e r1-burn       0 DEGRADATION_WATCH=on
run_a2 a22  r1-burn-slow  1 DEGRADATION_WATCH=on DEGRADATION_NUDGE_RECURRENCE=1000
run_a2 a23  r5-loop       1 DEGRADATION_WATCH=on DEGRADATION_NUDGE_RECURRENCE=-1
run_a2 a24  kill-ok       0 DEGRADATION_WATCH=on
run_a2 a24b clean-think   0 DEGRADATION_WATCH=on
run_a2 a24c tile4-clean   0 DEGRADATION_WATCH=on
run_a2 a25a r5-loop       0 DEGRADATION_WATCH=subagents PI_SUBAGENT_NAME=ws3-a25
run_a2 a25b r5-loop       0 DEGRADATION_WATCH=subagents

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
run_a2 a26a r5-loop       0 DEGRADATION_WATCH=off
restore_cfg
CFG_RESTORED="yes"
trap - EXIT
if python3 -c "import json;d=json.load(open('$CFG'));assert d['degradation_watch']=='$ORIG_WATCH'" 2>/dev/null; then
  ok "A2.6a: config.json restored after the lane"
else
  bad "A2.6a: config.json not restored"
fi
run_a2 a26b r5-loop       0 DEGRADATION_WATCH=on DEGRADATION_NUDGE_RECURRENCE=123
# A2.6c: the scope gate on the THINKING class — a25b/a26a run r5-loop (tool
# class), whose content makes the watcher early-return before any cut logic;
# this lane is the degenerate thinking burn under watch=off: zero log lines,
# un-truncated burns, no nudge.
run_a2 a26c r1-recover    0 DEGRADATION_WATCH=off
# A2.6d: the report-only inertness on the THINKING class (the true direction
# of the watcher's inertness line — A1 pins only the false direction and the
# tool class): the burn streams to completion, the computed decision is
# logged, zero actions. (env=0 first, then env=1 — env last-wins.)
run_a2 a26d r1-recover    0 DEGRADATION_WATCH=on LOOP_GUARD_REPORT_ONLY=1
run_a2 a27  r5-noncomply  1 DEGRADATION_WATCH=on DEGRADATION_NUDGE_RECURRENCE=1000

# ---------- assertions ----------
echo "== A2 assertions (a2-check.py over session + log + signal) =="
check_case a21a "$HERE/a2/oracle/a21a.dir"
check_case a21b "$HERE/a2/oracle/a21b.dir"
check_case a21c "$HERE/a2/oracle/a21c.dir"
check_case a21d "$HERE/a2/oracle/a21d.dir"
check_case a21e "$HERE/a2/oracle/a21e.dir"
check_case a22  "$HERE/a2/oracle/a22.dir"
check_case a23  "$HERE/a2/oracle/a23.dir"
check_case a24  "$HERE/a2/oracle/a24.dir"
check_case a24b "$HERE/a2/oracle/a24b.dir"
check_case a24c "$HERE/a2/oracle/a24c.dir"
check_case a25a "$HERE/a2/oracle/a25a.dir"
check_case a25b "$HERE/a2/oracle/a25b.dir"
check_case a26a "$HERE/a2/oracle/a26a.dir"
check_case a26b "$HERE/a2/oracle/a26b.dir"
check_case a26c "$HERE/a2/oracle/a26c.dir"
check_case a26d "$HERE/a2/oracle/a26d.dir"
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
if (cd "$HERE" && node --experimental-strip-types action-gate-selftest.mts > "$HERE/a2/oracle/action-gate.out" 2>&1) \
   && grep -q "ACTION-GATE-SELFTEST: GREEN" "$HERE/a2/oracle/action-gate.out"; then
  ok "action-gate selftest: the fail-open/no-re-arm gate (review r1 F-1) — 6 vectors + wiring pin against the REAL predicate"
else
  bad "action-gate selftest"; tail -5 "$HERE/a2/oracle/action-gate.out" 2>/dev/null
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
  # 4. (F-2) a21a: the cut detail's fired count x5 -> x4 -> the threshold
  # pin must fail (5->4 is the dangerous direction: it cuts the E5 legit
  # peak; a24c is the behavioral twin of this pin)
  if [ -n "$D21A" ] && [ -f "$D21A/log-lines.jsonl" ]; then
    mkdir -p "$MUT/m4"
    cp -r "$D21A/." "$MUT/m4/" 2>/dev/null
    # /g: the line carries the string in BOTH the rules map and the detail
    # field (the first-occurrence-only sed replaced the rules copy and left
    # the detail's x5 — proven by the first run staying GREEN)
    sed -i 's/R1 attractor x5/R1 attractor x4/g' "$MUT/m4/log-lines.jsonl"
    if python3 "$HERE/a2-check.py" "$MUT/m4" a21a "$PROSE" > "$MUT/m4.out" 2>&1; then
      bad "fail-capability: a21a with the cut count x5->x4 still passes (the R1 threshold pin is dead)"
    else
      ok "fail-capability: x5 -> x4 in the a21a cut detail goes RED (threshold pin alive)"
    fi
  fi
  # 5. (F-2) a24c: inject a midstream-cut line into the 4-tile clean lane ->
  # its zero-actions assertion must fail (a threshold regression to 4 lands
  # exactly here, behaviorally)
  D24C=$(cat "$HERE/a2/oracle/a24c.dir" 2>/dev/null)
  if [ -n "$D24C" ] && [ -f "$D24C/log-lines.jsonl" ]; then
    mkdir -p "$MUT/m5"
    cp -r "$D24C/." "$MUT/m5/" 2>/dev/null
    python3 - "$MUT/m5/log-lines.jsonl" <<'EOF'
import json, sys
lines = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
for l in lines:
    if l.get("event") == "turn_end":
        l["event"] = "midstream-cut"
        l["action"] = "nudge"
        l["detail"] = "R1 attractor x4 'MUTATED' (midstream)"
        break
open(sys.argv[1], "w").write("\n".join(json.dumps(x) for x in lines) + "\n")
EOF
    if python3 "$HERE/a2-check.py" "$MUT/m5" a24c "$PROSE" > "$MUT/m5.out" 2>&1; then
      bad "fail-capability: a24c with an INJECTED cut still passes (the E5-boundary zero-action check is dead)"
    else
      ok "fail-capability: an injected cut in the 4-tile clean lane goes RED (E5 boundary alive)"
    fi
  fi
  # 6. (F-3) a22: drop the last post-mortem record (an abort) from the state
  # slice -> the state-sequence assertion must fail
  D22S=$(cat "$HERE/a2/oracle/a22.dir" 2>/dev/null)
  if [ -n "$D22S" ] && [ -f "$D22S/state-new.jsonl" ]; then
    mkdir -p "$MUT/m6"
    cp -r "$D22S/." "$MUT/m6/" 2>/dev/null
    head -n -1 "$MUT/m6/state-new.jsonl" > "$MUT/m6/state-new.jsonl.tmp" && mv "$MUT/m6/state-new.jsonl.tmp" "$MUT/m6/state-new.jsonl"
    if python3 "$HERE/a2-check.py" "$MUT/m6" a22 "$PROSE" > "$MUT/m6.out" 2>&1; then
      bad "fail-capability: a22 with a post-mortem record DROPPED still passes (the state-sequence pin is dead)"
    else
      ok "fail-capability: dropping a post-mortem record in a22 goes RED (state sequence alive)"
    fi
  fi
  # 7. (F-1) the action-gate selftest's own fail-capability: flip the
  # fail-open vector's expectation -> the selftest must fail (a selftest
  # that passes when its own vectors are inverted is vacuous)
  if [ -f "$HERE/action-gate-selftest.mts" ]; then
    mkdir -p "$MUT/m7"
    python3 - "$HERE/action-gate-selftest.mts" "$MUT/m7/action-gate-selftest.mts" <<'EOF'
import sys
src = open(sys.argv[1]).read()
needle = '  "fail-open: aborted earlier -> NO act (no re-arm)",\n  canActPure({ ...base, failOpen: true }),\n  false,\n';
assert needle in src, "vector anchor drifted: " + src[:200]
out = src.replace(needle, needle.replace('),\n  false,\n', '),\n  true,\n'), 1)
open(sys.argv[2], "w").write(out)
EOF
    if (cd "$MUT/m7" && cp "$HERE/index.ts" . && node --experimental-strip-types action-gate-selftest.mts > "$MUT/m7.out" 2>&1); then
      bad "fail-capability: the action-gate selftest PASSES with its fail-open vector inverted (the vectors are dead)"
    else
      ok "fail-capability: inverting the fail-open vector makes the action-gate selftest RED"
    fi
  fi
  # 8. (F-4) a21d: blank out the turn_end detail -> the "cut already taken
  # midstream (no double action)" assertion must fail (the F-4 branch is
  # load-bearing for fast-provider burns)
  D21D=$(cat "$HERE/a2/oracle/a21d.dir" 2>/dev/null)
  if [ -n "$D21D" ] && [ -f "$D21D/log-lines.jsonl" ]; then
    mkdir -p "$MUT/m8"
    cp -r "$D21D/." "$MUT/m8/" 2>/dev/null
    python3 - "$MUT/m8/log-lines.jsonl" <<'EOF'
import json, sys
out = []
for line in open(sys.argv[1]):
    line = line.strip()
    if not line:
        continue
    d = json.loads(line)
    if d.get("event") == "turn_end":
        d["detail"] = "mutated"
    out.append(json.dumps(d))
open(sys.argv[1], "w").write("\n".join(out) + "\n")
EOF
    if python3 "$HERE/a2-check.py" "$MUT/m8" a21d "$PROSE" > "$MUT/m8.out" 2>&1; then
      bad "fail-capability: a21d with the turn_end detail MUTATED still passes (the F-4 branch pin is dead)"
    else
      ok "fail-capability: mutating the a21d turn_end detail goes RED (F-4 branch pin alive)"
    fi
  fi

  # ---------- code-level mutations (round 2 F-1/F-2) ----------
  # Mutate THIS tree's index.ts, re-run the lane through the real pi loop,
  # expect the assertion RED, then restore byte-identical (cmp). The
  # mutation either lands (assert count==1) or the oracle fails loudly.
  # Scripts go through heredoc temp files (real newlines — `python3 -c` with
  # a one-line string cannot carry them).
  code_mutation() { # <tag>
    tag="$1"
    cp "$HERE/index.ts" "$MUT/index.ts.bak" || return 1
    if ! python3 "$MUT/$tag.py" "$HERE/index.ts" 2> "$MUT/$tag.pyerr"; then
      cp "$MUT/index.ts.bak" "$HERE/index.ts"
      bad "fail-capability $tag: the mutation itself failed to apply (pattern drift): $(head -1 "$MUT/$tag.pyerr" 2>/dev/null)"
      return 0
    fi
    return 0
  }
  restore_code() {
    cp "$MUT/index.ts.bak" "$HERE/index.ts"
    if cmp -s "$MUT/index.ts.bak" "$HERE/index.ts"; then
      ok "fail-capability: index.ts restored byte-identical"
    else
      bad "fail-capability: index.ts restore FAILED (tree left mutated)"
    fi
  }
  run_mutated_lane() { # <tag> <model> <K=V ...>
    tag="$1"; model="$2"; shift 2
    LG_RUNS_DIR="$RUNS" bash "$HERE/run-scripted.sh" "mut-$tag" "$model" LOOP_GUARD_REPORT_ONLY=0 "$@" > "$MUT/$tag.lane.out" 2>&1
    echo "$tag lane exit=$?"
  }

  # 9. (F-1, round 2) the watcher's SCOPE GATE: remove both gates → the
  # out-of-scope thinking-class lane (a26c) must go RED (the guard cuts and
  # nudges a session the owner never enabled — the triple-converged finding)
  cat > "$MUT/m9.py" <<'PYEOF'
old = """    const scope = mid.scope;
    if (!scope.on) return; // out of scope: zero log lines, zero work
    if (scope.mode !== "acting") return; // report-only stage: the watcher is fully inert"""
new = """    const scope = mid.scope;
    if (false) return; // MUTATED: scope gates removed (F-1)
    if (false) return; // MUTATED: scope gates removed (F-1)"""
import sys
p = sys.argv[1]
s = open(p).read()
assert s.count(old) == 1, f"pattern count {s.count(old)} (want 1)"
open(p, "w").write(s.replace(old, new))
PYEOF
  code_mutation m9
  run_mutated_lane m9 r1-recover DEGRADATION_WATCH=off
  D9=$(ls -dt "$RUNS"/*-mut-m9 2>/dev/null | head -1)
  restore_code
  if [ -n "$D9" ] && [ -s "$D9/session.jsonl" ]; then
    if python3 "$HERE/a2-check.py" "$D9" a26c "$PROSE" > "$MUT/m9.out" 2>&1; then
      bad "fail-capability: a26c with the scope gates REMOVED still passes (the gate is dead code)"
    else
      ok "fail-capability: removing the watcher's scope gate goes RED on a26c (the gate is load-bearing)"
    fi
  else
    bad "fail-capability m9: the mutated lane never produced a run dir"
  fi

  # 10. (F-2, round 2; round 3 R4-F-2) the cut-timer IDENTITY: remove BOTH
  # halves — the fire-time stale check AND the message_end clearTimeout. The
  # round-3 mechanism is generation-keyed (the round-2 reference comparison
  # was dead: message_update emits a {...partialMessage} COPY, message_end the
  # separate finalMessage — agent-loop.js:309,325). Protection split in the
  # deterministic lane: with only the fire-time check removed, the stale +50
  # ms timer aborts a21d's slow compliant reply (~200 ms) → RED; with only
  # the message_end clear removed, the fire-time check still rejects the
  # stale fire (the nudge's message_start bumps the generation inside the 50
  # ms budget) → stays green BY DESIGN (the clear is the structural
  # guarantee for real-world timings where the nudge lands >50 ms after the
  # cut; the fire-time check is the deterministic pin). With both gone,
  # a21d's reply is aborted → RED (the finding the Claude lane reproduced)
  cat > "$MUT/m10.py" <<'PYEOF'
old1 = "      if (msgGen !== cutMsgGen) return;"
new1 = "      if (false) return; // MUTATED: stale-timer identity check removed (F-2)"
old2 = """    if (cutTimer && cutMsgGen !== 0 && e?.message?.role === "assistant" && msgGen === cutMsgGen) {
      clearTimeout(cutTimer);
      cutTimer = null;
      cutMsgGen = 0;
    }"""
new2 = """    if (cutTimer && cutMsgGen !== 0 && e?.message?.role === "assistant" && msgGen === cutMsgGen) {
      // MUTATED: the timer is NOT cleared (F-2)
    }"""
import sys
p = sys.argv[1]
s = open(p).read()
assert s.count(old1) == 1, f"pattern1 count {s.count(old1)} (want 1)"
assert s.count(old2) == 1, f"pattern2 count {s.count(old2)} (want 1)"
s = s.replace(old1, new1).replace(old2, new2)
open(p, "w").write(s)
PYEOF
  code_mutation m10
  run_mutated_lane m10 r1-sync-recover DEGRADATION_WATCH=on
  D10=$(ls -dt "$RUNS"/*-mut-m10 2>/dev/null | head -1)
  restore_code
  if [ -n "$D10" ] && [ -s "$D10/session.jsonl" ]; then
    if python3 "$HERE/a2-check.py" "$D10" a21d "$PROSE" > "$MUT/m10.out" 2>&1; then
      bad "fail-capability: a21d with the timer identity check REMOVED still passes (the stale-timer path is unpinned)"
    else
      ok "fail-capability: removing the cut-timer identity check goes RED on a21d (the stale-timer pin is alive)"
    fi
  else
    bad "fail-capability m10: the mutated lane never produced a run dir"
  fi

  # 11. (F-2, round 2) coupling the turn_end action to a CUT having been
  # taken (the regression class the reviewer named: act only when cutKind is
  # "boundary") → a21e (natural stop, cut: none) must go RED
  cat > "$MUT/m11.py" <<'PYEOF'
old = "      if (canAct) {"
new = "      if (canAct && e?.message?.stopReason === \"toolUse\") { // MUTATED: action coupled to a boundary cut (F-2r2)"
import sys
p = sys.argv[1]
s = open(p).read()
assert s.count(old) == 1, f"pattern count {s.count(old)} (want 1)"
open(p, "w").write(s.replace(old, new))
PYEOF
  code_mutation m11
  run_mutated_lane m11 r1-burn DEGRADATION_WATCH=on
  D11=$(ls -dt "$RUNS"/*-mut-m11 2>/dev/null | head -1)
  restore_code
  if [ -n "$D11" ] && [ -s "$D11/session.jsonl" ]; then
    if python3 "$HERE/a2-check.py" "$D11" a21e "$PROSE" > "$MUT/m11.out" 2>&1; then
      bad "fail-capability: a21e with the action coupled to a boundary cut still passes (the natural-stop branch is unpinned)"
    else
      ok "fail-capability: coupling the action to cutKind=boundary goes RED on a21e (the natural-stop pin is alive)"
    fi
  else
    bad "fail-capability m11: the mutated lane never produced a run dir"
  fi

  # 12. (round 6 R6-F-1 + R4-F-3, independent convergence) the a24c E5-boundary
  # control's CHUNKING: the n=4 midstream instant is only observable because
  # streamTile4CleanTurn yields between tiles AND after the final tile (a single
  # synchronous delta is batched with the text into one message_update and the
  # watcher's `text > 0` guard discards it before mostCommonTile runs). Lower the
  # midstream R1 threshold 5->4: with the chunking intact a24c now fires (n=4 >= 4)
  # and the zero-actions expectation goes RED; if anyone collapses the chunk loop
  # into a synchronous delta the watcher never sees the boundary state, no cut
  # lands, a24c stays CLEAN and THIS mutation's RED expectation fails — so m12
  # pins BOTH the threshold constant and the delivery granularity (it makes the
  # round-5 R4-F-2 "mutation-proven" claim reproducible from the committed tree,
  # and catches the split off-by-one at detector.ts `i < len-30` that only a24c's
  # midstream evaluation can see deterministically).
  cat > "$MUT/m12.py" <<'PYEOF'
old = "const R1_TILE_MIDSTREAM = 5;"
new = "const R1_TILE_MIDSTREAM = 4; // MUTATED: threshold 5->4 (round-6 R6-F1/R4-F3)"
import sys
p = sys.argv[1]
s = open(p).read()
assert s.count(old) == 1, f"pattern count {s.count(old)} (want 1)"
open(p, "w").write(s.replace(old, new))
PYEOF
  code_mutation m12
  run_mutated_lane m12 tile4-clean DEGRADATION_WATCH=on
  D12=$(ls -dt "$RUNS"/*-mut-m12 2>/dev/null | head -1)
  restore_code
  if [ -n "$D12" ] && [ -s "$D12/session.jsonl" ]; then
    if python3 "$HERE/a2-check.py" "$D12" a24c "$PROSE" > "$MUT/m12.out" 2>&1; then
      bad "fail-capability: a24c with the R1 midstream threshold lowered to 4 still passes (the a24c chunking / n=4 boundary instant is unpinned)"
    else
      ok "fail-capability: lowering the R1 midstream threshold to 4 goes RED on a24c (the a24c chunking + boundary pin is alive)"
    fi
  else
    bad "fail-capability m12: the mutated lane never produced a run dir"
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
