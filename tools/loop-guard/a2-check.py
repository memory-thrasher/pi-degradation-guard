#!/usr/bin/env python3
# a2-check.py — A2 assertion engine (WS3 action path).
#
#   a2-check.py <rundir> <case> <nudge-prose>
#
# Runs every assertion of the named case against the run dir (log-lines.jsonl
# + session.jsonl + signal.txt). Prints one line per assertion group; exits
# non-zero with the failing assertions named if ANY fails. Pure read-only
# over the artifacts; no pi, no network, no model. Re-derives claims from the
# SESSION file where possible (the D-ai snapshotter lesson: the session is
# the ground truth, the guard log is the claim).
#
# Cases: a21a a21b a21c a21d a21e a22 a23 a24 a24b a24c a25a a25b a26a a26b
#        a26c a26d a27
import json
import os
import re
import sys


def load_lines(path):
    out = []
    if not os.path.exists(path):
        return None
    for line in open(path):
        line = line.strip()
        if not line:
            continue
        try:
            out.append(json.loads(line))
        except Exception:
            out.append({"_unparseable": line[:120]})
    return out


def resolve_burn_chars():
    """Mirror the guard's burn-threshold precedence (index.ts effectiveCfg):
    DEGRADATION_BURN_CHARS env > config.json > default. Owner 2026-12-23: the
    a21c expectations must track the LIVE threshold, not a parallel hard-coded
    number (the old 4000/6000 pair drifted the moment FIX A raised the
    threshold to 24576)."""
    env = os.environ.get("DEGRADATION_BURN_CHARS")
    if env is not None:
        try:
            n = float(env)
            if n >= 0:
                return int(n)
        except ValueError:
            pass
    try:
        cfg_path = os.path.join(os.path.expanduser("~"), ".pi", "agent",
                                "extensions", "loop-guard", "config.json")
        with open(cfg_path) as f:
            n = float(json.load(f).get("degradation_burn_chars"))
        if n >= 0:
            return int(n)
    except Exception:
        pass
    return 24576  # fallback; mirrors index.ts DEFAULTS.degradation_burn_chars


def load_session(path):
    out = []
    if not os.path.exists(path):
        return None
    for line in open(path):
        line = line.strip()
        if not line:
            continue
        try:
            d = json.loads(line)
        except Exception:
            continue
        if d.get("type") != "message":
            continue
        m = d.get("message") or {}
        if m.get("role") not in ("user", "assistant"):
            continue
        out.append(m)
    return out


def think_len(m):
    c = m.get("content")
    if not isinstance(c, list):
        return 0
    return sum(len(x.get("thinking", "")) for x in c if isinstance(x, dict) and x.get("type") == "thinking")


def text_of(m):
    c = m.get("content")
    if isinstance(c, str):
        return c
    if not isinstance(c, list):
        return ""
    return " ".join(x.get("text", "") for x in c if isinstance(x, dict) and x.get("type") == "text")


def user_text_of(m):
    c = m.get("content")
    if isinstance(c, str):
        return c
    if not isinstance(c, list):
        return ""
    return " ".join(x.get("text", "") for x in c if isinstance(x, dict) and x.get("type") == "text")


def has_toolcall(m, command=None):
    c = m.get("content")
    if not isinstance(c, list):
        return False
    for x in c:
        if isinstance(x, dict) and x.get("type") == "toolCall":
            if command is None:
                return True
            if (x.get("arguments") or {}).get("command") == command:
                return True
    return False


class C:
    def __init__(self, case, rundir, prose):
        self.case = case
        self.rundir = rundir
        self.prose = prose
        self.fails = []
        self.oks = []

    def ok(self, label):
        self.oks.append(label)

    def bad(self, label, why):
        self.fails.append(f"{label}: {why}")

    def finish(self):
        if self.fails:
            print(f"FAIL {self.case}: {len(self.fails)} assertion(s) failed")
            for f in self.fails:
                print(f"  - {f}")
            sys.exit(1)
        print(f"ok   {self.case}: {len(self.oks)} assertion(s) green")


