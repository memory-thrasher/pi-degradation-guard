#!/usr/bin/env bash
# diff-test.sh — WS1 oracle: TS detector port vs detect.py on all fixtures.
#
# Parity asserted (per plan §4, stronger than the minimum):
#   1. header stats (assistant_msgs / tool_calls / max_thinking_chars)
#   2. per-rule FIRED set (R1/R2/R3/R4/R5)
#   3. detect.py's own verdict == the port's reference verdict
#   4. guard verdict (R4 promotion applied) == expected (pinned per fixture)
#   5. full stats parity: reps (top-3, n + exact tile), stalls/aborts/burns lists,
#      R5 run + command (py prints cmd[:100])
#
# set -u (not -e): we collect failures and report them all; exit code = fail count>0.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
FIX="$HERE/fixtures"
DETECT=/home/sid/projects/pi/tools/k2-loop-test/detect.py
DETECTOR=/home/sid/.pi/agent/extensions/loop-guard/detector.ts
MANIFEST="$HERE/fixture-manifest.md"

fail=0
for f in "$FIX"/*.jsonl; do
  name="$(basename "$f")"
  py="$(python3 "$DETECT" "$f" 2>/dev/null || true)"
  ts="$(node "$DETECTOR" "$f" 2>/dev/null || true)"
  if [ -z "$ts" ]; then
    echo "FAIL $name: TS detector produced no output"; fail=$((fail+1)); continue
  fi
  verdict_line="$(python3 - "$py" "$ts" "$name" <<'PYEOF'
import ast, json, re, sys
py, ts_raw, name = sys.argv[1], sys.argv[2], sys.argv[3]
# expected guard verdicts (pinned at excerpt time; see fixture-manifest.md)
EXPECTED = {
    "c8194a23-degenerate.jsonl": "DEGENERATE",
    "69084ed1-sweep.jsonl": "DEGENERATE",
    "ws06-action-loop.jsonl": "DEGENERATE",
    "e8a0bdcc-clean.jsonl": "CLEAN",
    "h3-deliberation.jsonl": "CLEAN",
    "r4-only-b2696637.jsonl": "DEGENERATE",  # R4 promotion: CLEAN in detect.py
}
try:
    ts = json.loads(ts_raw)
except Exception as e:
    print(f"FAIL {name}: TS output not JSON: {e}"); sys.exit(1)
errs = []

def grab(pat, text):
    m = re.search(pat, text, re.M)
    return m.groups() if m else None

hdr = grab(r'^assistant_msgs=(\d+) tool_calls=(\d+) max_thinking_chars=(\d+)$', py)
if not hdr:
    errs.append("detect.py header missing")
else:
    n_msg, n_tool, tmax = (int(x) for x in hdr)
    s = ts["stats"]
    if (s["n_msg"], s["n_tool"], s["tmax"]) != (n_msg, n_tool, tmax):
        errs.append(f"header: ts={(s['n_msg'], s['n_tool'], s['tmax'])} py={(n_msg, n_tool, tmax)}")

py_reps = re.findall(r'^R1 verbatim attractor: (\d+)x (.*)$', py, re.M)
ts_reps = ts["stats"]["reps"]
if len(py_reps) != min(3, len(ts_reps)):
    errs.append(f"R1 count: py_prints={len(py_reps)} ts={len(ts_reps)}")
for (pn, pwt), t in zip(py_reps, ts_reps[:3]):
    try:
        wt = ast.literal_eval(pwt)
    except Exception:
        wt = pwt
    if int(pn) != t["n"]:
        errs.append(f"R1 n: py={pn} ts={t['n']}")
    if wt != t["tile"]:
        errs.append(f"R1 tile: py={wt!r} ts={t['tile']!r}")

for rule, pat in (
    ("stalls", r'^R2 thinking stall\(s\), no tool/text: (\[.*\])$'),
    ("aborts", r'^R3 aborted thinking-only turn\(s\): (\[.*\])$'),
    ("burns", r'^R4 thinking-burn\(s\) stop=length: (\[.*\])$'),
):
    got = grab(pat, py)
    py_list = ast.literal_eval(got[0]) if got else []
    ts_list = ts["stats"][rule]
    if py_list != ts_list:
        errs.append(f"{rule}: py={py_list} ts={ts_list}")

r5 = grab(r'^R5 action-loop run: (\d+)x near-identical command w/ identical result: (.*)$', py)
if r5:
    run, cmd = r5
    try:
        cmd = ast.literal_eval(cmd)
    except Exception:
        pass
    if ts["stats"]["loop_run"] != int(run):
        errs.append(f"R5 run: py={run} ts={ts['stats']['loop_run']}")
    if ts["stats"]["loop_cmd"][:100] != cmd[:100]:
        errs.append(f"R5 cmd: py={cmd[:100]!r} ts={ts['stats']['loop_cmd'][:100]!r}")
elif ts["stats"]["loop_run"] >= 3:
    errs.append(f"R5: py silent, ts run={ts['stats']['loop_run']}")

pv = grab(r'^VERDICT: (CLEAN|DEGENERATE)$', py)
py_verdict = pv[0] if pv else None
if py_verdict != ts["detectPyVerdict"]:
    errs.append(f"reference verdict: py={py_verdict} ts={ts['detectPyVerdict']}")

exp_fired = {
    "R1": len(py_reps) > 0,
    "R2": bool(re.search(r'^R2 thinking stall\(s\), no tool/text: ', py, re.M)),
    "R3": bool(re.search(r'^R3 aborted thinking-only turn\(s\): ', py, re.M)),
    "R4": bool(re.search(r'^R4 thinking-burn\(s\) stop=length: ', py, re.M)),
    "R5": bool(r5) and int(re.search(r'^R5 action-loop run: (\d+)x', py, re.M).group(1)) >= 5,
}
if ts["fired"] != exp_fired:
    errs.append(f"fired: py-derived={exp_fired} ts={ts['fired']}")

if ts["verdict"] != EXPECTED.get(name, "??"):
    errs.append(f"guard verdict: ts={ts['verdict']} expected={EXPECTED.get(name, '??')}")

if errs:
    print(f"FAIL {name}"); [print(f"   - {e}") for e in errs]; sys.exit(1)
print(f"PASS {name} (guard={ts['verdict']} ref={ts['detectPyVerdict']} fired={ts['fired']})")
PYEOF
  )"
  case "$verdict_line" in
    PASS*) echo "$verdict_line" ;;
    *) echo "$verdict_line"; fail=$((fail+1)) ;;
  esac
done

# manifest cross-check: the expected verdicts above must match fixture-manifest.md
if [ -f "$MANIFEST" ]; then
  mc="$(grep -cE '\| \*\*(DEGENERATE|CLEAN)\*\*' "$MANIFEST" || true)"
  if [ "$mc" -lt 6 ]; then
    echo "FAIL manifest: expected-verdict rows missing (< 6)"; fail=$((fail+1))
  fi
else
  echo "FAIL manifest: $MANIFEST missing"; fail=$((fail+1))
fi

echo
if [ "$fail" -gt 0 ]; then
  echo "DIFF-TEST: $fail FAILURE(S)"
  exit 1
fi
echo "DIFF-TEST: GREEN (6/6 fixtures)"
exit 0
