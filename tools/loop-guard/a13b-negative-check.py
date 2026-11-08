#!/usr/bin/env python3
# A1.3b live-bait negative-control checker — SHARED by the oracle's assertion
# AND its fail-capability case (D-an F2: the fail-capability case must run the
# same code, not a re-implementation — the zero_actions_red pattern, D-aj F3a).
#
# (D-am F1) non-vacuity: a 0-byte / no-turn_end log-lines used to pass the old
# loop vacuously and print "zero DEGENERATE" proven by nothing (the D-ag F-2 /
# D-ai-bug#1 class). Every lane must show >=1 turn_end before "zero DEGENERATE"
# means anything.
#
# Usage: python3 a13b-negative-check.py <run-dir>...
# Exit 0: every lane has >=1 turn_end and zero DEGENERATE.
# Exit 1: any lane tripped, is vacuous, or has unreadable evidence.
import json, sys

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
