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
# Cases: a21a a21b a21c a22 a23 a24 a24b a25a a25b a26a a26b a27
import json
import os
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
        if case in ("a25b", "a26a"):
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
        c.finish()

    # ------------------------------------------------------------------ a21c
    if case == "a21c":
        cuts = lines("midstream-cut")
        if len(cuts) == 1 and cuts[0].get("action") == "nudge" and "R4" in (cuts[0].get("rules") or {}) \
           and "R1" not in (cuts[0].get("rules") or {}) and "burn 4200 chars" in (cuts[0].get("detail") or ""):
            c.ok("burn-watcher cut line (R4 class, no R1, 'burn 4200 chars')")
        else:
            c.bad("burn-watcher cut", f"got {[ (l.get('action'), l.get('rules')) for l in cuts ]}")
        ns = lines("nudge-sent")
        if len(ns) == 1:
            c.ok("nudge-sent")
        else:
            c.bad("nudge-sent", f"got {len(ns)}")
        ab = find_aborted_assistants()
        if len(ab) == 1 and 4000 < think_len(ab[0][1]) < 6000:
            c.ok(f"aborted partial truncated mid-burn (thinking {think_len(ab[0][1])} in (4000, 6000))")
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
        c.finish()

    c.finish()


if __name__ == "__main__":
    main()
