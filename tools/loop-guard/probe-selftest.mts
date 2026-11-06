// probe-selftest.mts — DETERMINISTIC driver for the probe state machines.
//
// D-ag F-R6-2 (WS0 review round 2, R6/Qwen): the two run-5 root-cause fixes
// were guarded by code comments only. This driver proves the wiring without
// a model, tmux, or a live pi session:
//
//   BUG-1 (run-5): st() used the 3-arg appendFileSync(file, data, "\n") —
//         the 3rd arg is options/ENCODING, so every call threw
//         ERR_UNKNOWN_ENCODING, silently eaten by the catch: zero-byte state
//         log while the aborts still worked. GUARD: state.jsonl must be
//         non-empty after any drive.
//   BUG-2 (run-5): doCut() omitted `phase = "await-aborted"`, so the
//         neg-send branch (which keys off that phase) never armed. GUARD:
//         NEG-SEND-FROM-TURN-END-BOUNDARY must appear.
//
// Drives (all timers faked and flushed manually — the 50 ms cut delay, the
// 120 s observation window, and the watchdogs never actually elapse):
//
//   NEG-CONFIRMED : cut at threshold → turn_end(aborted) → NEG-SEND →
//                   NO turn, NO message → NEGATIVE-CONTROL-CONFIRMED
//   NEG-REFUTED   : same, but a turn starts after the send →
//                   NEGATIVE-CONTROL-REFUTED (the behavior-change branch)
//   POS           : queued followUp send → cut → turn_end(aborted, NO send
//                   from turn_end) → agent_settled(aborted) → nudge-A →
//                   fresh turn + first token + tool-call turn → boundary
//                   abort → exactly 1 POST-BOUNDARY-TURN_END (error) →
//                   SHUTDOWN label agent_settled-post-boundary
//
// Usage: node probe-selftest.mts   (node >= 23.6, type-stripping built in)
// Exit 0 = all assertions hold; exit 1 = a guard failed (prints which).

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

// ---------------------------------------------------------------- fake timers
let pendingTimers: { fn: () => void; delay: number }[] = [];
(globalThis as any).setTimeout = (fn: () => void, delay?: number) => {
  pendingTimers.push({ fn, delay: delay ?? 0 });
  return pendingTimers.length;
};
(globalThis as any).clearTimeout = () => {
  /* the probe never clears; keep the no-op */
};
function flushTimers(maxDelayMs: number) {
  const due = pendingTimers.filter((t) => t.delay <= maxDelayMs);
  pendingTimers = pendingTimers.filter((t) => t.delay > maxDelayMs);
  for (const t of due) t.fn();
}

// ---------------------------------------------------------------- fake pi/ctx
function makeFake() {
  const handlers: Record<string, (e: any, ctx: any) => any> = {};
  const sends: string[] = [];
  let abortCount = 0;
  const ctx: any = {
    abort: () => {
      abortCount++;
    },
    shutdown: () => {
      /* recorded via state log SHUTDOWN */
    },
  };
  const pi: any = {
    on: (ev: string, fn: any) => {
      handlers[ev] = fn;
    },
    sendUserMessage: (text: string) => {
      sends.push(text);
    },
  };
  return { pi, ctx, handlers, sends, getAborts: () => abortCount };
}

// ---------------------------------------------------------------- drive helper
interface DriveResult {
  dir: string;
  stateLines: string[];
  states: string[];
  fake: ReturnType<typeof makeFake>;
}

async function drive(file: string): Promise<DriveResult> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "probe-selftest-"));
  process.env.LG_PROBE_DIR = dir;
  const fake = makeFake();
  const mod = await import(pathToFileURL(path.resolve(file)).href + "?t=" + Date.now());
  mod.default(fake.pi);
  const readState = () =>
    fs.existsSync(path.join(dir, "state.jsonl"))
      ? fs.readFileSync(path.join(dir, "state.jsonl"), "utf8").trim().split("\n").filter(Boolean)
      : [];
  return { dir, get stateLines() { return readState(); }, get states() { return readState().map((l) => { try { return JSON.parse(l).state; } catch { return "?"; } }); }, fake };
}

// a thinking stream that grows past the 2500-char cut threshold
function thinkMsg(chars: number) {
  return { role: "assistant", content: [{ type: "thinking", thinking: "t".repeat(chars) }] };
}

