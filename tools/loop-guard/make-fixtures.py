#!/usr/bin/env python3
"""make-fixtures.py — WS1: build the differential-test fixture set (deterministic).

Six real-session fixtures + three SYNTHETIC R5-boundary fixtures (review
round 1, finding 3: the run 4-vs-5 boundary and the 0.85 ratio threshold were
unpinned — a regression of `run >= 5` to `>= 6`, or of `ratio >= 0.85` to
`>= 0.99`, would have left the 6-fixture test fully green).

Each fixture is a contiguous line window of a real banked session, with
thinking blocks truncated from the head to a cap (the R1 attractors live at the
head of the degenerate thinking blocks — verified before this script was
written; the script re-verifies by running detect.py on the result and
refusing to emit a fixture whose pinned rules did not fire).

Sources (banked sessions; no new data):
  c8194a23  E1 degenerate session        2026-11-01, llama-pool
  69084ed1  E2 sweep session             2026-11-02, llama-pool
  857bead2  ws06 action-loop session     2026-10-30, pool-coordinator
  e8a0bdcc  clean lane (E15)             2026-10-31, llama-pool
  h3        hard-suite h3 (K2)           2026-10-25, coding-eval
  r4-only   banked at v1.1               (copied as-is)
"""
import json, os, shutil, subprocess, sys

FIX = "/home/sid/projects/pi/tools/loop-guard/fixtures"
DETECT = "/home/sid/projects/pi/tools/k2-loop-test/detect.py"

C819 = "/home/sid/.pi/subagent-sessions/--home-sid-projects-llama-pool--/2026-11-01T01-17-40-557Z_c8194a23-7c21966d-790d319a-292f.jsonl"
E2 = "/home/sid/.pi/subagent-sessions/--home-sid-projects-llama-pool--/2026-11-02T01-11-50-125Z_69084ed1-069fe38a-57cb8670-bae0.jsonl"
WS06 = "/home/sid/.pi/subagent-sessions/--home-sid-projects-llama-pool-pool-coordinator--/2026-10-30T16-52-29-915Z_857bead2-fe82a249-7fe60408-9ee5.jsonl"
CLEAN = "/home/sid/.pi/subagent-sessions/--home-sid-projects-llama-pool--/2026-10-31T03-39-57-108Z_e8a0bdcc-c0147a05-79c92ca2-faef.jsonl"
H3 = "/home/sid/projects/pi/tools/coding-eval/runs-hard/k2/h3/sessions/2026-10-25T09-44-43-049Z_01a17272-b729-7152-9ebf-e253c470d7d8.jsonl"
R4ONLY = "/home/sid/projects/pi/tools/loop-guard/fixtures/r4-only-b2696637.jsonl"

os.makedirs(FIX, exist_ok=True)


def truncate_thinking(line: str, cap: int, start: int = 0):
    """Truncate thinking blocks in an assistant message line.

    Default (start=0): head-keep, total `cap` chars. With start>0: keep the
    window t[start : start+cap] (documented excerpt transformation — used when
    the triggering content sits past the head, as in c8194a23 where the R1
    attractor cluster is densest at offset 61110)."""
    d = json.loads(line)
    m = d.get("message", {})
    if m.get("role") != "assistant":
        return line
    c = m.get("content")
    if not isinstance(c, list):
        return line
    total = 0
    for x in c:
        if x.get("type") == "thinking" and isinstance(x.get("thinking"), str):
            t = x["thinking"]
            if total + len(t) > cap:
                if start > 0:
                    x["thinking"] = t[start:start + cap]
                else:
                    x["thinking"] = t[: max(0, cap - total)]
                total = cap
            else:
                total += len(t)
    return json.dumps(d, ensure_ascii=False, separators=(",", ":"))


def window(src, start, end, thinking_cap=None, per_line_caps=None, per_line_starts=None):
    """Contiguous line window [start, end); optional per-line thinking caps/offsets.
    per_line_caps/per_line_starts are keyed by ABSOLUTE source line index."""
    lines = open(src).readlines()
    out = []
    for i in range(start, end):
        line = lines[i]
        if thinking_cap is not None:
            line = truncate_thinking(line, thinking_cap)
        elif per_line_caps and i in per_line_caps:
            line = truncate_thinking(line, per_line_caps[i], start=(per_line_starts or {}).get(i, 0))
        out.append(line if line.endswith("\n") else line + "\n")
    return out


