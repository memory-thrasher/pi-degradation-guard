#!/usr/bin/env bash
# snapshot-lane.sh <runname> <lane-session.jsonl>
# Banks the evidence for one A1 lane run under a1/runs/<ts>-<runname>/:
#   session copy, wall time, per-session log lines, summary run.json
# POSIX-safe: no process substitution, no /dev/fd.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
RUNNAME="$1"
SESS="$2"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$HERE/a1/runs/$TS-$RUNNAME"
mkdir -p "$OUT"
cp "$SESS" "$OUT/session.jsonl"

# per-session log lines (the session label is `uuid@basename.jsonl` — anchor on @+basename)
BASE="$(basename "$SESS")"
if [ -f /home/sid/.pi/agent/extensions/loop-guard/loop-guard.log ]; then
  grep -F "@$BASE" /home/sid/.pi/agent/extensions/loop-guard/loop-guard.log > "$OUT/log-lines.jsonl" || true
else
  : > "$OUT/log-lines.jsonl"
fi

# wall time + turn/tool counts from the session file (python, no model needed)
python3 - "$OUT" <<'EOF'
import json, sys
out = sys.argv[1]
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
    "runname": None,
    "wall_seconds": round((l - f).total_seconds(), 1) if (f and l) else None,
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