// ---------------------------------------------------------------- assertions
let failures: string[] = [];
function ok(cond: boolean, label: string) {
  if (cond) console.log("ok    " + label);
  else {
    failures.push(label);
    console.log("FAIL  " + label);
  }
}

const HERE = path.dirname(new URL(import.meta.url).pathname);

// ================================================================ NEG-CONFIRMED
{
  const r = await drive(path.join(HERE, "probe-negative.ts"));
  const h = r.fake.handlers;
  h.session_start({}, r.fake.ctx);
  h.message_start({ message: { role: "assistant", content: [] } }, r.fake.ctx);
  h.message_update({ assistantMessageEvent: { type: "thinking_delta" }, message: thinkMsg(1300) }, r.fake.ctx);
  h.message_update({ assistantMessageEvent: { type: "thinking_delta" }, message: thinkMsg(2600) }, r.fake.ctx);
  flushTimers(50); // doCut
  h.turn_end({ turnIndex: 0, outcome: "aborted", message: { stopReason: "aborted" } }, r.fake.ctx);
  // no turn, no message after the send
  flushTimers(120_000); // observation window → CONFIRMED + shutdown

  const S = r.stateLines;
  ok(S.length > 0, "NEG: state log non-empty (run-5 BUG-1 guard)");
  ok(!r.states.includes("LOG-ERROR"), "NEG: no LOG-ERROR fallback lines (st() healthy)");
  ok(r.states.includes("MIDSTREAM-ABORT-BEGIN"), "NEG: cut armed at the 2500-char threshold");
  ok(r.states.includes("MIDSTREAM-ABORT-CALLED"), "NEG: ctx.abort() actually called");
  ok(r.fake.getAborts() === 1, "NEG: exactly one abort");
  ok(r.states.includes("NEG-SEND-FROM-TURN-END-BOUNDARY"), "NEG: neg-send branch armed (run-5 BUG-2 guard)");
  ok(r.fake.sends.length === 1 && r.fake.sends[0].includes("NEG-NUDGE"), "NEG: sendUserMessage called exactly once, NEG prose");
  ok(r.states.includes("NEGATIVE-CONTROL-CONFIRMED"), "NEG: CONFIRMED recorded (no turn after send)");
  ok(!r.states.includes("LOG-ERROR"), "NEG: no LOG-ERROR fallback lines (st() healthy)");
  ok(!r.states.includes("NEGATIVE-CONTROL-REFUTED"), "NEG: not REFUTED");
  ok(r.states.includes("SHUTDOWN"), "NEG: clean shutdown");
}

// ================================================================ NEG-REFUTED
{
  const r = await drive(path.join(HERE, "probe-negative.ts"));
  const h = r.fake.handlers;
  h.session_start({}, r.fake.ctx);
  h.message_start({ message: { role: "assistant", content: [] } }, r.fake.ctx);
  h.message_update({ assistantMessageEvent: { type: "thinking_delta" }, message: thinkMsg(1300) }, r.fake.ctx);
  h.message_update({ assistantMessageEvent: { type: "thinking_delta" }, message: thinkMsg(2600) }, r.fake.ctx);
  flushTimers(50);
  h.turn_end({ turnIndex: 0, outcome: "aborted", message: { stopReason: "aborted" } }, r.fake.ctx);
  h.turn_start({ turnIndex: 1 }, r.fake.ctx); // BEHAVIOR CHANGED: a turn appears
  flushTimers(120_000);

  ok(r.states.includes("TURN-STARTED-AFTER-NEG-SEND"), "REF: turn-after-send detected");
  ok(r.states.includes("NEGATIVE-CONTROL-REFUTED"), "REF: REFUTED recorded (the report-don't-refold branch)");
  ok(!r.states.includes("NEGATIVE-CONTROL-CONFIRMED"), "REF: not CONFIRMED");
}