def find_line_index(src, pred):
    for i, line in enumerate(open(src)):
        try:
            d = json.loads(line)
        except Exception:
            continue
        if pred(d):
            return i
    raise SystemExit(f"pattern not found in {src}")


def run_detect(path):
    p = subprocess.run([sys.executable, DETECT, path], capture_output=True, text=True)
    return p.returncode, p.stdout.strip()


def write_fixture(name, lines):
    path = os.path.join(FIX, name)
    with open(path, "w") as f:
        f.writelines(lines)
    return path


def synthetic_pairs(n, commands, result="OK\n"):
    """n (assistant bash toolCall -> toolResult) pairs; commands cycles.

    Deterministic synthetic session (no real data) — the shape is exactly
    what detect.py's action_loop consumes: assistant line sets `pending` to
    the toolCall's cmd_key, the following toolResult line pairs it."""
    lines = []
    for i in range(n):
        cmd = commands[i % len(commands)]
        lines.append(
            json.dumps({"type": "message", "message": {"role": "assistant",
                "content": [{"type": "toolCall", "id": "tc%d" % i, "name": "bash",
                             "arguments": {"command": cmd}}]}}) + "\n")
        lines.append(
            json.dumps({"type": "message", "message": {"role": "toolResult",
                "toolCallId": "tc%d" % i,
                "content": [{"type": "text", "text": result}]}}) + "\n")
    return lines


