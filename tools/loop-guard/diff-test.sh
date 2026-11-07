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
# D-af/F1: resolve BOTH files relative to THIS script's tree, never the
# absolute original-repo paths. The old version pointed DETECTOR at
# ~/.pi/agent/extensions/loop-guard/detector.ts — an absolute SYMLINK to the
# original repo — so from any worktree (i.e. every audit review lane) the
# oracle silently tested a different file than the one under review
# (mutation-proven: R5 >= 5 -> >= 99 in the worktree, oracle still GREEN).
DETECT="$HERE/../k2-loop-test/detect.py"
DETECTOR="$HERE/detector.ts"
MANIFEST="$HERE/fixture-manifest.md"

# loud preflight (D-af/F1): a missing target is a hard failure, not a
# silently-wrong oracle
[ -f "$DETECTOR" ] || { echo "FATAL: detector not found at $DETECTOR"; exit 2; }
[ -f "$DETECT" ] || { echo "FATAL: detect.py not found at $DETECT"; exit 2; }

fail=0

# detector selftest (ratio / cmd_key / pyFloat / autojunk pins) is part of the oracle
if st_out="$(node "$DETECTOR" --selftest 2>&1)"; then
  echo "selftest: $(printf '%s\n' "$st_out" | tail -1)"
else
  echo "FAIL detector selftest:"; printf '%s\n' "$st_out"; fail=$((fail+1))
fi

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
    "r5-run5-synthetic.jsonl": "DEGENERATE",  # R5 firing boundary (run = 5)
    "r5-run4-synthetic.jsonl": "CLEAN",       # below the boundary (run = 4, printed only)
    "r5-ratio-synthetic.jsonl": "DEGENERATE", # ratio 0.8621 >= 0.85 side
    # review round 2 (F3): R5 pairing-semantics fixtures
    "r5-multitoolcall-synthetic.jsonl": "DEGENERATE",  # last-toolCall-wins + extra-results-skipped
    "r5-nopending-synthetic.jsonl": "DEGENERATE",      # pending reset (orphan toolResult emits no item)
    "r5-result-diff-synthetic.jsonl": "CLEAN",         # exact-result equality (R5 negative)
    # D-aj F1: tmax is the per-BLOCK max (500), not the per-message sum (800)
    "tmax-multithink.jsonl": "CLEAN",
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

# manifest cross-check (review round 1, finding 5: count-only was too weak —
# the expected-verdict MAPPING must match, not just the row count):
# every EXPECTED entry must have a manifest row with the same verdict, and
# vice versa. The expected-verdict cell is the LAST cell containing a bold
# verdict (the detect.py-actuals column can also be bold, e.g. r4-only).
if [ -f "$MANIFEST" ]; then
  mk_out="$(python3 - "$MANIFEST" <<'PYEOF'
import re, sys
man = open(sys.argv[1]).read()
rows = {}
for m in re.finditer(r'^\| `([A-Za-z0-9._-]+\.jsonl)`', man, re.M):
    name = m.group(1)
    line = man[m.start():man.find('\n', m.start())]
    cells = [c.strip() for c in line.strip().strip('|').split('|')]
    verdict = None
    for c in cells:  # keep the LAST bold verdict (expected column, not actuals)
        mm = re.search(r'\*\*(DEGENERATE|CLEAN)\*\*', c)
        if mm:
            verdict = mm.group(1)
    rows[name] = verdict
EXPECTED = {
    "c8194a23-degenerate.jsonl": "DEGENERATE",
    "69084ed1-sweep.jsonl": "DEGENERATE",
    "ws06-action-loop.jsonl": "DEGENERATE",
    "e8a0bdcc-clean.jsonl": "CLEAN",
    "h3-deliberation.jsonl": "CLEAN",
    "r4-only-b2696637.jsonl": "DEGENERATE",
    "r5-run5-synthetic.jsonl": "DEGENERATE",
    "r5-run4-synthetic.jsonl": "CLEAN",
    "r5-ratio-synthetic.jsonl": "DEGENERATE",
    "r5-multitoolcall-synthetic.jsonl": "DEGENERATE",
    "r5-nopending-synthetic.jsonl": "DEGENERATE",
    "r5-result-diff-synthetic.jsonl": "CLEAN",
    "tmax-multithink.jsonl": "CLEAN",
}
bad = []
for name, exp in EXPECTED.items():
    got = rows.get(name)
    if got != exp:
        bad.append(f"{name}: manifest={got} expected-dict={exp}")
if set(rows) != set(EXPECTED):
    bad.append(f"row set differs (missing={sorted(set(EXPECTED)-set(rows))} extra={sorted(set(rows)-set(EXPECTED))})")
if bad:
    print("FAIL manifest mapping: " + "; ".join(bad)); sys.exit(1)
print(f"PASS manifest mapping ({len(rows)} fixtures, verdicts match EXPECTED)")
PYEOF
  )"
  if [ $? -ne 0 ]; then
    echo "$mk_out"; fail=$((fail+1))
  else
    echo "$mk_out"
  fi
else
  echo "FAIL manifest: $MANIFEST missing"; fail=$((fail+1))
fi

echo
N=$(ls "$FIX"/*.jsonl | wc -l)
if [ "$fail" -gt 0 ]; then
  echo "DIFF-TEST: $fail FAILURE(S)"
  exit 1
fi
echo "DIFF-TEST: GREEN ($N/$N fixtures + selftest)"
exit 0
