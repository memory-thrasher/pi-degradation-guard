#!/usr/bin/env python3
"""Deterministic K2 degeneration detector (no LLM in the loop).

Usage: detect.py <session.jsonl>
Exit:  0 = CLEAN, 1 = DEGENERATE

Rules (fail):
  R1 VERBATIM-ATTRACTOR: a 30-char unit inside ONE thinking block repeated
     >= 5 times. (Calibrated: real loops are 10-50x; the legitimate h3
     deliberation block peaked at 4x, so 5 separates cleanly.)
  R2 THINKING-STALL: an assistant message with > 8000 chars of thinking and
     no tool call and < 50 chars of visible text. (The loop shape: 'about
     to act' forever.)
  R5 ACTION-LOOP: >= 5 consecutive (tool call -> byte-identical result)
     pairs whose command keys are near-identical (difflib ratio >= 0.85).
     (The 2026-10-30 ws06 loop: K2 with thinking OFF re-issued the same
     grep ~935x, seeing the result each time. Legitimate retry/wait
     patterns are excluded because their results change between attempts.)
Report-only (never fail):
  R3 aborted thinking-only turns; R4 thinking-burns (stop=length, big
     thinking, no text); R5 runs of 3-4 (printed, no verdict change).
"""
import json, sys
from collections import Counter
from difflib import SequenceMatcher


def cmd_key(name, args):
    """Comparison key for a tool call: name + primary pipeline segment."""
    if name == "bash":
        cmd = (args or {}).get("command", "")
        return "bash:" + cmd.split(" | ")[0].strip()[:120]
    return name + ":" + json.dumps(args, sort_keys=True)[:120]


def analyze(path):
    reps, stalls, aborts, burns = [], [], [], []
    n_msg = n_tool = tmax = 0
    for line in open(path):
        try:
            d = json.loads(line)
        except Exception:
            continue
        if d.get("type") != "message":
            continue
        m = d.get("message", {})
        if m.get("role") != "assistant":
            continue
        c = m.get("content")
        if not isinstance(c, list):
            continue
        n_msg += 1
        has_tool = False
        text = ""
        tlen = 0
        for x in c:
            k = x.get("type")
            if k == "toolCall":
                has_tool = True
                n_tool += 1
            elif k == "text":
                text += x.get("text", "")
            elif k == "thinking":
                t = x.get("thinking", "")
                tlen += len(t)
                tmax = max(tmax, len(t))
                if len(t) > 300:
                    units = [t[i:i + 30] for i in range(0, len(t) - 30, 30)]
                    cc = Counter(units)
                    if cc:
                        w, n = cc.most_common(1)[0]
                        if n >= 5:
                            reps.append((n, w[:50]))
        if tlen > 8000 and not has_tool and len(text) < 50:
            stalls.append(tlen)
        if m.get("stopReason") == "aborted" and tlen > 4000 and not has_tool:
            aborts.append(tlen)
        if m.get("stopReason") == "length" and tlen > 4000 and len(text) < 50:
            burns.append(tlen)
    return reps, stalls, aborts, burns, n_msg, n_tool, tmax


def action_loop(path):
    """Longest run of consecutive (near-identical command, byte-identical
    result) pairs. Returns (best_run, best_cmd_key)."""
    items = []  # (key, result) in order
    pending = None
    for line in open(path):
        try:
            d = json.loads(line)
        except Exception:
            continue
        if d.get("type") != "message":
            continue
        m = d.get("message", {})
        role = m.get("role")
        if role == "assistant":
            key = None
            for x in m.get("content", []) or []:
                if isinstance(x, dict) and x.get("type") == "toolCall":
                    key = cmd_key(x.get("name"), x.get("arguments"))
            pending = key
        elif role == "toolResult" and pending is not None:
            txt = ""
            for x in m.get("content", []) or []:
                if isinstance(x, dict):
                    txt += x.get("text", "")
            items.append((pending, txt))
            pending = None
    run = best = 0
    best_cmd = ""
    prev = None
    for key, res in items:
        if prev is not None and res and res == prev[1] and \
                SequenceMatcher(None, prev[0], key).ratio() >= 0.85:
            run += 1
        else:
            run = 1
        prev = (key, res)
        if run > best:
            best, best_cmd = run, key
    return best, best_cmd


def main():
    path = sys.argv[1]
    reps, stalls, aborts, burns, n_msg, n_tool, tmax = analyze(path)
    loop_run, loop_cmd = action_loop(path)
    print("assistant_msgs=%d tool_calls=%d max_thinking_chars=%d" % (n_msg, n_tool, tmax))
    for n, w in reps[:3]:
        print("R1 verbatim attractor: %dx %r" % (n, w))
    if stalls:
        print("R2 thinking stall(s), no tool/text: %s" % stalls)
    if aborts:
        print("R3 aborted thinking-only turn(s): %s" % aborts)
    if burns:
        print("R4 thinking-burn(s) stop=length: %s" % burns)
    if loop_run >= 3:
        print("R5 action-loop run: %dx near-identical command w/ identical result: %r"
              % (loop_run, loop_cmd[:100]))
    bad = bool(reps or stalls or loop_run >= 5)
    print("VERDICT: %s" % ("DEGENERATE" if bad else "CLEAN"))
    sys.exit(1 if bad else 0)


main()