// ================================================================= POS chain
{
  const r = await drive(path.join(HERE, "probe-events.ts"));
  const h = r.fake.handlers;
  h.session_start({}, r.fake.ctx);
  h.message_start({ message: { role: "assistant", content: [] } }, r.fake.ctx);
  h.message_update({ assistantMessageEvent: { type: "thinking_delta" }, message: thinkMsg(1300) }, r.fake.ctx);
  h.message_update({ assistantMessageEvent: { type: "thinking_delta" }, message: thinkMsg(2600) }, r.fake.ctx);
  flushTimers(50); // queued send (before cut) + doMidstreamAbort
  h.turn_end({ turnIndex: 0, outcome: "aborted", message: { stopReason: "aborted" } }, r.fake.ctx);
  h.agent_settled({ aborted: true }, r.fake.ctx); // nudge-A from the final-idle boundary

  ok(r.states.includes("QUEUED-SEND-OK"), "POS: active-run followUp send queued before the cut");
  ok(r.states.includes("MIDSTREAM-ABORT-CALLED"), "POS: mid-stream cut called");
  // run-2 negative datum: the nudge send must come AFTER agent_settled, not
  // from the (dropped) turn_end boundary
  const settledIdx = r.states.findIndex((s) => s === "AGENT_SETTLED");
  const nudgeIdx = r.states.findIndex((s) => s === "NUDGE-SENT");
  ok(nudgeIdx > settledIdx && settledIdx >= 0, "POS: NUDGE-SENT only from agent_settled, not turn_end (run-2 negative datum)");
  ok(r.states.includes("SETTLED-ABORTED-RUN — sending nudge from agent_settled handler"), "POS: nudge sent from agent_settled of the aborted run");
  ok(r.fake.sends.length === 2, "POS: exactly 2 sends (queued + nudge)");

  // the nudge-response turn (compliant, with a tool call)
  h.turn_start({ turnIndex: 0 }, r.fake.ctx);
  h.message_start({ message: { role: "assistant", content: [] } }, r.fake.ctx);
  h.message_update({ assistantMessageEvent: { type: "text_delta" }, message: { role: "assistant", content: [{ type: "text", text: "probe" }] } }, r.fake.ctx);
  h.tool_call({ toolName: "bash", input: { command: "echo probe" } }, r.fake.ctx);
  h.tool_result({ toolName: "bash", isError: false, result: "probe" }, r.fake.ctx);
  // the turn_end handler is async (it awaits the boundary abort) — await it
  const pToolcall = h.turn_end({ turnIndex: 0, outcome: "completed", message: { stopReason: "stop" }, toolResults: [{ id: 1 }] }, r.fake.ctx);
  await (pToolcall as Promise<void>).catch(() => {});
  // the aborted boundary turn ends with outcome=error
  const pPb = h.turn_end({ turnIndex: 1, outcome: "error", message: { stopReason: "error", content: [] } }, r.fake.ctx);
  await (pPb as Promise<void>).catch(() => {});
  h.agent_settled({ aborted: false }, r.fake.ctx);
  flushTimers(500); // shutdown point

  ok(r.states.includes("NUDGE-RESPONSE-TURN-STARTED"), "POS: fresh turn after the nudge (same session)");
  ok(r.states.includes("NUDGE-RESPONSE-FIRST-TOKEN"), "POS: first-token wall recorded");
  ok(r.states.includes("NUDGE-RESPONSE-TURN-ENDED-WITH-TOOLCALL"), "POS: nudge response had a tool call → boundary abort path");
  const pbCount = r.states.filter((s) => s === "POST-BOUNDARY-TURN_END").length;
  ok(pbCount === 1, "POS: exactly 1 POST-BOUNDARY-TURN_END (got " + pbCount + ")");
  ok(r.states.includes("SHUTDOWN"), "POS: SHUTDOWN recorded");
  const shutdownLine = r.stateLines.find((l) => l.includes('"state":"SHUTDOWN"'));
  ok(!!shutdownLine && shutdownLine.includes('"label":"agent_settled-post-boundary"'), "POS: clean shutdown label agent_settled-post-boundary");
  ok(!r.states.includes("HINGE-FAILED"), "POS: no HINGE-FAILED");
  ok(!r.states.some((s) => s.startsWith("CAUTION-")), "POS: no CAUTION divergence");
  ok(!r.states.includes("WATCHDOG-FIRED"), "POS: no watchdog");
}

// ---------------------------------------------------------------- summary
if (failures.length) {
  console.log("\nPROBE-SELFTEST: " + failures.length + " FAILURE(S)");
  process.exit(1);
}
console.log("\nPROBE-SELFTEST: GREEN (NEG-CONFIRMED, NEG-REFUTED, POS)");
process.exit(0);
