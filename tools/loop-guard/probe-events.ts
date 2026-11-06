// probe-events.ts — WS0 probe (throwaway; NOT product code; brief: impl/WS0-BRIEF.md)
//
// One short host-side pi TUI session. Exercises and records:
//  (a)  streaming deltas — are thinking deltas exposed, with what event shape
//  (b)  exact turn_end field names + stopReason values observed
//  (c)  ctx.abort() from a turn_end boundary handler on a turn that ended with tool calls
//       — how many EXTRA turn_end events fire, with what outcome
//  (c2) the recovery hinge: ctx.abort() MID-STREAM, then pi.sendUserMessage(prose)
//       from the aborted turn's turn_end handler — fresh turn in the SAME session?
//       sequence-to-ship + response shape + wall time abort → first token of reply
//  (a2) exact shape of the aborted partial assistant message (message_end raw)
//  (d)  nudge delivery: sendUserMessage from a turn_end handler — where it lands;
//       ALSO a deliverAs:"followUp" send during an active run — queued vs cleared
//  (e)  subagent self-detection — exercised by the RUNNER (spawned lane), not here
//  (f)  CLI unknown-flag tolerance — exercised by the RUNNER, not here
//
// Design notes:
//  - Fail-open everywhere: every handler body try/catch; errors logged, never thrown.
//  - The mid-stream abort is scheduled via setTimeout(…, 50) OUTSIDE the
//    message_update delivery stack — if aborting from inside the delivery stack
//    deadlocks, we want to know that, but not hang the session on it.
//  - Watchdog: 600 s from session_start → log phase + forced shutdown attempt.
//  - Raw logging: message_update logs the per-token delta event (assistantMessageEvent)
//    + cumulative char counts (NOT the full growing message — O(n²) disk); the full
//    raw message is logged at message_end (that is the (a2) artifact). turn_end /
//    agent_* / tool_* payloads are logged raw in full.

import * as fs from "node:fs";
import * as path from "node:path";

const DIR =
  process.env.LG_PROBE_DIR ||
  path.join("/home/sid/projects/pi/tools/loop-guard/probe");
const RAW = path.join(DIR, "raw.jsonl");
const STATE = path.join(DIR, "state.jsonl");

// RUN-4: the model answered run-3's nudge with TEXT (it pasted the expected
// command output instead of calling the tool). Make the tool call the only
// possible compliance: no acknowledgment word, explicit "use the bash tool".
const NUDGE_TEXT =
  "PROBE-NUDGE: Use the bash tool to run exactly this command: " +
  "printenv | grep '^PI_SUBAGENT' || echo MAIN-NO-SUBAGENT-ENV; echo probe-toolcall";
const QUEUED_TEXT =
  "PROBE-QUEUED-FOLLOWUP: If this message reaches you, append the single line " +
  "QUEUED-DELIVERED at the end of your reply. If you never see this message, " +
  "ignore this instruction.";

function raw(event: string, data: unknown) {
  try {
    fs.appendFileSync(RAW, JSON.stringify({ ts: Date.now(), event, data }) + "\n");
  } catch {
    /* never throw from logging */
  }
}
function st(name: string, data?: unknown) {
  try {
    fs.appendFileSync(
      STATE,
      JSON.stringify({ ts: Date.now(), state: name, ...(data || {}) }) + "\n",
    );
  } catch {
    /* never throw from logging */
  }
}

