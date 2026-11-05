// probe-negative.ts — WS0 NEGATIVE CONTROL probe (review round 1, F1).
//
// Regenerates, in-tree, the run-2 datum that the D-ac send-point decision
// rests on: a pi.sendUserMessage(prose) issued FROM THE turn_end BOUNDARY
// HANDLER of the aborted turn is silently dropped — no session line, no new
// turn. (The original run-2 artifacts were destroyed by the old runner's
// `rm -rf $PROBE_DIR`; the claim is re-banked as a fresh, verifiable
// artifact under probe/runs/run-<ts>-negative/.)
//
// Sequence:
//   1. prompt: long thinking (burn class — same prompt as the positive probe)
//   2. mid-stream at thinkingChars >= 2500: ctx.abort() (scheduled via
//      setTimeout(…, 50) outside the delivery stack — same as probe-events.ts)
//   3. turn_end of the aborted run (outcome=aborted) → pi.sendUserMessage(NEG_PROSE)
//      — the v2 sequence: the send point the plan's original D-x/D-z wording
//      implied
//   4. 120 s observation: NO turn starts and NO assistant message after the
//      send → NEGATIVE-CONTROL-CONFIRMED (dropped, as in run-2); a turn
//      starts → NEGATIVE-CONTROL-REFUTED (behavior changed — REPORT, do not
//      re-fold silently)
//   5. DONE marker + ctx.shutdown
//
// Throwaway probe (WS0); the product wiring (WS3) ships the agent_settled
// send point (E17/D-ac) and never sends from turn_end.

import * as fs from "node:fs";
import * as path from "node:path";

const NEG_PROSE = "NEG-NUDGE: Reply with exactly the word NUDGED.";

