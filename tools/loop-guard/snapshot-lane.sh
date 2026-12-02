#!/usr/bin/env bash
# snapshot-lane.sh <runname> <lane-session.jsonl>
# Banks the evidence for one lane run under a1/runs/<ts>-<runname>/:
#   session copy, wall time, per-session log lines, run-local signal block,
#   summary run.json
# POSIX-safe: no process substitution, no /dev/fd.
#
# D-aj F3/F4 (WS2 review round 1):
#   - log + signal paths are injectable (LOOP_GUARD_LOG / LOOP_GUARD_SIGNAL)
#     so the script itself is testable (check-ws2.sh selftest);
#   - the DEGENERATE signal block is copied INTO the run dir when its
#     `session:` line matches this session (evidence durability: the oracle
#     must not read a shared last-write-wins file from outside the run dir);
#   - wall time keeps millisecond precision (the D-ai truncation to 0.0 made
#     the scripted lanes' zero-latency-perturbation bound unassertable).
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
RUNNAME="$1"
SESS="$2"
LOG="${LOOP_GUARD_LOG:-/home/sid/.pi/agent/extensions/loop-guard/loop-guard.log}"
SIGNAL="${LOOP_GUARD_SIGNAL:-/home/sid/projects/pi/tools/k2-loop-test/loop-guard-signal.txt}"
# (WS3) runs dir is overridable: A1 evidence stays in a1/runs (banked),
# A2 evidence goes to a2/runs — same snapshot mechanics, separate tree.
RUNS="${LG_RUNS_DIR:-$HERE/a1/runs}"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$RUNS/$TS-$RUNNAME"
mkdir -p "$OUT"
cp "$SESS" "$OUT/session.jsonl"

# per-session log lines (the session label is `uuid@basename.jsonl` — anchor on @+basename)
BASE="$(basename "$SESS")"
if [ -f "$LOG" ]; then
  grep -F "@$BASE" "$LOG" > "$OUT/log-lines.jsonl" || true
else
  : > "$OUT/log-lines.jsonl"
fi

# run-local signal block: the run's identity is the FULL session label
# (uuid@basename) recorded in its first log line. Copy the shared
# last-write-wins block ONLY if its `session:` line carries the same full
# label — a stale block from another run is NOT this run's evidence, and
# absence is then recorded, not faked. (Basename-only matching is the
# D-ai-class trap: it over/under-matches whenever the copy name differs.)
RUNLABEL=$(head -1 "$OUT/log-lines.jsonl" 2>/dev/null | grep -o '"session":"[^"]*"' | head -1 | sed 's/"session":"//; s/"$//')
if [ -n "$RUNLABEL" ] && [ -f "$SIGNAL" ] && grep "session: " "$SIGNAL" 2>/dev/null | grep -q "$RUNLABEL"; then
  cp "$SIGNAL" "$OUT/signal.txt"
else
  echo "no signal block (either CLEAN run or stale from another session)" > "$OUT/signal-absent.txt"
fi

# (F-3, review r1) run-local POST-MORTEM state slice: the state file is
# append-only and SHARED across the oracle's lanes, so the evidence is the
# bytes THIS lane appended (offset LG_STATE_PRE, recorded by run-scripted.sh
# before the lane). A clean lane appends NOTHING — an empty slice is the
# zero-records assertion, not an absence to be faked. (No coreutils byte
# slicing: python3, deterministic.)
STATE="${LOOP_GUARD_STATE:-$HERE/a2/signals/loop-guard-state.json}"
PRE="${LG_STATE_PRE:-0}"
python3 - "$STATE" "$PRE" "$OUT/state-new.jsonl" <<'EOF'
import sys
src, pre, dst = sys.argv[1], int(sys.argv[2]), sys.argv[3]
data = b""
try:
    with open(src, "rb") as f:
        data = f.read()[pre:]
except FileNotFoundError:
    data = b""
with open(dst, "wb") as f:
    f.write(data)
EOF

# wall time + turn/tool counts from the session file (python, no model needed)
python3 - "$OUT" "$RUNNAME" <<'EOF'
import json, sys
out, runname = sys.argv[1], sys.argv[2]
sess = open(out + "/session.jsonl").read().split("\n")
first_ts = last_ts = None
n_asst = 0
n_tool = 0
models = set()
for line in sess:
    line = line.strip()
    if not line:
        continue
    try:
        d = json.loads(line)
    except Exception:
        continue
    m = d.get("message", {}) if d.get("type") == "message" else None
    if d.get("type") == "message" and m:
        ts = m.get("timestamp")
        if ts:
            first_ts = first_ts or ts
            last_ts = ts
        if m.get("role") == "assistant":
            n_asst += 1
            if m.get("model"):
                models.add(m["model"])
            c = m.get("content")
            if isinstance(c, list):
                for x in c:
                    if isinstance(x, dict) and x.get("type") == "toolCall":
                        n_tool += 1
import datetime

def _ts(x):
    if x is None:
        return None
    if isinstance(x, (int, float)):
        v = float(x)
        if v > 1e12:  # epoch millis
            v /= 1000.0
        return datetime.datetime.fromtimestamp(v, datetime.timezone.utc)
    try:
        return datetime.datetime.fromisoformat(str(x).replace("Z", "+00:00"))
    except Exception:
        return None

f = _ts(first_ts)
l = _ts(last_ts)
summary = {
    "runname": runname,
    "wall_seconds": round((l - f).total_seconds(), 3) if (f and l) else None,
    "first_ts": first_ts,
    "last_ts": last_ts,
    "assistant_turns": n_asst,
    "toolcalls": n_tool,
    "models": sorted(models),
}
json.dump(summary, open(out + "/run.json", "w"), indent=2)
print(json.dumps(summary, indent=2))
EOF
echo "SNAPSHOT: $OUT"