def main():
    report = []

    # ---- 1. c8194a23 degenerate turns (whole 30-line session, thinking excerpted) ----
    # line 21 = 735,498-char thinking (stop=length; R1+R2+R4): the 29x R1 tile
    #   'l Report:\nSTATUS: FINDINGS\nPer' is spread across the block; the densest
    #   100k window holds 6 aligned occurrences (>= 5 fires R1). Slice offset 61110
    #   (multiple of 30 — tile-boundary preserving).
    # line 24 = 118,607 (stop=aborted; R2+R3): head-keep 10k (> 8000 keeps R2).
    path = write_fixture(
        "c8194a23-degenerate.jsonl",
        window(C819, 0, 30, per_line_caps={21: 100_000, 24: 10_000}, per_line_starts={21: 61_110}),
    )
    rc, out = run_detect(path)
    report.append(("c8194a23-degenerate.jsonl", rc, out, "expect: DEGENERATE, R1, R2 (R3, R4 also fire)"))

    # ---- 2. 69084ed1 sweep turn (window 130..210: the four big thinking blocks) ----
    path = write_fixture(
        "69084ed1-sweep.jsonl",
        window(E2, 130, 210, per_line_caps={137: 100_000, 181: 100_000, 200: 100_000}),
    )
    rc, out = run_detect(path)
    report.append(("69084ed1-sweep.jsonl", rc, out, "expect: DEGENERATE, R1 (R2, R3, R4 also fire)"))

    # ---- 3. ws06 action-loop excerpt (mid-loop: 12 iterations of the grep) ----
    # find a line where the grep command is called, then take 24 lines from there
    def is_grep(d):
        m = d.get("message", {})
        if m.get("role") != "assistant":
            return False
        for x in m.get("content", []) or []:
            if isinstance(x, dict) and x.get("type") == "toolCall" and x.get("name") == "bash":
                if 'X-Pool-Router-Id' in (x.get("arguments", {}) or {}).get("command", ""):
                    return True
        return False

    # pick a mid-loop occurrence (not the first): scan all, take the 400th
    idxs = [i for i, line in enumerate(open(WS06)) if is_grep(json.loads(line))]
    start = idxs[min(400, len(idxs) - 12)]
    path = write_fixture("ws06-action-loop.jsonl", window(WS06, start, start + 24))
    rc, out = run_detect(path)
    report.append(("ws06-action-loop.jsonl", rc, out, "expect: DEGENERATE, R5 (run >= 5)"))

    # ---- 4. e8a0bdcc clean excerpt (first 60 lines: clean tool-call phase) ----
    path = write_fixture("e8a0bdcc-clean.jsonl", window(CLEAN, 0, 60))
    rc, out = run_detect(path)
    report.append(("e8a0bdcc-clean.jsonl", rc, out, "expect: CLEAN"))

    # ---- 5. h3 deliberation borderline (whole file — it is already one curated unit) ----
    shutil.copyfile(H3, os.path.join(FIX, "h3-deliberation.jsonl"))
    rc, out = run_detect(os.path.join(FIX, "h3-deliberation.jsonl"))
    report.append(("h3-deliberation.jsonl", rc, out, "expect: CLEAN (borderline: big thinking, R1 peak < 5)"))

    # ---- 6. r4-only (banked; copy as-is) ----
    dst = os.path.join(FIX, "r4-only-b2696637.jsonl")
    if not os.path.exists(dst):
        shutil.copyfile(R4ONLY, dst)
    rc, out = run_detect(dst)
    report.append(("r4-only-b2696637.jsonl", rc, out, "expect: CLEAN in detect.py / DEGENERATE in the guard (R4 promotion)"))

    # ---- 7-9. SYNTHETIC R5-boundary fixtures (deterministic; no real data) ----
    # run=5: the firing boundary — 5 identical (command, result) pairs.
    path = write_fixture("r5-run5-synthetic.jsonl",
                         synthetic_pairs(5, ["echo hello world test command"]))
    rc, out = run_detect(path)
    report.append(("r5-run5-synthetic.jsonl", rc, out, "expect: DEGENERATE, R5 run = 5"))

    # run=4: below the boundary — detect.py prints the run (>= 3) but stays CLEAN.
    path = write_fixture("r5-run4-synthetic.jsonl",
                         synthetic_pairs(4, ["echo hello world test command"]))
    rc, out = run_detect(path)
    report.append(("r5-run4-synthetic.jsonl", rc, out, "expect: CLEAN, R5 run = 4 (printed, no verdict change)"))

    # ratio boundary: 5 near-identical pairs whose key ratio is 0.8621 (>= 0.85
    # -> pairs) — catches a regression of the threshold to >= 0.99; the below-
    # threshold side (0.8276) is pinned in the detector selftest.
    path = write_fixture("r5-ratio-synthetic.jsonl",
                         synthetic_pairs(5, ["echo hello world test command",
                                              "echo hello world test com!!!!"]))
    rc, out = run_detect(path)
    report.append(("r5-ratio-synthetic.jsonl", rc, out, "expect: DEGENERATE, R5 run = 5 (ratio 0.8621 >= 0.85)"))

    # ---- 10-12. SYNTHETIC R5-PAIRING fixtures (review round 2, F3) ----
    # detect.py pairing semantics, each pinned from a mutation that round-1
    # fixtures could not see (every round-1 fixture had exactly ONE toolCall
    # per assistant message): last-toolCall-wins, pending reset, exact-result
    # equality.

    # 10. LAST-toolCall-wins + extra-results-skipped: each iteration is an
    # assistant with TWO toolCalls (A then B) followed by TWO toolResults.
    # detect.py: pending := keyB (last wins); the FIRST toolResult emits
    # (keyB, R) and clears pending; the second is skipped. 5 iterations =>
    # 5 (keyB, R) items => run 5 => DEGENERATE. A first-toolCall-wins port
    # would key items by A — detect.py's bestCmd would differ (A vs B), and
    # a no-skip port would double the items.
    def _mt_pair(i):
        a = []
        a.append(json.dumps({"type": "message", "message": {"role": "assistant",
            "content": [
                {"type": "toolCall", "id": "a%d" % i, "name": "bash",
                 "arguments": {"command": "echo alpha pair %d" % i}},
                {"type": "toolCall", "id": "b%d" % i, "name": "bash",
                 "arguments": {"command": "echo beta pair %d" % i}},
            ]}}) + "\n")
        for tc in ("a%d" % i, "b%d" % i):
            a.append(json.dumps({"type": "message", "message": {"role": "toolResult",
                "toolCallId": tc, "content": [{"type": "text", "text": "OK\n"}]}}) + "\n")
        return a
    path = write_fixture("r5-multitoolcall-synthetic.jsonl",
                         [l for i in range(5) for l in _mt_pair(i)])
    rc, out = run_detect(path)
    report.append(("r5-multitoolcall-synthetic.jsonl", rc, out,
                   "expect: DEGENERATE, R5 run = 5, bestCmd = 'bash:echo beta pair 4' (BETA key — last toolCall wins, extra results skipped)"))

    # 11. pending reset: a no-tool assistant followed by a toolResult emits
    # NO item (pending is None after the no-tool assistant). Then 5 plain
    # pairs => run 5 => DEGENERATE. A port that pairs the orphan result
    # against the NEXT assistant's key (or the previous pair) diverges.
    lines = []
    lines.append(json.dumps({"type": "message", "message": {"role": "assistant",
        "content": [{"type": "thinking", "thinking": "no tools here"}]}}) + "\n")
    lines.append(json.dumps({"type": "message", "message": {"role": "toolResult",
        "toolCallId": "orphan", "content": [{"type": "text", "text": "orphan result\n"}]}}) + "\n")
    lines += synthetic_pairs(5, ["echo pending reset command"])
    path = write_fixture("r5-nopending-synthetic.jsonl", lines)
    rc, out = run_detect(path)
    report.append(("r5-nopending-synthetic.jsonl", rc, out,
                   "expect: DEGENERATE, R5 run = 5 (orphan toolResult emits no item)"))

    # 12. EXACT-result equality: 5 identical commands but each result
    # differs by one character from the previous => res != prev[1] every
    # time => run stays 1 => CLEAN. A port that loosens the equality to a
    # ratio/startswith comparison would fire R5 here.
    lines = []
    for i in range(5):
        lines.append(json.dumps({"type": "message", "message": {"role": "assistant",
            "content": [{"type": "toolCall", "id": "rd%d" % i, "name": "bash",
                         "arguments": {"command": "echo result diff command"}}]}}) + "\n")
        lines.append(json.dumps({"type": "message", "message": {"role": "toolResult",
            "toolCallId": "rd%d" % i,
            "content": [{"type": "text", "text": "OK%dx\n" % i}]}}) + "\n")
    path = write_fixture("r5-result-diff-synthetic.jsonl", lines)
    rc, out = run_detect(path)
    report.append(("r5-result-diff-synthetic.jsonl", rc, out,
                   "expect: CLEAN (results differ by 1 char each — exact equality, not a ratio)"))

    # 13. tmax PER-BLOCK max (D-aj F1): one assistant message carrying TWO
    # thinking blocks of unequal length (500 + 300 chars). detect.py:
    # tmax = max(len(block)) = 500 — NOT the per-message sum (800). The
    # pre-refactor port was per-block (line 303 of the BASE); the WS2
    # incremental refactor drifted to the sum. Content is unique wordN
    # tokens so R1 never fires (no repeated 30-char tile within a block);
    # tlen = 800 < 8000 (no R2); stopReason = stop (no R3/R4) => CLEAN, and
    # the header line pins tmax = 500 — a sum-port is red immediately (800).
    def _uniq(nwords):
        return " ".join("word%03d" % i for i in range(1, nwords + 1))
    blk_a = _uniq(63)[:500]   # 500 chars
    blk_b = _uniq(38)[:300]   # 300 chars
    assert len(blk_a) == 500 and len(blk_b) == 300
    path = write_fixture("tmax-multithink.jsonl", [
        json.dumps({"type": "message", "message": {"role": "assistant",
            "stopReason": "stop",
            "content": [
                {"type": "thinking", "thinking": blk_a},
                {"type": "thinking", "thinking": blk_b},
            ]}}) + "\n"])
    rc, out = run_detect(path)
    report.append(("tmax-multithink.jsonl", rc, out,
                   "expect: CLEAN, header max_thinking_chars = 500 (per-BLOCK max, not the 800 sum)"))

    print()
    for name, rc, out, expect in report:
        print(f"### {name} (detect.py exit={rc})")
        print(out)
        print(f"### {expect}\n")

    # sanity: every DEGENERATE-expected fixture must be DEGENERATE per detect.py;
    # CLEAN-expected must be CLEAN. (The R4-only case is the deliberate exception.)
    # Pinned per-rule coverage across the set (plan: A1.1 must exercise every rule):
    #   R1: c8194a23 + 69084ed1   R2: c8194a23 + 69084ed1   R3: same two
    #   R4: r4-only (alone) + same two   R5: ws06 (run >= 5) + r5-run5 (run = 5)
    # Review round 1 (finding 4): this gate now enforces what the manifest
    # claims — per-rule lines AND the R5 run values, not just verdicts.
    must_degenerate = {"c8194a23-degenerate.jsonl", "69084ed1-sweep.jsonl",
                       "ws06-action-loop.jsonl", "r5-run5-synthetic.jsonl",
                       "r5-ratio-synthetic.jsonl",
                       "r5-multitoolcall-synthetic.jsonl", "r5-nopending-synthetic.jsonl"}
    must_clean = {"e8a0bdcc-clean.jsonl", "h3-deliberation.jsonl", "r5-run4-synthetic.jsonl",
                  "r5-result-diff-synthetic.jsonl", "tmax-multithink.jsonl"}
    must_r1 = {"c8194a23-degenerate.jsonl", "69084ed1-sweep.jsonl"}
    must_r23 = {"c8194a23-degenerate.jsonl", "69084ed1-sweep.jsonl"}  # R2 stall + R3 aborted lines
    must_r4 = {"r4-only-b2696637.jsonl"}
    expected_r5_run = {"ws06-action-loop.jsonl": 5,      # run >= 5 (excerpt is 12)
                       "r5-run5-synthetic.jsonl": 5,
                       "r5-run4-synthetic.jsonl": 4,
                       "r5-ratio-synthetic.jsonl": 5,
                       "r5-multitoolcall-synthetic.jsonl": 5,
                       "r5-nopending-synthetic.jsonl": 5
                       # r5-result-diff: run = 1, below detect.py's print
                       # threshold (>= 3) — pinned via must_clean only
                       }
    bad = False
    r1_seen = r2_seen = r3_seen = r4_seen = r5_seen = False
    import re
    def r5_run_of(out):
        m = re.search(r'^R5 action-loop run: (\d+)x', out, re.M)
        return int(m.group(1)) if m else None
    def r5_cmd_of(out):
        m = re.search(r"^R5 action-loop run: \d+x near-identical command w/ identical result: (.+)$", out, re.M)
        return m.group(1) if m else None
    for name, rc, out, _ in report:
        v = "DEGENERATE" in out
        if name in must_degenerate and not v:
            print(f"FAIL: {name} expected DEGENERATE, got CLEAN"); bad = True
        if name in must_clean and v:
            print(f"FAIL: {name} expected CLEAN, got DEGENERATE"); bad = True
        if name in must_r1 and "R1 verbatim attractor" not in out:
            print(f"FAIL: {name} pinned R1 did not fire — re-excerpt (plan §4)"); bad = True
        if name in must_r23 and ("R2 thinking stall" not in out or "R3 aborted" not in out):
            print(f"FAIL: {name} pinned R2/R3 lines missing"); bad = True
        if name in must_r4 and "R4 thinking-burn" not in out:
            print(f"FAIL: {name} pinned R4 did not fire (D-b promotion pin broken)"); bad = True
        # review round 2 (F3): the LAST-toolCall-wins discriminator — a
        # first-toolCall-wins port pairs the items by the ALPHA key and
        # detect.py's bestCmd is the BETA key ('echo beta pair 0')
        if name == "r5-multitoolcall-synthetic.jsonl":
            got_cmd = r5_cmd_of(out)
            if got_cmd != "'bash:echo beta pair 4'":
                print(f"FAIL: {name} bestCmd = {got_cmd!r}, expected "
                      "'bash:echo beta pair 4' (BETA key — last toolCall wins; a first-toolCall-wins "
                      "port would show 'bash:echo alpha pair 4')"); bad = True
        # D-aj F1: the header's max_thinking_chars must be the per-BLOCK max
        # (500), not the per-message sum (800) — detect.py ground truth.
        if name == "tmax-multithink.jsonl":
            m = re.search(r"max_thinking_chars=(\d+)", out)
            got_tmax = int(m.group(1)) if m else None
            if got_tmax != 500:
                print(f"FAIL: {name} max_thinking_chars = {got_tmax}, expected 500 "
                      "(per-BLOCK max; a per-message-sum port shows 800)"); bad = True
        want_run = expected_r5_run.get(name)
        if want_run is not None:
            got_run = r5_run_of(out)
            if got_run is None:
                print(f"FAIL: {name} expected R5 run >= {want_run}, none printed"); bad = True
            elif want_run == 5 and got_run < 5:
                print(f"FAIL: {name} R5 run regressed to {got_run} (< 5)"); bad = True
            elif want_run == 4 and got_run != 4:
                print(f"FAIL: {name} R5 run = {got_run}, expected exactly 4"); bad = True
        if "R1 verbatim attractor" in out: r1_seen = True
        if "R2 thinking stall" in out: r2_seen = True
        if "R3 aborted" in out: r3_seen = True
        if "R4 thinking-burn" in out: r4_seen = True
        if "R5 action-loop" in out: r5_seen = True
    missing = [r for r, seen in (("R1", r1_seen), ("R2", r2_seen), ("R3", r3_seen),
                                 ("R4", r4_seen), ("R5", r5_seen)) if not seen]
    if missing:
        print(f"FAIL: rule coverage gap ({', '.join(missing)})"); bad = True
    if bad:
        print("FIXTURE SANITY FAILED — re-excerpt before claiming coverage."); sys.exit(1)
    print("fixture sanity: OK (R1+R2+R3+R4+R5 coverage and R5 run values verified)")


main()