export default function (pi: any) {
  const DIR =
    process.env.LG_PROBE_DIR ||
    path.join("/home/sid/projects/pi/tools/loop-guard/probe");
  const STATE = path.join(DIR, "state.jsonl");
  fs.mkdirSync(DIR, { recursive: true });
  try {
    fs.writeFileSync(STATE, "");
  } catch {
    /* ignore */
  }

  function st(name: string, data?: unknown) {
    try {
      // NOTE: the newline is CONCATENATED to the data — appendFileSync's
      // third arg is options/encoding, not a suffix (run-5 lesson: the 3-arg
      // form threw ERR_UNKNOWN_ENCODING, silently eaten here, and every state
      // line was lost while the aborts still happened).
      fs.appendFileSync(
        STATE,
        JSON.stringify({ ts: Date.now(), state: name, ...(data || {}) }) + "\n",
      );
    } catch (e) {
      try {
        fs.appendFileSync(
          STATE,
          JSON.stringify({ ts: Date.now(), state: "LOG-ERROR", label: name, error: String((e as any)?.message || e) }) + "\n",
        );
      } catch {
        /* give up */
      }
    }
  }

  let phase = "init"; // init → burn → await-aborted → observing → done
  let thinkingChars = 0;
  let sawThinkingDelta = false;
  let lastCtx: any = null;
  let cutDone = false;
  let negSent = false;
  let negSentTs: number | null = null;
  let turnAfterSend = false;
  let msgAfterSend = false;
  let tStart: number | null = null;
  let watchdogFired = false;
  let done = false;

  function contentChars(m: any): number {
    let t = 0;
    try {
      const blocks = Array.isArray(m?.content) ? m.content : [];
      for (const b of blocks) {
        if (b?.type === "thinking" && typeof b.thinking === "string") t += b.thinking.length;
      }
    } catch {
      /* ignore */
    }
    return t;
  }

  function doCut() {
    if (cutDone) return;
    cutDone = true;
    phase = "await-aborted"; // REQUIRED: the neg-send branch keys off this (run-5 lesson)
    st("MIDSTREAM-ABORT-BEGIN", { thinkingChars, sawThinkingDelta });
    if (!lastCtx?.abort) {
      st("MIDSTREAM-ABORT-FAILED", { reason: "no ctx.abort available" });
      return;
    }
    const t0 = Date.now();
    try {
      lastCtx.abort();
      st("MIDSTREAM-ABORT-CALLED", { wallMs: Date.now() - t0 });
    } catch (e: any) {
      st("MIDSTREAM-ABORT-ERROR", { message: String(e?.message || e) });
    }
  }

  function shutdown(label: string) {
    if (done) return;
    done = true;
    st("SHUTDOWN", { label, wallMs: tStart ? Date.now() - tStart : null });
    try {
      fs.writeFileSync(
        path.join(DIR, "DONE"),
        JSON.stringify({ label, ts: Date.now() }),
      );
    } catch {
      /* ignore */
    }
    try {
      lastCtx?.shutdown?.();
    } catch (e: any) {
      st("SHUTDOWN-ERROR", { message: String(e?.message || e) });
    }
  }

  pi.on("session_start", (_e: any, ctx: any) => {
    lastCtx = ctx;
    tStart = Date.now();
    st("SESSION_START", {
      pid: process.pid,
      platform: process.platform,
      note: "negative control: turn_end-boundary send (the v2 sequence)",
    });
    setTimeout(() => {
      watchdogFired = true;
      st("WATCHDOG-FIRED", { phase });
      shutdown("watchdog");
    }, 300_000);
  });

  pi.on("message_start", (e: any, ctx: any) => {
    lastCtx = ctx;
    if (e?.message?.role === "assistant" && phase === "init") phase = "burn";
    st("MESSAGE_START.assistant", { phase });
    if (negSent && phase === "observing" && !msgAfterSend) {
      msgAfterSend = true;
      st("ASSISTANT-MESSAGE-AFTER-NEG-SEND", {
        msSinceSend: negSentTs ? Date.now() - negSentTs : null,
      });
    }
  });

  pi.on("message_update", (e: any, ctx: any) => {
    lastCtx = ctx;
    const ame = e?.assistantMessageEvent;
    if (ame && (ame.type === "thinking_delta" || ame.type === "thinking" || String(ame.type || "").includes("thinking"))) {
      sawThinkingDelta = true;
    }
    const m = e?.message;
    if (m?.role === "assistant") {
      thinkingChars = Math.max(thinkingChars, contentChars(m));
      if (phase === "burn" && !cutDone && thinkingChars >= 2500) {
        setTimeout(doCut, 50); // outside the delivery stack
      }
    }
  });

  pi.on("agent_settled", (e: any, ctx: any) => {
    lastCtx = ctx;
    st("AGENT_SETTLED", { aborted: e?.aborted, phase });
  });

  pi.on("turn_start", (e: any, ctx: any) => {
    lastCtx = ctx;
    st("TURN_START", { turnIndex: e?.turnIndex, phase });
    if (negSent && phase === "observing" && !turnAfterSend) {
      turnAfterSend = true;
      st("TURN-STARTED-AFTER-NEG-SEND", {
        msSinceSend: negSentTs ? Date.now() - negSentTs : null,
      });
    }
  });

  pi.on("turn_end", (e: any, ctx: any) => {
    lastCtx = ctx;
    st("TURN_END", {
      turnIndex: e?.turnIndex,
      outcome: e?.outcome,
      stopReason: e?.message?.stopReason,
      phase,
    });
    if (phase === "burn") {
      // thinking too short to arm the cut — abort at the boundary so the
      // sequence still completes (recorded, not silent)
      st("CAUTION-midstream-not-triggered", { thinkingChars });
      try {
        lastCtx?.abort?.();
        cutDone = true;
      } catch (err: any) {
        st("BOUNDARY-ABORT-ERROR", { message: String(err?.message || err) });
      }
      phase = "await-aborted";
      return;
    }
    // THE NEGATIVE-CONTROL SEND: from the turn_end boundary of the ABORTED run
    if (phase === "await-aborted" && e?.outcome === "aborted" && !negSent) {
      negSent = true;
      negSentTs = Date.now();
      try {
        pi.sendUserMessage(NEG_PROSE);
        st("NEG-SEND-FROM-TURN-END-BOUNDARY", {
          note: "the v2 sequence — expected (per run-2/E17) to be silently dropped",
        });
      } catch (err: any) {
        st("NEG-SEND-ERROR", { message: String(err?.message || err) });
      }
      phase = "observing";
      setTimeout(() => {
        if (turnAfterSend || msgAfterSend) {
          st("NEGATIVE-CONTROL-REFUTED", {
            detail:
              "a turn/assistant message appeared after the turn_end-boundary send — behavior changed from run-2/E17; REPORT, do not re-fold silently",
          });
        } else {
          st("NEGATIVE-CONTROL-CONFIRMED", {
            detail:
              "no turn and no assistant message within the 120 s observation window — the turn_end-boundary send is dropped, as in run-2",
            observationWindowS: 120,
          });
        }
        shutdown("negative-control-observed");
      }, 120_000);
    }
  });

  pi.on("session_shutdown", (_e: any, ctx: any) => {
    st("SESSION_SHUTDOWN_EVENT", { phase, watchdogFired });
  });
}