export default function (pi: any) {
  fs.mkdirSync(DIR, { recursive: true });
  // truncate previous run's logs (fresh probe run each time)
  try {
    fs.writeFileSync(RAW, "");
    fs.writeFileSync(STATE, "");
  } catch {
    /* ignore */
  }

  let phase = "init"; // init → burn → await-aborted-turn-end → await-nudge-response → boundary-abort → await-post-boundary → done
  let thinkingChars = 0;
  let textChars = 0;
  let sawThinkingDelta = false;
  let sawTextDelta = false;
  const deltaTypes = new Set<string>();
  let msgUpdateCount = 0;
  let queuedSent = false;
  let midstreamAborted = false;
  let nudgeSent = false;
  let boundaryAborted = false;
  let turnEndCount = 0;
  let postBoundaryTurnEnds: any[] = [];
  let firstResponseTokenTs: number | null = null;
  let nudgeSentTs: number | null = null;
  let abortBeginTs: number | null = null;
  let tStart: number | null = null;
  let lastCtx: any = null;
  let watchdogFired = false;
  let watchdog: any = null;
  let nudgeResponseStarted = false;
  let nudgeResponseTurnStarted = false;

  function saveCtx(ctx: any) {
    if (ctx) lastCtx = ctx;
  }

  function safe(label: string, fn: () => void) {
    try {
      fn();
    } catch (e: any) {
      st("ERROR", { label, error: String(e?.message || e) });
    }
  }

  function contentChars(m: any): { thinking: number; text: number } {
    let t = 0,
      tx = 0;
    try {
      const blocks = Array.isArray(m?.content) ? m.content : [];
      for (const b of blocks) {
        if (b?.type === "thinking" && typeof b.thinking === "string") t += b.thinking.length;
        if (b?.type === "text" && typeof b.text === "string") tx += b.text.length;
      }
    } catch {
      /* ignore */
    }
    return { thinking: t, text: tx };
  }

  function messageShape(m: any) {
    try {
      if (!m || typeof m !== "object") return String(m);
      return {
        role: m.role,
        stopReason: m.stopReason,
        usage: m.usage,
        blocks: Array.isArray(m.content)
          ? m.content.map((b: any) => ({ type: b?.type, len: typeof b?.text === "string" ? b.text.length : typeof b?.thinking === "string" ? b.thinking.length : undefined }))
          : m.content,
      };
    } catch {
      return "<shape-error>";
    }
  }

  // ---------- the mid-stream abort (c2 cut) ----------
  function doMidstreamAbort() {
    if (midstreamAborted) return;
    midstreamAborted = true;
    phase = "await-aborted-turn-end";
    abortBeginTs = Date.now();
    st("MIDSTREAM-ABORT-BEGIN", {
      thinkingChars,
      textChars,
      sawThinkingDelta,
      sawTextDelta,
      deltaTypes: [...deltaTypes],
      msgUpdateCount,
    });
    if (!lastCtx?.abort) {
      st("MIDSTREAM-ABORT-FAILED", { reason: "no ctx.abort available" });
      phase = "await-aborted-turn-end"; // turn will end naturally; nudge path still exercised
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

  // ---------- the queued-send test (d: active-run delivery) ----------
  function sendQueued() {
    if (queuedSent) return;
    queuedSent = true;
    st("QUEUED-SEND-BEGIN", { deliverAs: "followUp", phase });
    try {
      pi.sendUserMessage(QUEUED_TEXT, { deliverAs: "followUp" });
      st("QUEUED-SEND-OK");
    } catch (e: any) {
      st("QUEUED-SEND-ERROR", { message: String(e?.message || e) });
    }
  }

  // ---------- the nudge send (c2 send + d) ----------
  // RUN-2 FINDING: a send from the turn_end boundary handler is SILENTLY DROPPED
  // (no session line, no turn) — turn_end runs before the run settles, so the
  // session is not yet idle; the message queues onto the (aborted) run and is
  // discarded with it. v3 therefore:
  //   NUDGE-A: agent_settled handler (the documented final-idle boundary —
  //            "runs requested here start after all settled handlers finish")
  //   NUDGE-B: 20 s after NUDGE-A if no turn has started
  //   NUDGE-C: 60 s after NUDGE-A as last resort; then HINGE-FAILED + shutdown
  // REVIEW R2 WORDING FIX (WS0-r2 F2, adjudicated): B/C are delayed
  // RE-OBSERVATIONS, not fallback SENDS — the single-nudge guard below makes
  // their sendNudge calls no-ops (a second identical send could not add
  // anything; the single-nudge budget matches the product's derived-state
  // design, D-x). The ladder's signal is the NO-TURN-AFTER-SETTLED-SEND log
  // lines + the HINGE-FAILED shutdown, all of which still fire.
  function sendNudge(which: string) {
    // single-nudge guard: NUDGE-B/C calls from the no-turn ladder are no-ops
    // by design (wording fix, WS0-r2 F2) — they observe, not resend
    if (nudgeSent) return;
    nudgeSent = true;
    nudgeSentTs = Date.now();
    if (phase === "await-aborted-turn-end" || phase === "burn") phase = "await-nudge-response";
    try {
      pi.sendUserMessage(NUDGE_TEXT);
      st("NUDGE-SENT", {
        which,
        wallSinceAbortBeginMs: abortBeginTs ? Date.now() - abortBeginTs : null,
      });
    } catch (e: any) {
      st("NUDGE-SEND-ERROR", { which, message: String(e?.message || e) });
    }
    nudgeSentWhich = which;
  }

  let nudgeSentWhich: string | null = null;
  let noTurnTimers: any[] = [];
  function armNoTurnFallbacks(ctx: any, settledTs: number) {
    noTurnTimers.push(
      setTimeout(() => {
        if (!nudgeSent || nudgeResponseStarted) return;
        st("NO-TURN-AFTER-SETTLED-SEND", {
          ms: Date.now() - settledTs,
          next: "NUDGE-B (delayed 20 s fallback)",
        });
        sendNudge("B-delayed-20s-after-settled");
        noTurnTimers.push(
          setTimeout(() => {
            if (!nudgeSent || nudgeResponseStarted) return;
            st("NO-TURN-AFTER-SETTLED-SEND", {
              ms: Date.now() - settledTs,
              next: "NUDGE-C (last resort 60 s)",
            });
            sendNudge("C-delayed-60s-last-resort");
            noTurnTimers.push(
              setTimeout(() => {
                if (!nudgeSent || nudgeResponseStarted) return;
                st("HINGE-FAILED", {
                  detail:
                    "no fresh turn after any send sequence (turn_end-dropped per run-2; settled/delayed sends also produced no turn)",
                });
                shutdown("hinge-failed", ctx);
              }, 30_000),
            );
          }, 40_000),
        );
      }, 20_000),
    );
  }

  // ---------- boundary abort (c: turn that ended with tool calls) ----------
  async function doBoundaryAbort(ctx: any) {
    if (boundaryAborted) return;
    boundaryAborted = true;
    phase = "boundary-abort";
    st("BOUNDARY-ABORT-BEGIN", { turnEndCount });
    const t0 = Date.now();
    try {
      await ctx.abort();
      st("BOUNDARY-ABORT-RESOLVED", { wallMs: Date.now() - t0 });
    } catch (e: any) {
      st("BOUNDARY-ABORT-ERROR", { message: String(e?.message || e) });
    }
    phase = "await-post-boundary";
  }

  // ---------- shutdown ----------
  function shutdown(label: string, ctx: any) {
    if (phase === "done") return;
    phase = "done";
    st("SHUTDOWN", { label, wallMs: tStart ? Date.now() - tStart : null, turnEndCount, postBoundaryTurnEnds: postBoundaryTurnEnds.length });
    try {
      fs.writeFileSync(path.join(DIR, "DONE"), JSON.stringify({ label, ts: Date.now() }));
    } catch {
      /* ignore */
    }
    try {
      ctx?.shutdown?.();
    } catch (e: any) {
      st("SHUTDOWN-ERROR", { message: String(e?.message || e) });
    }
  }

  // ---------- handlers ----------

  pi.on("session_start", (_e: any, ctx: any) => {
    saveCtx(ctx);
    tStart = Date.now();
    st("SESSION_START", {
      piVersion: process.env.PI_VERSION || "n/a",
      platform: process.platform,
      node: process.version,
      pid: process.pid,
    });
    watchdog = setTimeout(() => {
      watchdogFired = true;
      st("WATCHDOG-FIRED", { phase, turnEndCount });
      if (lastCtx) {
        try {
          lastCtx.shutdown?.();
        } catch {
          /* ignore */
        }
      }
    }, 600_000);
  });

  pi.on("agent_start", (e: any, ctx: any) => {
    saveCtx(ctx);
    raw("agent_start", e);
  });
  pi.on("agent_end", (e: any, ctx: any) => {
    saveCtx(ctx);
    raw("agent_end", {
      ...e,
      _note: "messages elided if large",
    });
  });
  pi.on("agent_before_settle", (e: any, ctx: any) => {
    saveCtx(ctx);
    raw("agent_before_settle", { keys: e ? Object.keys(e) : null });
  });
  pi.on("agent_settled", (e: any, ctx: any) => {
    saveCtx(ctx);
    const settledTs = Date.now();
    raw("agent_settled", { aborted: e?.aborted, keys: e ? Object.keys(e) : null });
    st("AGENT_SETTLED", { aborted: e?.aborted, phase, turnEndCount });
    // c2 hinge, v3 primary sequence: send the nudge at the final-idle boundary
    // (agent_settled of the ABORTED run). RUN-2: the turn_end-boundary send is
    // dropped — this is the documented place where "runs requested here start
    // after all settled handlers finish".
    if (e?.aborted === true && phase === "await-aborted-turn-end") {
      st("SETTLED-ABORTED-RUN — sending nudge from agent_settled handler", {});
      sendNudge("A-agent-settled-handler");
      armNoTurnFallbacks(ctx, settledTs);
    }
    // Shutdown point: run 2 (nudge response) settled AFTER the boundary abort.
    if (boundaryAborted && !watchdogFired) {
      setTimeout(() => shutdown("agent_settled-post-boundary", ctx), 500);
    }
  });
  pi.on("tool_call", (e: any, ctx: any) => {
    saveCtx(ctx);
    raw("tool_call", { toolName: e?.toolName, input: e?.input });
  });
  pi.on("tool_result", (e: any, ctx: any) => {
    saveCtx(ctx);
    raw("tool_result", {
      toolName: e?.toolName,
      isError: e?.isError,
      result: e?.result,
    });
  });
  pi.on("tool_execution_end", (e: any, ctx: any) => {
    saveCtx(ctx);
    raw("tool_execution_end", e);
  });
  pi.on("turn_start", (e: any, ctx: any) => {
    saveCtx(ctx);
    raw("turn_start", e);
    st("TURN_START", { turnIndex: e?.turnIndex, phase, nudgeSent: nudgeSent, nudgeWhich: nudgeSentWhich });
    if (nudgeSent && !nudgeResponseTurnStarted) {
      nudgeResponseTurnStarted = true;
      st("NUDGE-RESPONSE-TURN-STARTED", { nudgeWhich: nudgeSentWhich });
    }
  });

  pi.on("message_start", (e: any, ctx: any) => {
    saveCtx(ctx);
    const m = e?.message;
    if (m?.role === "assistant") {
      // the first assistant message of the session arms the burn phase
      if (phase === "init") phase = "burn";
      raw("message_start", { shape: messageShape(m), phase });
    }
  });

  pi.on("message_update", (e: any, ctx: any) => {
    saveCtx(ctx);
    const ame = e?.assistantMessageEvent;
    msgUpdateCount++;
    // per-token delta event: logged in full (small), this is the (a) artifact
    if (ame) {
      const t = ame?.type || "?";
      deltaTypes.add(t);
      if (msgUpdateCount <= 5 || msgUpdateCount % 50 === 0) {
        raw("message_update.delta", { n: msgUpdateCount, ame });
      }
      if (t === "thinking_delta" || t === "thinking" || (typeof ame?.delta === "string" && ame.type?.includes("thinking"))) sawThinkingDelta = true;
      if (t === "text_delta" || t === "text") sawTextDelta = true;
    }
    const m = e?.message;
    if (m?.role === "assistant") {
      const cc = contentChars(m);
      thinkingChars = Math.max(thinkingChars, cc.thinking);
      textChars = Math.max(textChars, cc.text);
      // first token of the nudge-response turn: wall-time artifact (c2)
      if (nudgeSent && !nudgeResponseStarted && phase === "await-nudge-response") {
        nudgeResponseStarted = true;
        firstResponseTokenTs = Date.now();
        st("NUDGE-RESPONSE-FIRST-TOKEN", {
          nudgeWhich: nudgeSentWhich,
          wallSinceNudgeSentMs: nudgeSentTs ? Date.now() - nudgeSentTs : null,
        });
      }
      if (phase === "burn") {
        if (!queuedSent && (thinkingChars >= 2500 || textChars >= 1500)) {
          sendQueued(); // (d) active-run send, BEFORE the cut
          setTimeout(doMidstreamAbort, 50); // (c2) cut, scheduled outside delivery stack
        }
      }
    }
  });

  pi.on("message_end", (e: any, ctx: any) => {
    saveCtx(ctx);
    const m = e?.message;
    if (m?.role === "assistant") {
      // (a2): full raw finalized message — the aborted partial shape lives here
      raw("message_end.assistant", e);
      st("MESSAGE_END.assistant", {
        shape: messageShape(m),
        thinkingChars: cc0(m),
      });
    }
  });

  function cc0(m: any) {
    const cc = contentChars(m);
    return cc.thinking;
  }

  pi.on("turn_end", async (e: any, ctx: any) => {
    saveCtx(ctx);
    turnEndCount++;
    const rec = {
      turnEndCount,
      turnIndex: e?.turnIndex,
      outcome: e?.outcome,
      stopReason: e?.message?.stopReason,
      toolResults: Array.isArray(e?.toolResults) ? e.toolResults.length : e?.toolResults,
      messageShape: messageShape(e?.message),
      usage: e?.message?.usage,
      wallSinceStartMs: tStart ? Date.now() - tStart : null,
    };
    raw("turn_end", { rec, rawEvent: e });
    st("TURN_END", rec);

    try {
      if (phase === "burn") {
        // turn 1 ended WITHOUT the mid-stream cut triggering (thinking too short)
        st("CAUTION-midstream-not-triggered", { thinkingChars, textChars, sawThinkingDelta });
        if (!queuedSent) sendQueued();
        // nudge will be sent from agent_settled (v3) — nothing to do here
      } else if (phase === "await-aborted-turn-end") {
        st("ABORTED-TURN-ENDED", { outcome: e?.outcome, stopReason: e?.message?.stopReason });
        // v3: NO send here — run-2 proved the turn_end-boundary send is dropped;
        // the nudge goes out from agent_settled (see agent_settled handler).
      } else if (phase === "await-nudge-response") {
        const tr = Array.isArray(e?.toolResults) ? e.toolResults.length : 0;
        if (tr > 0) {
          st("NUDGE-RESPONSE-TURN-ENDED-WITH-TOOLCALL", { toolResults: tr });
          await doBoundaryAbort(ctx); // (c)
        } else {
          st("CAUTION-nudge-response-no-toolcall", rec);
          setTimeout(() => shutdown("no-toolcall-turn", ctx), 500);
        }
      } else if (phase === "await-post-boundary") {
        postBoundaryTurnEnds.push(rec);
        st("POST-BOUNDARY-TURN_END", rec);
      }
    } catch (err: any) {
      st("ERROR", { label: "turn_end-handler", error: String(err?.message || err) });
    }
  });

  pi.on("session_shutdown", (_e: any, ctx: any) => {
    saveCtx(ctx);
    st("SESSION_SHUTDOWN_EVENT", { phase });
  });
}