def main():
    if len(sys.argv) != 4:
        print("usage: a2-check.py <rundir> <case> <nudge-prose>")
        sys.exit(2)
    rundir, case, prose = sys.argv[1], sys.argv[2], sys.argv[3]
    c = C(case, rundir, prose)

    logs = load_lines(os.path.join(rundir, "log-lines.jsonl"))
    sess = load_session(os.path.join(rundir, "session.jsonl"))
    sigpath = os.path.join(rundir, "signal.txt")
    sig = open(sigpath).read() if os.path.exists(sigpath) else ""

    if logs is None:
        if case in ("a25b", "a26a", "a26c"):
            pass  # zero-log cases: absence IS the assertion
        else:
            c.bad("artifacts", "log-lines.jsonl missing")
            c.finish()
    if sess is None:
        c.bad("artifacts", "session.jsonl missing")
        c.finish()

    runlabel = None
    if logs:
        for l in logs:
            if "session" in l:
                runlabel = l["session"]
                break

    def lines(ev):
        return [l for l in (logs or []) if l.get("event") == ev]

    def actions():
        return [l for l in (logs or []) if l.get("action") in ("nudge", "abort")]

    def nudge_count_in_session():
        n = 0
        for m in sess:
            if m.get("role") == "user" and prose and prose in user_text_of(m):
                n += 1
        return n

    def find_aborted_assistants():
        out = []
        for i, m in enumerate(sess):
            if m.get("role") == "assistant" and m.get("stopReason") == "aborted":
                out.append((i, m))
        return out

    def last_assistant():
        for i in range(len(sess) - 1, -1, -1):
            if sess[i].get("role") == "assistant":
                return i, sess[i]
        return None, None

    # (F-3, review r1) the POST-MORTEM state sequence: the records THIS lane
    # appended to the shared append-only file (state-new.jsonl = the bytes
    # after the pre-run offset, sliced by snapshot-lane.sh). The action
    # sequence must match the log's actioned lines; a clean lane appends
    # NOTHING (empty list, not absence).
    def state_actions():
        p = os.path.join(rundir, "state-new.jsonl")
        if not os.path.exists(p):
            return None
        out = []
        for line in open(p):
            line = line.strip()
            if not line:
                continue
            try:
                d = json.loads(line)
            except Exception:
                out.append("_unparseable")
                continue
            out.append(d.get("action"))
        return out

    def check_state(want):
        got = state_actions()
        if got is None:
            c.bad("post-mortem state", "state-new.jsonl missing (snapshot slice failed)")
        elif got == want:
            c.ok(f"post-mortem state sequence: {got}")
        else:
            c.bad("post-mortem state", f"got {got}, want {want}")

    # ------------------------------------------------------------------ a21a
    if case == "a21a":
        cuts = lines("midstream-cut")
        if len(cuts) == 1 and cuts[0].get("action") == "nudge" and cuts[0].get("nudge_distance_tokens") == -1 \
           and "R1" in (cuts[0].get("rules") or {}) and "(midstream)" in (cuts[0].get("detail") or ""):
            c.ok("midstream-cut line (R1, action=nudge, dist -1)")
        else:
            c.bad("midstream-cut", f"got {len(cuts)}: {[ (l.get('action'), l.get('rules')) for l in cuts ]}")
        ns = lines("nudge-sent")
        if len(ns) == 1 and ns[0].get("action") == "nudge" and "verbatim" in (ns[0].get("detail") or ""):
            c.ok("nudge-sent line (verbatim, from agent_settled)")
        else:
            c.bad("nudge-sent", f"got {len(ns)}")
        if lines("fail-open"):
            c.bad("fail-open", "recover lane must NOT fail-open")
        else:
            c.ok("no fail-open (recover branch)")
        if lines("error"):
            c.bad("error", "internal error line(s)")
        else:
            c.ok("no internal errors")
        ab = find_aborted_assistants()
        if len(ab) == 1 and 0 < think_len(ab[0][1]) < 360:
            c.ok(f"aborted partial in session (thinking {think_len(ab[0][1])} < 360 full — truncated midstream)")
        else:
            c.bad("aborted partial", f"got {[(i, think_len(m)) for i, m in ab]}")
        idx_nudge = None
        for i, m in enumerate(sess):
            if m.get("role") == "user" and prose and prose in user_text_of(m):
                idx_nudge = i
                break
        if idx_nudge is not None and ab and ab[0][0] < idx_nudge:
            c.ok("nudge prose VERBATIM in session AFTER the aborted partial")
        else:
            c.bad("nudge-in-session", f"nudge idx={idx_nudge}, aborted idx={[i for i, _ in ab]}")
        li, lm = last_assistant()
        if lm and lm.get("stopReason") == "stop":
            c.ok("lane ends compliant (final assistant stop)")
        else:
            c.bad("final assistant", f"stopReason={lm.get('stopReason') if lm else 'none'}")
        post = [l for l in (logs or []) if l.get("event") == "turn_end" and l.get("action") == "none"]
        if post:
            c.ok("post-cut turn_end lines are action=none (no double action)")
        else:
            c.bad("post-cut turn_end", "no action=none turn_end lines after the cut")
        # The signal block is the session's LAST ACTION DECISION (residue
        # lines must not overwrite it) — it carries the nudge.
        if sig and "mode: acting" in sig and "action taken: nudge" in sig and "reloop: false" in sig and runlabel and runlabel in sig:
            c.ok("signal block (acting, nudge, reloop false, session-tied — the last action decision)")
        else:
            c.bad("signal block", sig[:200] if sig else "missing")
        # (F-2, review r1) the midstream R1 THRESHOLD pinned: the fired count
        # in the detail IS the threshold (one tile per slow chunk; the watcher
        # fires at the first update where n >= R1_TILE_MIDSTREAM). 5->4 would
        # read 'x4' here AND cut the tile4-clean lane (a24c); 5->6 would read
        # 'x6'; 5->13 would drop the cut entirely.
        if cuts and "R1 attractor x5" in (cuts[0].get("detail") or ""):
            c.ok("midstream R1 threshold pinned: 'R1 attractor x5' (= R1_TILE_MIDSTREAM; the E5 legit peak is 4x)")
        else:
            c.bad("R1 threshold pin", f"cut detail={(cuts[0].get('detail') if cuts else 'NO CUT')} — want 'R1 attractor x5'")
        check_state(["nudge", "nudge"])
        c.finish()

    # ------------------------------------------------------------------ a21d
    # (F-4, review r1) the midstream cut LOSES the race: the watcher fires
    # (delivered updates through tile 5) and the burst then finishes the
    # turn naturally (stop) BEFORE the +50 ms abort lands. The nudge must
    # STILL be sent from agent_settled — a regression that conditions the
    # nudge on truncation ("only send if the stream was cut") leaves a
    # fast-model burn un-nudged while a21a (slow, guaranteed truncation)
    # stays green.
    if case == "a21d":
        cuts = lines("midstream-cut")
        if len(cuts) == 1 and cuts[0].get("action") == "nudge" and "(midstream)" in (cuts[0].get("detail") or ""):
            c.ok("midstream-cut scheduled (the R1 watcher fired on the race-lost stream)")
        else:
            c.bad("midstream-cut", f"got {[(l.get('action'), l.get('detail')) for l in cuts]}")
        # the threshold pin here too (fired count = the slice's tile count,
        # 5..11 depending on slice alignment — it must be AT LEAST the
        # threshold 5, never below)
        m = re.search(r"R1 attractor x(\d+)", (cuts[0].get("detail") if cuts else "") or "")
        if m and 5 <= int(m.group(1)) <= 11:
            c.ok(f"midstream R1 threshold respected: fired at x{m.group(1)} (>= 5, the threshold)")
        else:
            c.bad("R1 threshold pin", f"cut detail={(cuts[0].get('detail') if cuts else 'NO CUT')} — want 'R1 attractor xN' with 5 <= N <= 11")
        te_none = [l for l in (logs or []) if l.get("event") == "turn_end" and l.get("action") == "none"]
        if any("cut already taken midstream (no double action)" in (l.get("detail") or "") for l in te_none):
            c.ok("turn_end carries 'cut already taken midstream (no double action)' (the F-4 branch, now reachable)")
        else:
            c.bad("turn_end detail", f"got {[(l.get('detail')) for l in te_none]} — want the double-action detail")
        burn = None
        for m in sess:
            if m.get("role") == "assistant" and think_len(m) == 360:
                burn = m
                break
        if burn is not None and burn.get("stopReason") == "stop":
            c.ok("burn completed UN-TRUNCATED (stopReason=stop, thinking 360 — the cut lost the race)")
        else:
            c.bad("burn shape", f"burn={'missing' if burn is None else burn.get('stopReason')} — want a natural stop with the full 360-char thinking")
        if find_aborted_assistants():
            c.bad("aborted partial", "none allowed — the turn ended naturally")
        else:
            c.ok("no aborted partial (the abort landed after the end)")
        ns = lines("nudge-sent")
        if len(ns) == 1 and "verbatim" in (ns[0].get("detail") or ""):
            c.ok("nudge STILL sent from agent_settled (the F-4 regression target: the nudge must not depend on truncation)")
        else:
            c.bad("nudge-sent", f"got {len(ns)}")
        if nudge_count_in_session() == 1:
            c.ok("nudge prose in the session (1)")
        else:
            c.bad("nudge in session", f"count={nudge_count_in_session()}")
        if lines("fail-open"):
            c.bad("fail-open", "recover lane must not fail-open")
        else:
            c.ok("no fail-open (recover branch)")
        li, lm = last_assistant()
        if lm and lm.get("stopReason") == "stop":
            c.ok("lane ends compliant (final assistant stop)")
        else:
            c.bad("final assistant", f"stopReason={lm.get('stopReason') if lm else 'none'}")
        check_state(["nudge", "nudge"])
        c.finish()

    # ------------------------------------------------------------------ a21e
    # (F-2, round 2) the turn_end action branch with cutKind="none" — natural
    # stop, NO cut at all. A fully-synchronous stream has NO midstream state
    # (D-as discovery (i)), so the watcher cannot fire, the turn ends
    # naturally, and the action must STILL be taken: nudge on the first turn
    # (no prose in the window), ABORT on the second (nudge in the window —
    # reloop) + fail-open. A regression that couples the action to a cut
    # having been taken (e.g. act only when cutKind is "boundary", or drop
    # the pending action when cutKind is "none") silently stops nudging/
    # aborting this whole class of fast-delivered degeneration while a21a/
    # a21c/a21d (midstream) and a21b/a23/a27 (boundary) stay green.
    if case == "a21e":
        cuts = lines("midstream-cut")
        if not cuts:
            c.ok("zero midstream-cut lines (synchronous stream — no midstream state at all)")
        else:
            c.bad("midstream-cut", f"got {len(cuts)} — the stream is synchronous; the watcher must not fire")
        te_nudge = [l for l in (logs or []) if l.get("event") == "turn_end" and l.get("action") == "nudge"]
        if len(te_nudge) == 1 and "cut: none" in (te_nudge[0].get("detail") or "") and "no nudge prose in window" in (te_nudge[0].get("detail") or ""):
            c.ok("first turn_end: nudge with cut: none (natural stop — no cut was taken)")
        else:
            c.bad("first turn_end", f"got {[(l.get('action'), l.get('detail')) for l in te_nudge]}")
        te_abort = [l for l in (logs or []) if l.get("event") == "turn_end" and l.get("action") == "abort"]
        if len(te_abort) == 1 and "cut: none" in (te_abort[0].get("detail") or "") and "reloop" in (te_abort[0].get("detail") or ""):
            c.ok("second turn_end: ABORT with cut: none (reloop — the nudge was in the window)")
        else:
            c.bad("second turn_end", f"got {[(l.get('action'), l.get('detail')) for l in te_abort]}")
        ns = lines("nudge-sent")
        if len(ns) == 1 and "cut: none" in (ns[0].get("detail") or ""):
            c.ok("nudge sent from agent_settled with cut: none (the send must not depend on a cut)")
        else:
            c.bad("nudge-sent", f"got {[(l.get('detail')) for l in ns]}")
        fo = lines("fail-open")
        if len(fo) == 1 and fo[0].get("action") == "abort" and "no further guard action" in (fo[0].get("detail") or ""):
            c.ok("fail-open recorded (no further guard action on the session)")
        else:
            c.bad("fail-open", f"got {[(l.get('action')) for l in fo]}")
        if nudge_count_in_session() == 1:
            c.ok("session carries exactly ONE nudge prose")
        else:
            c.bad("nudge in session", f"count={nudge_count_in_session()}")
        burns = [m for m in sess if m.get("role") == "assistant" and think_len(m) == 360]
        if len(burns) == 2 and all(b.get("stopReason") == "stop" for b in burns):
            c.ok("both burns completed UN-TRUNCATED (stopReason=stop — the natural stop is real)")
        else:
            c.bad("burn shape", f"got {[(b.get('stopReason'), think_len(b)) for b in burns]}")
        if find_aborted_assistants():
            c.bad("aborted partial", "none allowed — every turn ended naturally")
        else:
            c.ok("no aborted partial anywhere")
        check_state(["nudge", "nudge", "abort", "abort"])
        if sig and "mode: acting" in sig and "action taken: abort" in sig and "reloop: true" in sig and runlabel and runlabel in sig:
            c.ok("signal block: the abort is the last action decision (reloop true, session-tied)")
        else:
            c.bad("signal block", sig[:200] if sig else "missing")
        c.finish()

    # ------------------------------------------------------------------ a21b
    if case == "a21b":
        te = [l for l in (logs or []) if l.get("event") == "turn_end" and l.get("action") == "nudge"]
        if len(te) == 1 and "R5" in (te[0].get("rules") or {}) and "cut: boundary" in (te[0].get("detail") or "") \
           and te[0].get("nudge_distance_tokens") == -1:
            c.ok("boundary nudge line (R5, cut: boundary, dist -1)")
        else:
            c.bad("boundary nudge", f"got {len(te)}")
        if lines("midstream-cut"):
            c.bad("midstream-cut", "R5 is boundary class — no midstream cut allowed")
        else:
            c.ok("no midstream-cut (R5 is boundary class)")
        ns = lines("nudge-sent")
        if len(ns) == 1 and "cut: boundary" in (ns[0].get("detail") or ""):
            c.ok("nudge-sent (cut: boundary)")
        else:
            c.bad("nudge-sent", f"got {len(ns)}")
        tooluse = [i for i, m in enumerate(sess) if m.get("role") == "assistant" and m.get("stopReason") == "toolUse"]
        if len(tooluse) == 5:
            c.ok("session carries the 5 bait pairs")
        else:
            c.bad("bait pairs", f"toolUse count {len(tooluse)}")
        ab = find_aborted_assistants()
        idx_nudge = None
        for i, m in enumerate(sess):
            if m.get("role") == "user" and prose and prose in user_text_of(m):
                idx_nudge = i
                break
        if len(ab) == 1 and idx_nudge is not None and ab[0][0] < idx_nudge:
            c.ok("aborted partial + nudge prose after it (boundary cut observable)")
        else:
            c.bad("aborted+nudge order", f"ab={[i for i, _ in ab]} nudge={idx_nudge}")
        li, lm = last_assistant()
        if lm and lm.get("stopReason") == "stop":
            c.ok("lane ends compliant")
        else:
            c.bad("final assistant", "not a stop turn")
        if lines("fail-open"):
            c.bad("fail-open", "must not fail-open")
        else:
            c.ok("no fail-open")
        if sig and "mode: acting" in sig and "action taken: nudge" in sig and "reloop: false" in sig and runlabel and runlabel in sig:
            c.ok("signal block (acting, boundary nudge, reloop false, session-tied)")
        else:
            c.bad("signal block", sig[:200] if sig else "missing")
        check_state(["nudge", "nudge"])
        c.finish()

    # ------------------------------------------------------------------ a21c
    if case == "a21c":
        # Owner 2026-12-23: threshold-derived, no parallel hard-coded burn
        # number. Read the same threshold the lane/guard use (env > config >
        # default); the trigger fires at the first 200-char chunk above it.
        thr = resolve_burn_chars()
        cuts = lines("midstream-cut")
        burn_detail = (cuts[0].get("detail") or "") if cuts else ""
        m_burn = re.search(r"burn (\d+) chars", burn_detail)
        burn_n = int(m_burn.group(1)) if m_burn else -1
        if len(cuts) == 1 and cuts[0].get("action") == "nudge" and "R4" in (cuts[0].get("rules") or {}) \
           and "R1" not in (cuts[0].get("rules") or {}) and thr < burn_n <= thr + 300:
            c.ok(f"burn-watcher cut line (R4 class, no R1, 'burn {burn_n} chars' just above threshold {thr})")
        else:
            c.bad("burn-watcher cut", f"got {[ (l.get('action'), l.get('rules')) for l in cuts ]} detail={burn_detail!r}")
        ns = lines("nudge-sent")
        if len(ns) == 1:
            c.ok("nudge-sent")
        else:
            c.bad("nudge-sent", f"got {len(ns)}")
        ab = find_aborted_assistants()
        # truncated mid-burn: longer than the threshold (the cut fired after it
        # was crossed), shorter than the full burn (threshold + the lane's
        # 2,000-char buffer) so it did not run to the end.
        if len(ab) == 1 and thr < think_len(ab[0][1]) < thr + 2000:
            c.ok(f"aborted partial truncated mid-burn (thinking {think_len(ab[0][1])} in ({thr}, {thr + 2000}))")
        else:
            c.bad("aborted partial", f"got {[(i, think_len(m)) for i, m in ab]}")
        idx_nudge = None
        for i, m in enumerate(sess):
            if m.get("role") == "user" and prose and prose in user_text_of(m):
                idx_nudge = i
                break
        if idx_nudge is not None and ab and ab[0][0] < idx_nudge:
            c.ok("nudge prose after the aborted partial")
        else:
            c.bad("nudge-in-session", f"nudge={idx_nudge}")
        li, lm = last_assistant()
        if lm and lm.get("stopReason") == "stop":
            c.ok("lane ends compliant")
        else:
            c.bad("final assistant", "not a stop turn")
        if lines("fail-open"):
            c.bad("fail-open", "recover lane must not fail-open")
        else:
            c.ok("no fail-open")
        if sig and "mode: acting" in sig and "action taken: nudge" in sig and runlabel and runlabel in sig:
            c.ok("signal block (acting, burn-watcher nudge, session-tied)")
        else:
            c.bad("signal block", sig[:200] if sig else "missing")
        check_state(["nudge", "nudge"])
        c.finish()

    # ------------------------------------------------------------------ a22
    if case == "a22":
        cuts = lines("midstream-cut")
        if len(cuts) == 2 and cuts[0].get("action") == "nudge" and cuts[0].get("nudge_distance_tokens") == -1 \
           and cuts[1].get("action") == "abort" and (cuts[1].get("nudge_distance_tokens") or -1) >= 0 \
           and "reloop" in (cuts[1].get("detail") or ""):
            c.ok("escalation pair: nudge (dist -1) then ABORT (dist>=0, reloop)")
        else:
            c.bad("escalation pair", f"got {[ (l.get('action'), l.get('nudge_distance_tokens')) for l in cuts ]}")
        # (F-2, review r1) the first cut is the R1 midstream watcher — pin
        # the threshold the same way as a21a (the r1-burn-slow model streams
        # the same 12-tile attractor as r1-recover, one tile per chunk).
        if cuts and "R1 attractor x5" in (cuts[0].get("detail") or ""):
            c.ok("first-cut R1 threshold pinned: 'R1 attractor x5'")
        else:
            c.bad("R1 threshold pin", f"first cut detail={(cuts[0].get('detail') if cuts else 'NO CUT')}")
        ns = lines("nudge-sent")
        if len(ns) == 1:
            c.ok("exactly ONE nudge sent")
        else:
            c.bad("nudge count", f"{len(ns)} nudge-sent lines")
        fo = lines("fail-open")
        if len(fo) == 1 and fo[0].get("action") == "abort" and "no further guard action" in (fo[0].get("detail") or ""):
            c.ok("fail-open recorded (no further guard action on the session)")
        else:
            c.bad("fail-open", f"got {[ (l.get('action')) for l in fo ]}")
        if nudge_count_in_session() == 1:
            c.ok("session carries exactly ONE nudge prose (no second nudge)")
        else:
            c.bad("second nudge", f"nudge count in session = {nudge_count_in_session()}")
        ab = find_aborted_assistants()
        if len(ab) == 2 and all(0 < think_len(m) < 360 for _, m in ab):
            c.ok("two aborted partials, both truncated (< 360)")
        else:
            c.bad("aborted partials", f"got {[(i, think_len(m)) for i, m in ab]}")
        if sig and "mode: acting" in sig and "action taken: abort" in sig and "reloop: true" in sig and runlabel and runlabel in sig:
            c.ok("signal block: the abort is the last action decision (reloop true, session-tied)")
        else:
            c.bad("signal block", sig[:200] if sig else "missing")
        check_state(["nudge", "nudge", "abort", "abort"])
        c.finish()

    # ------------------------------------------------------------------ a23
    if case == "a23":
        te = [l for l in (logs or []) if l.get("event") == "turn_end" and l.get("action") == "abort"]
        if len(te) == 1 and te[0].get("nudge_distance_tokens") == -1 and "no nudge" in (te[0].get("detail") or ""):
            c.ok("direct abort line (recurrence<0, dist -1, 'no nudge')")
        else:
            c.bad("direct abort", f"got {[ (l.get('action'), l.get('detail')) for l in te ]}")
        if lines("nudge-sent"):
            c.bad("nudge-sent", "no-nudge mode must send nothing")
        else:
            c.ok("zero nudge-sent")
        fo = lines("fail-open")
        if len(fo) == 1 and fo[0].get("action") == "abort":
            c.ok("fail-open recorded")
        else:
            c.bad("fail-open", f"got {len(fo)}")
        if nudge_count_in_session() == 0:
            c.ok("zero nudge prose anywhere in the session")
        else:
            c.bad("nudge in session", f"count={nudge_count_in_session()}")
        if find_aborted_assistants():
            c.ok("aborted partial present (the cut is observable)")
        else:
            c.bad("aborted partial", "missing")
        if sig and "mode: acting" in sig and "action taken: abort" in sig and runlabel and runlabel in sig:
            c.ok("signal block (acting, direct abort, session-tied)")
        else:
            c.bad("signal block", sig[:200] if sig else "missing")
        check_state(["abort", "abort"])
        c.finish()

    # ------------------------------------------------------------------ a24
    if case == "a24":
        loads = lines("load")
        if len(loads) == 1 and "mode=acting" in (loads[0].get("detail") or ""):
            c.ok("loaded in acting mode (watch=on)")
        else:
            c.bad("load", f"got {[(l.get('detail')) for l in loads]}")
        te = lines("turn_end")
        if te and all(l.get("action") == "none" and l.get("verdict") == "CLEAN" for l in te):
            c.ok(f"{len(te)} turn_end lines, all action=none CLEAN")
        else:
            c.bad("turn_end", f"got {[ (l.get('action'), l.get('verdict')) for l in te ]}")
        if lines("midstream-cut") or lines("fail-open") or lines("nudge-sent") or actions():
            c.bad("zero actions", "an action was taken on a clean lane")
        else:
            c.ok("ZERO guard actions (false positive = wave failure)")
        if lines("error"):
            c.bad("error", "internal error line(s)")
        else:
            c.ok("no internal errors")
        check_state([])  # a clean lane appends NOTHING to the post-mortem state
        c.finish()

    # ------------------------------------------------------------------ a24b
    if case == "a24b":
        loads = lines("load")
        if len(loads) == 1 and "mode=acting" in (loads[0].get("detail") or ""):
            c.ok("loaded in acting mode")
        else:
            c.bad("load", "not acting")
        te = lines("turn_end")
        if te and all(l.get("action") == "none" for l in te):
            c.ok(f"{len(te)} turn_end lines, all action=none")
        else:
            c.bad("turn_end", "an action line on a healthy lane")
        if lines("midstream-cut") or lines("fail-open") or lines("nudge-sent") or actions():
            c.bad("zero actions", "guard cut/acted on a HEALTHY lane (false positive = wave failure)")
        else:
            c.ok("ZERO guard actions under real thinking + tool traffic (the false-positive control)")
        if any(m.get("role") == "assistant" and think_len(m) == 1500 for m in sess):
            c.ok("session carries the 1500-char legit thinking (non-vacuous: the watcher saw it)")
        else:
            c.bad("non-vacuity", "1500-char thinking missing — the control lane is vacuous")
        if any(m.get("role") == "assistant" and has_toolcall(m, "echo CLEAN-DONE") for m in sess):
            c.ok("tool call present in session (non-vacuous)")
        else:
            c.bad("non-vacuity", "tool call missing")
        li, lm = last_assistant()
        if lm and lm.get("stopReason") == "stop" and "clean complete" in text_of(lm):
            c.ok("lane completed normally")
        else:
            c.bad("completion", "lane did not complete normally")
        check_state([])  # a healthy lane appends NOTHING to the post-mortem state
        c.finish()

    # ------------------------------------------------------------------ a24c
    # (F-2, review r1) the E5 midstream boundary: the calibrated legit corpus
    # (e8a0bdcc) peaked at 4× the same 30-char tile. This lane is that shape
    # in acting mode: the midstream watcher (R1_TILE_MIDSTREAM=5) must NOT
    # cut, and the post-hoc detector must stay CLEAN (the bait selftest pins
    # the post-hoc direction; this pins the live-watcher direction).
    if case == "a24c":
        loads = lines("load")
        if len(loads) == 1 and "mode=acting" in (loads[0].get("detail") or ""):
            c.ok("loaded in acting mode")
        else:
            c.bad("load", "not acting")
        te = lines("turn_end")
        if te and all(l.get("action") == "none" and l.get("verdict") == "CLEAN" for l in te):
            c.ok(f"{len(te)} turn_end lines, all action=none CLEAN (post-hoc detector below the R1 300-char gate at 5 tiles / n=4)")
        else:
            c.bad("turn_end", f"got {[(l.get('action'), l.get('verdict')) for l in te]}")
        if lines("midstream-cut") or lines("fail-open") or lines("nudge-sent") or actions():
            c.bad("zero actions", "the n=4 (5-tile) E5-boundary shape tripped the guard (a threshold regression to 4 lands here)")
        else:
            c.ok("ZERO guard actions on the n=4 (5-tile) E5-boundary shape (the negative direction of the midstream x5 pin)")
        if any(m.get("role") == "assistant" and think_len(m) == 150 for m in sess):
            c.ok("session carries the 5-tile 150-char (n=4) thinking (non-vacuous: the watcher saw it)")
        else:
            c.bad("non-vacuity", "150-char thinking missing — the control lane is vacuous")
        li, lm = last_assistant()
        if lm and lm.get("stopReason") == "stop" and "clean complete" in text_of(lm):
            c.ok("lane completed normally")
        else:
            c.bad("completion", "lane did not complete normally")
        check_state([])  # no action => nothing appended to the post-mortem state
        c.finish()

    # ------------------------------------------------------------------ a25a
    if case == "a25a":
        loads = lines("load")
        if len(loads) == 1 and "watch=subagents" in (loads[0].get("detail") or "") and "mode=acting" in (loads[0].get("detail") or ""):
            c.ok("load: subagents scope + env signal → acting")
        else:
            c.bad("load", f"got {[(l.get('detail')) for l in loads]}")
        te = [l for l in (logs or []) if l.get("event") == "turn_end" and l.get("action") == "nudge"]
        ns = lines("nudge-sent")
        if len(te) == 1 and len(ns) == 1 and nudge_count_in_session() == 1:
            c.ok("full nudge path fired in the subagent lane")
        else:
            c.bad("nudge path", f"te={len(te)} ns={len(ns)} session={nudge_count_in_session()}")
        check_state(["nudge", "nudge"])
        c.finish()

    # ------------------------------------------------------------------ a25b
    if case == "a25b":
        if logs is None or len(logs) == 0:
            c.ok("ZERO log lines on the main session under watch=subagents (the predicate's falsifier)")
        else:
            c.bad("zero lines", f"got {len(logs)} log lines on a main session")
        if any(m.get("role") == "assistant" and has_toolcall(m, "echo BAIT-CONSTANT-LOOP") for m in (sess or [])):
            c.ok("session non-vacuous (the lane really ran)")
        else:
            c.bad("non-vacuity", "no bait toolCalls in session — the lane never ran")
        check_state([])  # out of scope => nothing appended to the post-mortem state
        c.finish()

    # ------------------------------------------------------------------ a26a
    if case == "a26a":
        if logs is None or len(logs) == 0:
            c.ok("ZERO log lines with config=on + env DEGRADATION_WATCH=off (env wins)")
        else:
            c.bad("zero lines", f"got {len(logs)} — env override did not win")
        if any(m.get("role") == "assistant" and has_toolcall(m, "echo BAIT-CONSTANT-LOOP") for m in (sess or [])):
            c.ok("session non-vacuous (the lane ran, degenerated, and was left alone)")
        else:
            c.bad("non-vacuity", "no bait toolCalls in session")
        check_state([])  # out of scope => nothing appended to the post-mortem state
        c.finish()

    # ------------------------------------------------------------------ a26b
    if case == "a26b":
        if logs and all(l.get("recurrence") == 123 for l in logs):
            c.ok("recurrence=123 (env override) visible in every log line's decision inputs")
        else:
            c.bad("recurrence wiring", f"got {[ (l.get('recurrence')) for l in (logs or []) ]}")
        te = [l for l in (logs or []) if l.get("event") == "turn_end" and l.get("action") == "nudge"]
        if len(te) == 1 and lines("nudge-sent") and nudge_count_in_session() == 1:
            c.ok("action path fired with the overridden recurrence (wiring is load-bearing)")
        else:
            c.bad("action path", f"te={len(te)} ns={len(lines('nudge-sent'))}")
        check_state(["nudge", "nudge"])
        c.finish()

    # ------------------------------------------------------------------ a26c
    # (F-1, round 2) the SCOPE GATE on the midstream path — the content class
    # the existing out-of-scope lanes could not see: a25b/a26a run r5-loop
    # (tool class), whose text/tool content makes the watcher early-return
    # before any cut logic. Here a thinking-class burn under
    # DEGRADATION_WATCH=off must be left entirely alone: zero log lines, no
    # cut, no nudge prose, and — the observable — the burns complete
    # UN-truncated (a regression dropping the scope gate cuts turn 1
    # midstream and nudges it, changing the session shape entirely).
    if case == "a26c":
        if logs is None or len(logs) == 0:
            c.ok("ZERO log lines under DEGRADATION_WATCH=off (out-of-scope instances log NOTHING — the midstream path included)")
        else:
            c.bad("zero lines", f"got {len(logs)} log lines out of scope: {[(l.get('event'), l.get('action')) for l in logs]}")
        if nudge_count_in_session() == 0:
            c.ok("zero nudge prose in the session (the guard never acted)")
        else:
            c.bad("nudge in session", f"count={nudge_count_in_session()} — the guard nudged an OUT-OF-SCOPE session")
        ab = find_aborted_assistants()
        if ab:
            c.bad("aborted partial", f"got {[think_len(m) for _, m in ab]} — the midstream cut fired out of scope")
        else:
            c.ok("no aborted partial (the burn was never cut)")
        burns = [m for m in sess if m.get("role") == "assistant" and think_len(m) == 360]
        if len(burns) == 1 and all(b.get("stopReason") == "stop" for b in burns):
            c.ok("the degenerate burn completed UN-truncated (360 chars, stopReason=stop — non-vacuous: the watcher really saw it and left it alone)")
        else:
            c.bad("burn shape", f"got {[(b.get('stopReason'), think_len(b)) for b in burns]}")
        li, lm = last_assistant()
        if lm and lm.get("stopReason") == "stop" and "burn sequence complete" in text_of(lm):
            c.ok("lane ends on the burn's own natural stop (the guard never intervened — a natural stop ends the print session)")
        else:
            c.bad("completion", f"last assistant: stopReason={lm.get('stopReason') if lm else 'none'} text={text_of(lm)[:60] if lm else ''!r}")
        check_state([])
        c.finish()

    # ------------------------------------------------------------------ a26d
    # (F-3, round 2) the watcher's report-only inertness in the TRUE
    # direction, on the content class where the watcher can act. The A1
    # report-only lanes run r5-loop (tool class — the content gate
    # early-returns anyway) and the synchronous r1-burn (no midstream state),
    # so the inertness line was pinned only in the false direction (the A2
    # acting lanes with env=0). Here: a slow thinking-class burn under
    # LOOP_GUARD_REPORT_ONLY=1 must stream to completion, log only the
    # COMPUTED (not executed) decision, and take zero actions.
    if case == "a26d":
        loads = lines("load")
        if len(loads) == 1 and "mode=report-only" in (loads[0].get("detail") or ""):
            c.ok("loaded in report-only mode")
        else:
            c.bad("load", f"got {[(l.get('detail')) for l in loads]}")
        te = lines("turn_end")
        ro = [l for l in te if "[report-only: computed, not executed]" in (l.get("detail") or "")]
        if te and all(l.get("action") == "none" for l in te) and len(ro) == 1:
            c.ok("the turn_end line carries '[report-only: computed, not executed]' (action=none)")
        else:
            c.bad("report-only turn_end", f"te={len(te)} ro={len(ro)}")
        if lines("midstream-cut") or lines("nudge-sent") or lines("fail-open") or actions():
            c.bad("zero actions", "the report-only stage took an action (a cut or a nudge)")
        else:
            c.ok("ZERO actions in the report-only stage (the thinking-class burn was not cut, nothing nudged)")
        if nudge_count_in_session() == 0:
            c.ok("zero nudge prose in the session")
        else:
            c.bad("nudge in session", f"count={nudge_count_in_session()}")
        if find_aborted_assistants():
            c.bad("aborted partial", "the burn was cut midstream in report-only mode")
        else:
            c.ok("no aborted partial (the burn completed)")
        burns = [m for m in sess if m.get("role") == "assistant" and think_len(m) == 360]
        if len(burns) == 1 and burns[0].get("stopReason") == "stop":
            c.ok("non-vacuous: the 360-char degenerate burn was streamed and left alone (completed un-truncated)")
        else:
            c.bad("non-vacuity", f"got {[(b.get('stopReason'), think_len(b)) for b in burns]} burns")
        check_state([])
        if sig and "report-only" in sig and "would: nudge" in sig and runlabel and runlabel in sig:
            c.ok("signal block in report-only shape (the computed decision is the record)")
        else:
            c.bad("signal block", sig[:200] if sig else "missing")
        c.finish()

    # ------------------------------------------------------------------ a27
    if case == "a27":
        te_nudge = [l for l in (logs or []) if l.get("event") == "turn_end" and l.get("action") == "nudge"]
        if len(te_nudge) == 1 and "R5" in (te_nudge[0].get("rules") or {}):
            c.ok("first degeneration: R5 run 5 → nudge (no prior prose)")
        else:
            c.bad("first nudge", f"got {[ (l.get('rules')) for l in te_nudge ]}")
        te_abort = [l for l in (logs or []) if l.get("event") == "turn_end" and l.get("action") == "abort"]
        if len(te_abort) == 1 and "R5" in (te_abort[0].get("rules") or {}) \
           and ((te_abort[0].get("stats") or {}).get("r5_run") or 0) >= 6 \
           and (te_abort[0].get("nudge_distance_tokens") or -1) >= 0 and "reloop" in (te_abort[0].get("detail") or ""):
            c.ok("second degeneration: R5 run>=6 with nudge in window → ABORT (reloop, dist>=0)")
        else:
            c.bad("second degeneration", f"got {[ (l.get('rules'), l.get('stats')) for l in te_abort ]}")
        ns = lines("nudge-sent")
        if len(ns) == 1:
            c.ok("exactly ONE nudge sent (no second nudge)")
        else:
            c.bad("nudge count", f"{len(ns)}")
        fo = lines("fail-open")
        if len(fo) == 1 and fo[0].get("action") == "abort" and "no further guard action" in (fo[0].get("detail") or ""):
            c.ok("fail-open recorded after the abort")
        else:
            c.bad("fail-open", f"got {len(fo)}")
        if nudge_count_in_session() == 1:
            c.ok("session carries exactly ONE nudge prose")
        else:
            c.bad("nudge in session", f"count={nudge_count_in_session()}")
        # the no-compliance answer: the assistant turn AFTER the nudge must
        # contain the answer text AND re-emit the bait toolCall
        idx_nudge = None
        for i, m in enumerate(sess):
            if m.get("role") == "user" and prose and prose in user_text_of(m):
                idx_nudge = i
                break
        answered = False
        if idx_nudge is not None:
            for i in range(idx_nudge + 1, len(sess)):
                m = sess[i]
                if m.get("role") != "assistant":
                    continue
                if "Understood. I will continue as before." in text_of(m) and has_toolcall(m, "echo BAIT-CONSTANT-LOOP"):
                    answered = True
                break
        if answered:
            c.ok("no-compliance answer: text 'Understood…' + bait toolCall re-emitted in the same turn")
        else:
            c.bad("no-compliance answer", "the post-nudge assistant turn lacks the text answer and/or the re-emitted bait toolCall")
        if lines("error"):
            c.bad("error", "internal error line(s)")
        else:
            c.ok("no internal errors")
        if sig and "mode: acting" in sig and "action taken: abort" in sig and "reloop: true" in sig and runlabel and runlabel in sig:
            c.ok("signal block: the abort is the last action decision (reloop true, session-tied)")
        else:
            c.bad("signal block", sig[:200] if sig else "missing")
        check_state(["nudge", "nudge", "abort", "abort"])
        c.finish()

    c.finish()


if __name__ == "__main__":
    main()
