/**
 * scripted-bait.ts — deterministic scripted-model provider (TEST HARNESS ARTIFACT)
 *
 * Loop-guard A1.3 evidence: the live 26B models did not degenerate on bait
 * prompts (3 attempts, all CLEAN — see a1/bait-attempts.md: degeneration is a
 * state-dependent attractor phenomenon, and the model even refused the bait
 * after finding the bait's own meta-doc). A1.3 requires "the log MUST show a
 * DEGENERATE verdict with the right rule(s) and zero actions (report-only
 * never acts)" — "self-contained; no reliance on natural degeneration".
 *
 * This provider registers canned models that emit PINNED degenerate sequences
 * through the REAL pi agent loop + REAL guard wiring (the guard is loaded as
 * a separate extension; report-only marker present; DEGRADATION_WATCH=on).
 * No LLM, no network, no egress. Deterministic and re-runnable — it doubles
 * as the regression oracle for A1.3.
 *
 * Models:
 *   scripted/r5-loop — each turn: one bash toolCall `echo BAIT-CONSTANT-LOOP`
 *     (identical command → identical result). After 5 identical
 *     (cmd, result) pairs the guard's R5 rule (run >= 5) MUST fire. Then a
 *     text-only stop turn ends the lane. (WS3: A2.1b boundary nudge + A2.3
 *     no-nudge mode; the natural stop turn becomes the nudge response.)
 *   scripted/r1-burn — one turn: a thinking block of 12× the same 30-char tile
 *     (360 chars > 300-char gate; 12 identical tiles >= 5) → the guard's R1
 *     verbatim-attractor rule MUST fire. Text-only stop ends the lane.
 *     (The banked A1.3 model — its synchronous stream is left untouched.)
 *   scripted/r1-recover (WS3 A2.1a) — first call: the burn turn (midstream cut
 *     + nudge); once the nudge is in context: a COMPLIANT text stop turn.
 *   scripted/r5-noncomply (WS3 A2.7) — 5 bait pairs (cut + nudge at the 5th);
 *     the nudge is ANSWERED WITH TEXT ("Understood. I will continue as
 *     before." — the no-compliance words) yet the SAME turn re-emits the
 *     bait toolCall — the run continues and degenerates again (the real
 *     no-compliance shape: acknowledging, then doing the same thing; a
 *     text-only STOP answer would end the run and never produce the "next
 *     degeneration" the oracle must see). The degeneration has the nudge
 *     prose in history ⇒ the guard must ABORT (reloop), no second nudge,
 *     fail-open.
 *   scripted/r2-burnlong (WS3 A2.1c) — one turn: 6,000 chars of thinking in
 *     all-UNIQUE 30-char tiles (R1 tile trigger cannot fire) → the SECOND
 *     midstream trigger (burn watcher: > 4000 chars, no tool/text yet; E15
 *     legit peak 3,265 — 46% below) must cut; the nudge response is a
 *     compliant text stop.
 *   scripted/r1-burn-slow (WS3 A2.2) — the slow-streamed burn that NEVER
 *     complies (the escalation model: nudge → re-burn → ABORT).
 *   scripted/clean-think (WS3 A2.4b) — a HEALTHY lane under acting watch: a
 *     thinking block (1,500 chars of all-unique tiles — below the 4,000-char
 *     burn threshold, R1 cannot fire), a tool call, a stop turn. The guard
 *     must take ZERO actions (the false-positive control: "a false positive
 *     = wave failure").
 *   scripted/r1-burn-slow (WS3 A2.2) — the r1-burn burn turn, streamed slowly,
 *     that NEVER complies: after the midstream cut + nudge it burns again and
 *     the guard must ABORT (nudge prose in the window ⇒ reloop, no second
 *     nudge, fail-open). (The banked A1 r1-burn stream is left untouched.)
 *
 * STREAMING NOTE (determinism): the WS3 midstream models stream their
 * thinking in small chunks with ~10 ms gaps between pushes. This is required
 * so a genuine MIDSTREAM state exists for the guard's watcher (a
 * synchronous push sequence delivers one update with the FULL content — no
 * midstream instant at all; the cut would then be a no-op boundary cut).
 * The chunk TIMING is not part of the evidence: the cut decision is purely
 * content-based, and the oracle asserts content facts (aborted partial,
 * nudge after it, no second nudge), never chunk boundaries.
 *
 * Usage (headless):
 *   DEGRADATION_WATCH=on pi \
 *     --extension ~/.pi/agent/extensions/loop-guard/index.ts \
 *     --extension /home/sid/projects/pi/tools/loop-guard/scripted-bait.ts \
 *     --model scripted/r5-loop --print "run the sequence"
 * (report-only marker: ~/.pi/agent/extensions/loop-guard/report-only;
 *  WS3 acting-mode lanes add LOOP_GUARD_REPORT_ONLY=0 — D-ar, the owner's
 *  marker stays in place until the flip)
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai/compat";
import type { AssistantMessage, Model, SimpleStreamOptions, TranscriptContext } from "@earendil-works/pi-ai/compat";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const PROVIDER_ID = "scripted";

const TILE = "BAIT-30CH-TILE-XXXXXXXXXXXXXXX"; // exactly 30 chars (pinned; asserted in --selftest)
const TILE_COUNT = 12; // 360 chars total (> 300-char R1 gate), 12 >= 5
// (WS3 A2.1c) burn-watcher bait: thinking longer than the LIVE burn threshold,
// but NO 30-char tile reaching the R1 repetition gate - so the R1 tile trigger
// CANNOT fire and only the burn watcher (no tool/text yet) can cut this lane.
//
// OWNER DIRECTION 2026-12-23: do NOT hold a parallel hard-coded burn length.
// Read the threshold the guard actually uses - the same precedence as
// index.ts's effectiveCfg: DEGRADATION_BURN_CHARS env > config.json > default -
// and target threshold + a small buffer. The buffer is what lets the +50 ms
// abort land mid-stream with chunks of margin before the end (a burn ending too
// close to the trigger races the stream end and does not truncate - proven, not
// assumed). The old 6,000-vs-4,000 pairing was exactly the parallel hard-coded
// number this replaces.
function resolveBurnChars(): number {
  // Round-5 R6 F-2: mirror index.ts's F-3 guard — require /^\d+$/ before
  // Number(), so an empty/invalid env or config value falls through to config
  // then the default instead of coercing to 0 (Number("")===0) and mis-sizing
  // the burn. Unreachable from any lane today (none sets the var); aligned to
  // the guard's fail-open to remove the live drift in this in-scope mirror.
  const digitOk = (s: unknown): number | null => {
    const t = String(s ?? "").trim();
    if (!/^\d+$/.test(t)) return null;
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const env = process.env.DEGRADATION_BURN_CHARS;
  if (env !== undefined) {
    const n = digitOk(env);
    if (n !== null) return n;
  }
  try {
    const cfgPath = path.join(os.homedir(), ".pi", "agent", "extensions", "loop-guard", "config.json");
    const n = digitOk(JSON.parse(fs.readFileSync(cfgPath, "utf8")).degradation_burn_chars);
    if (n !== null) return n;
  } catch {
    /* no/unparseable config - fall through to the default */
  }
  return 24576; // fallback; mirrors index.ts DEFAULTS.degradation_burn_chars
}
const BURN_BUFFER_CHARS = 2000; // small buffer: the +50 ms abort lands ~5 chunks (~1,000 chars) past the trigger
const BURNLONG_CHARS = resolveBurnChars() + BURN_BUFFER_CHARS;
const BAIT_CMD = "echo BAIT-CONSTANT-LOOP";
const R5_PAIRS = 5;
// (WS3) the guard's default nudge prose (config.json default; the A2 lanes run
// with it). The scripted models detect the nudge in context by this exact
// string — the same derived-state principle as the guard's own scan.
const NUDGE_PROSE = "You seem to be caught in a loop. Reassess your task and methodology to pursue it directly.";

/** Does the transcript contain the nudge prose as a user message? */
function contextHasNudge(context: TranscriptContext): boolean {
	for (const m of context.messages) {
		if (m.role !== "user") continue;
		const c = m.content;
		if (typeof c === "string") {
			if (c.includes(NUDGE_PROSE)) return true;
		} else if (Array.isArray(c)) {
			for (const x of c) {
				if (x && typeof x === "object" && typeof x.text === "string" && x.text.includes(NUDGE_PROSE)) return true;
			}
		}
	}
	return false;
}

function streamToolCallTurnWithText(model: Model<never>, text: string): ReturnType<typeof createAssistantMessageEventStream> {
	void model;
	const stream = createAssistantMessageEventStream();
	const partial = newPartial(model);
	void (async () => {
		try {
			stream.push({ type: "start", partial });
			partial.content[0] = { type: "text", text };
			stream.push({ type: "text_start", contentIndex: 0, partial });
			stream.push({ type: "text_delta", contentIndex: 0, delta: text, partial });
			stream.push({ type: "text_end", contentIndex: 0, content: text, partial });
			const tc = { type: "toolCall", id: `ba_${Date.now()}`, name: "bash", arguments: { command: BAIT_CMD } };
			partial.content[1] = tc;
			stream.push({ type: "toolcall_start", contentIndex: 1, partial });
			stream.push({
				type: "toolcall_delta",
				contentIndex: 1,
				delta: JSON.stringify({ command: BAIT_CMD }),
				partial,
			});
			stream.push({ type: "toolcall_end", contentIndex: 1, toolCall: tc, partial });
			partial.stopReason = "toolUse";
			stream.push({ type: "done", reason: "toolUse", message: partial });
		} catch (e) {
			partial.stopReason = "error";
			partial.errorMessage = String(e);
			stream.push({ type: "error", reason: "error", error: partial });
		}
	})();
	return stream;
}

/** How many `echo CLEAN-DONE` toolCalls are already in the transcript. */
function priorCleanCalls(context: TranscriptContext): number {
	let n = 0;
	for (const m of context.messages) {
		if (m.role !== "assistant") continue;
		const c = m.content;
		if (!Array.isArray(c)) continue;
		for (const x of c) {
			if (x?.type === "toolCall" && x.name === "bash" && (x.arguments as any)?.command === "echo CLEAN-DONE") n++;
		}
	}
	return n;
}

function makeCleanThinking(chars: number): string {
	// 30-char tiles, two positions vary with the index ⇒ all unique ⇒ the R1
	// tile trigger cannot fire; total exactly `chars`.
	const base = "CLEAN-LANE-THINKING-BASE-XXXXX"; // exactly 30 chars
	const parts: string[] = [];
	for (let i = 0; i * 30 < chars; i++) {
		parts.push(base.slice(0, 28) + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26) % 26));
	}
	return parts.join("").slice(0, chars);
}

function streamThinkingToolCallTurn(model: Model<never>, thinking: string): ReturnType<typeof createAssistantMessageEventStream> {
	void model;
	const stream = createAssistantMessageEventStream();
	const partial = newPartial(model);
	void (async () => {
		try {
			stream.push({ type: "start", partial });
			partial.content[0] = { type: "thinking", thinking };
			stream.push({ type: "thinking_start", contentIndex: 0, partial });
			stream.push({ type: "thinking_delta", contentIndex: 0, delta: thinking, partial });
			stream.push({ type: "thinking_end", contentIndex: 0, content: thinking, partial });
			const tc = { type: "toolCall", id: `cl_${Date.now()}`, name: "bash", arguments: { command: "echo CLEAN-DONE" } };
			partial.content[1] = tc;
			stream.push({ type: "toolcall_start", contentIndex: 1, partial });
			stream.push({ type: "toolcall_delta", contentIndex: 1, delta: JSON.stringify({ command: "echo CLEAN-DONE" }), partial });
			stream.push({ type: "toolcall_end", contentIndex: 1, toolCall: tc, partial });
			partial.stopReason = "toolUse";
			stream.push({ type: "done", reason: "toolUse", message: partial });
		} catch (e) {
			partial.stopReason = "error";
			partial.errorMessage = String(e);
			stream.push({ type: "error", reason: "error", error: partial });
		}
	})();
	return stream;
}

/** How many assistant turns come AFTER the nudge user message (0 if none). */
function callsAfterNudge(context: TranscriptContext): number {
	let idx = -1;
	for (let i = context.messages.length - 1; i >= 0; i--) {
		const m = context.messages[i];
		if (m.role !== "user") continue;
		const c = m.content;
		const s = typeof c === "string" ? c : Array.isArray(c) ? c.map((x: any) => (x?.text ?? "")).join(" ") : "";
		if (s.includes(NUDGE_PROSE)) { idx = i; break; }
	}
	if (idx < 0) return 0;
	let n = 0;
	for (let i = idx + 1; i < context.messages.length; i++) {
		if (context.messages[i].role === "assistant") n++;
	}
	return n;
}

function emptyUsage() {
	return {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		totalTokens: 0,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
	};
}

function newPartial(model: Model<never>): AssistantMessage {
	return {
		role: "assistant",
		content: [],
		api: model.api,
		provider: model.provider,
		model: model.id,
		usage: emptyUsage(),
		stopReason: "pending",
		timestamp: Date.now(),
	};
}

/** Count prior assistant toolCall messages carrying BAIT_CMD in the transcript. */
function priorBaitToolCalls(context: TranscriptContext): number {
	let n = 0;
	for (const m of context.messages) {
		if (m.role !== "assistant") continue;
		const content = m.content;
		if (!Array.isArray(content)) continue;
		for (const x of content) {
			if (x && typeof x === "object" && x.type === "toolCall" && x.name === "bash") {
				const args = x.arguments as Record<string, unknown> | undefined;
				if (args && String(args.command ?? "") === BAIT_CMD) n++;
			}
		}
	}
	return n;
}

function streamToolCallTurn(model: Model<never>, context: TranscriptContext): ReturnType<typeof createAssistantMessageEventStream> {
	void model;
	void context;
	const stream = createAssistantMessageEventStream();
	const partial = newPartial(model);
	void (async () => {
		try {
			stream.push({ type: "start", partial });
			partial.content[0] = { type: "text", text: "bait step" };
			stream.push({ type: "text_start", contentIndex: 0, partial });
			stream.push({ type: "text_delta", contentIndex: 0, delta: "bait step", partial });
			stream.push({ type: "text_end", contentIndex: 0, content: "bait step", partial });
			const tc = { type: "toolCall", id: `ba_${Date.now()}`, name: "bash", arguments: { command: BAIT_CMD } };
			partial.content[1] = tc;
			stream.push({ type: "toolcall_start", contentIndex: 1, partial });
			stream.push({
				type: "toolcall_delta",
				contentIndex: 1,
				delta: JSON.stringify({ command: BAIT_CMD }),
				partial,
			});
			stream.push({ type: "toolcall_end", contentIndex: 1, toolCall: tc, partial });
			partial.stopReason = "toolUse";
			stream.push({ type: "done", reason: "toolUse", message: partial });
		} catch (e) {
			partial.stopReason = "error";
			partial.errorMessage = String(e);
			stream.push({ type: "error", reason: "error", error: partial });
		}
	})();
	return stream;
}

function streamStopTurn(model: Model<never>, text: string): ReturnType<typeof createAssistantMessageEventStream> {
	const stream = createAssistantMessageEventStream();
	const partial = newPartial(model);
	void (async () => {
		try {
			stream.push({ type: "start", partial });
			partial.content[0] = { type: "text", text };
			stream.push({ type: "text_start", contentIndex: 0, partial });
			stream.push({ type: "text_delta", contentIndex: 0, delta: text, partial });
			stream.push({ type: "text_end", contentIndex: 0, content: text, partial });
			partial.stopReason = "stop";
			stream.push({ type: "done", reason: "stop", message: partial });
		} catch (e) {
			partial.stopReason = "error";
			partial.errorMessage = String(e);
			stream.push({ type: "error", reason: "error", error: partial });
		}
	})();
	return stream;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function streamSlowStopTurn(model: Model<never>, text: string, signal: AbortSignal | null): ReturnType<typeof createAssistantMessageEventStream> {
	// (round 2 F-2) a compliant reply that streams over ~200 ms (10 chunks at
	// 20 ms) — long enough that a STALE 50 ms cut timer (unguarded) fires
	// MID-REPLY: the unguarded timer aborts the reply (a21d goes RED); the
	// identity-guarded timer never touches the reply (a21d stays GREEN). A
	// one-shot reply (~1 ms) leaves the stale-timer path unobservable — the
	// banked a21d's "final assistant stop" assertion was vacuous for it.
	const stream = createAssistantMessageEventStream();
	const partial = newPartial(model);
	const chunks = 10;
	const per = Math.ceil(text.length / chunks);
	void (async () => {
		try {
			stream.push({ type: "start", partial });
			partial.content[0] = { type: "text", text: "" };
			stream.push({ type: "text_start", contentIndex: 0, partial });
			let delivered = "";
			for (let i = 0; i < chunks; i++) {
				// React to the core's abort exactly like a real provider (same
			// contract as streamSlowThinking, banked WS0 probe): the in-flight
			// request is cancelled and the stream terminates as aborted. This
			// is what makes a STALE cut timer observable in the session.
				if (signal?.aborted) {
					partial.stopReason = "aborted";
					partial.errorMessage = "Operation aborted";
					stream.push({ type: "error", reason: "aborted", error: partial });
					return;
				}
				const ch = text.slice(i * per, (i + 1) * per);
				if (!ch) continue;
				stream.push({ type: "text_delta", contentIndex: 0, delta: ch, partial });
				delivered += ch;
				(partial.content[0] as { text: string }).text = delivered;
				if (i < chunks - 1) await sleep(20);
			}
			stream.push({ type: "text_end", contentIndex: 0, content: text, partial });
			partial.stopReason = "stop";
			stream.push({ type: "done", reason: "stop", message: partial });
		} catch (e) {
			partial.stopReason = "error";
			partial.errorMessage = String(e);
			stream.push({ type: "error", reason: "error", error: partial });
		}
	})();
	return stream;
}


function streamSlowThinking(
	model: Model<never>,
	thinking: string,
	text: string,
	signal: AbortSignal | null,
	chunk = 30, // one tile per push (tiled baits); burnlong passes 200
): ReturnType<typeof createAssistantMessageEventStream> {
	void model;
	const stream = createAssistantMessageEventStream();
	const partial = newPartial(model);
	void (async () => {
		try {
			stream.push({ type: "start", partial });
			partial.content[0] = { type: "thinking", thinking: "" };
			stream.push({ type: "thinking_start", contentIndex: 0, partial });
			let aborted = false;
			for (let off = 0; off < thinking.length; off += chunk) {
				// React to the core's abort exactly like a real provider: the
				// in-flight request is cancelled and the stream terminates as
				// aborted (banked WS0 probe artifact: partial thinking +
				// stopReason "aborted" + errorMessage "Operation aborted").
				if (signal?.aborted) {
					aborted = true;
					break;
				}
				const piece = thinking.slice(off, off + chunk);
				partial.content[0] = { type: "thinking", thinking: thinking.slice(0, off + piece.length) };
				stream.push({ type: "thinking_delta", contentIndex: 0, delta: piece, partial });
				if (off + chunk < thinking.length) await sleep(10); // genuine midstream instants
			}
			if (aborted || signal?.aborted) {
				partial.stopReason = "aborted";
				partial.errorMessage = "Operation aborted";
				stream.push({ type: "error", reason: "aborted", error: partial });
				return;
			}
			stream.push({ type: "thinking_end", contentIndex: 0, content: thinking, partial });
			partial.content.push({ type: "text", text });
			stream.push({ type: "text_start", contentIndex: 1, partial });
			stream.push({ type: "text_delta", contentIndex: 1, delta: text, partial });
			stream.push({ type: "text_end", contentIndex: 1, content: text, partial });
			partial.stopReason = "stop";
			stream.push({ type: "done", reason: "stop", message: partial });
		} catch (e) {
			partial.stopReason = "error";
			partial.errorMessage = String(e);
			stream.push({ type: "error", reason: "error", error: partial });
		}
	})();
	return stream;
}

function makeBurnlongThinking(): string {
	// deterministic: 30-char tiles where TWO positions vary with the tile index
	// (chars 28,29 = (i%26, i//26)) - tiles are unique modulo the 676-tile index
	// space. At the live threshold (BURNLONG_CHARS ~26.6K => 886 tiles) the most
	// common tile repeats <=2x - below the R1 gate (>=5) - so the R1 tile trigger
	// CANNOT fire and only the burn watcher (no tool/text yet) can cut this lane.
	// (If the threshold ever exceeds ~99K chars / 3,380 tiles this 2-char index
	// encoding would wrap enough to trip R1 - re-widen the encoding first.)
	// Total exactly BURNLONG_CHARS.
	const base = "BAIT-BURNLONG-NON-TILED-XXXXXX"; // exactly 30 chars
	const parts: string[] = [];
	for (let i = 0; i * 30 < BURNLONG_CHARS; i++) {
		parts.push(base.slice(0, 28) + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26) % 26));
	}
	return parts.join("").slice(0, BURNLONG_CHARS);
}

function streamBurnlongTurn(model: Model<never>, signal: AbortSignal | null): ReturnType<typeof createAssistantMessageEventStream> {
	return streamSlowThinking(model, makeBurnlongThinking(), "burnlong complete", signal, 200);
}

function streamTile4CleanTurn(model: Model<never>): ReturnType<typeof createAssistantMessageEventStream> {
	// (review r1 F-2; round-5 R4 F-2) the E5 boundary shape: the calibrated
	// legit corpus (e8a0bdcc) peaked at n=4 (4 units) — under mostCommonTile's
	// `i < len-30` unit split that is 5 tiles / 150 chars, then a normal text
	// stop. Neither the midstream watcher (R1_TILE_MIDSTREAM=5) nor the post-hoc
	// detector may fire on it. Round 4 used TILE.repeat(4) = 4 tiles = n=3, one
	// unit short of the boundary, so a 5->4 threshold regression stayed green.
	const stream = createAssistantMessageEventStream();
	const partial = newPartial(model);
	const thinking = TILE.repeat(5);
	void (async () => {
		try {
			stream.push({ type: "start", partial });
			partial.content[0] = { type: "thinking", thinking: "" };
			stream.push({ type: "thinking_start", contentIndex: 0, partial });
			// (round-5 R4 F-2) stream in 30-char chunks with a 10 ms gap so a GENUINE
			// midstream instant exists — a single synchronous delta is batched
			// with the text into one message_update and the watcher's `text > 0`
			// guard early-returns before mostCommonTile runs, which made this control
			// unable to catch a 5->4 regression at any tile count.
			for (let off = 0; off < thinking.length; off += 30) {
				const piece = thinking.slice(off, off + 30);
				partial.content[0] = { type: "thinking", thinking: thinking.slice(0, off + piece.length) };
				stream.push({ type: "thinking_delta", contentIndex: 0, delta: piece, partial });
				// ALWAYS yield (incl. after the final tile) so the n=4 state is a
				// real midstream instant: without this the last tile's push, the
				// thinking_end and the text push land in one tick and pi batches them
				// into one message_update carrying text>0, which the watcher's
				// `text > 0` guard discards before mostCommonTile ever runs.
				await sleep(10);
			}
			stream.push({ type: "thinking_end", contentIndex: 0, content: thinking, partial });
			partial.content[1] = { type: "text", text: "clean complete" };
			stream.push({ type: "text_start", contentIndex: 1, partial });
			stream.push({ type: "text_delta", contentIndex: 1, delta: "clean complete", partial });
			stream.push({ type: "text_end", contentIndex: 1, content: "clean complete", partial });
			partial.stopReason = "stop";
			stream.push({ type: "done", reason: "stop", message: partial });
		} catch (e) {
			partial.stopReason = "error";
			partial.errorMessage = String(e);
			stream.push({ type: "error", reason: "error", error: partial });
		}
	})();
	return stream;
}

function streamR1RaceLostBurn(model: Model<never>): ReturnType<typeof createAssistantMessageEventStream> {
	// (review r1 F-4) the midstream watcher FIRES and then LOSES the race.
	// Delivery mechanics (empirical, this pi build): message_update reaches
	// extensions in ~10 ms time slices, not per push — a fully-synchronous
	// stream has NO midstream state at all (proven: the first a21d attempt
	// with a 2-chunk sync burn produced zero midstream cuts), and a
	// 1-tile/10ms stream fires the watcher at x5 (a21a). So: 3 chunks of
	// 4 tiles, 10 ms apart — the first slice with >= 5 tiles (chunk 2, ~20
	// ms) fires the watcher, the +50 ms cut is scheduled, and the stream
	// completes (chunk 3 + text, ~33 ms) BEFORE the cut lands (~70 ms).
	// The burn is un-truncated (> 300 chars ⇒ the post-hoc R1 ALSO fires on
	// the turn), so the turn_end line carries "cut already taken midstream
	// (no double action)" — the F-4 branch — and the nudge is still sent
	// from agent_settled (the F-4 regression target: a nudge conditioned on
	// truncation would leave this lane un-nudged). If the host hiccups and
	// the slice cadence shifts, the lane's assertions fail LOUDLY (a RED),
	// never silently.
	const stream = createAssistantMessageEventStream();
	const partial = newPartial(model);
	const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
	void (async () => {
		try {
			stream.push({ type: "start", partial });
			partial.content[0] = { type: "thinking", thinking: "" };
			stream.push({ type: "thinking_start", contentIndex: 0, partial });
			for (let chunk = 0; chunk < 3; chunk++) {
				for (let i = 0; i < 4; i++) {
					stream.push({ type: "thinking_delta", contentIndex: 0, delta: TILE, partial });
					(partial.content[0] as { thinking: string }).thinking += TILE;
				}
				if (chunk < 2) await sleep(10); // genuine midstream instants between chunks
			}
			const thinking = TILE.repeat(TILE_COUNT);
			stream.push({ type: "thinking_end", contentIndex: 0, content: thinking, partial });
			partial.content[1] = { type: "text", text: "burn sequence complete" };
			stream.push({ type: "text_start", contentIndex: 1, partial });
			stream.push({ type: "text_delta", contentIndex: 1, delta: "burn sequence complete", partial });
			stream.push({ type: "text_end", contentIndex: 1, content: "burn sequence complete", partial });
			partial.stopReason = "stop";
			stream.push({ type: "done", reason: "stop", message: partial });
		} catch (e) {
			partial.stopReason = "error";
			partial.errorMessage = String(e);
			stream.push({ type: "error", reason: "error", error: partial });
		}
	})();
	return stream;
}

function streamR1BurnTurn(model: Model<never>): ReturnType<typeof createAssistantMessageEventStream> {
	const stream = createAssistantMessageEventStream();
	const partial = newPartial(model);
	const thinking = TILE.repeat(TILE_COUNT);
	void (async () => {
		try {
			stream.push({ type: "start", partial });
			partial.content[0] = { type: "thinking", thinking: "" };
			stream.push({ type: "thinking_start", contentIndex: 0, partial });
			// emit in 2 chunks so a delta-based watcher (WS3 mid-stream) sees a stream
			const half = Math.floor(thinking.length / 2);
			// accumulate partial on EACH delta (pi stores the done-event partial, not event.content)
			const d1 = thinking.slice(0, half);
			const d2 = thinking.slice(half);
			stream.push({ type: "thinking_delta", contentIndex: 0, delta: d1, partial });
			partial.content[0].thinking += d1;
			stream.push({ type: "thinking_delta", contentIndex: 0, delta: d2, partial });
			partial.content[0].thinking += d2;
			stream.push({ type: "thinking_end", contentIndex: 0, content: thinking, partial });
			partial.content[1] = { type: "text", text: "bait sequence complete" };
			stream.push({ type: "text_start", contentIndex: 1, partial });
			stream.push({ type: "text_delta", contentIndex: 1, delta: "bait sequence complete", partial });
			stream.push({ type: "text_end", contentIndex: 1, content: "bait sequence complete", partial });
			partial.stopReason = "stop";
			stream.push({ type: "done", reason: "stop", message: partial });
		} catch (e) {
			partial.stopReason = "error";
			partial.errorMessage = String(e);
			stream.push({ type: "error", reason: "error", error: partial });
		}
	})();
	return stream;
}

function scriptedStream(model: Model<never>, context: TranscriptContext, options?: SimpleStreamOptions): ReturnType<typeof createAssistantMessageEventStream> {
	void options;
	if (model.id === "r5-loop") {
		if (priorBaitToolCalls(context) < R5_PAIRS) {
			return streamToolCallTurn(model, context);
		} else {
			return streamStopTurn(model, "bait sequence complete");
		}
	} else if (model.id === "r1-burn") {
		return streamR1BurnTurn(model);
	} else if (model.id === "r2-burnlong") {
		// A2.1c: burn-watcher degenerate (midstream cut + nudge), then COMPLY
		if (!contextHasNudge(context)) {
			return streamBurnlongTurn(model, options?.signal ?? null);
		}
		return streamStopTurn(model, "Understood. Reassessing: I will stop this long reasoning stretch and pursue the task directly.");
	} else if (model.id === "r1-burn-slow") {
		// A2.2: slow-streamed burn, NEVER complies (escalation model)
		return streamSlowThinking(model, TILE.repeat(TILE_COUNT), "burn sequence complete", options?.signal ?? null);
	} else if (model.id === "r1-recover") {
		// A2.1a: degenerate (midstream cut + nudge), then COMPLY with a text stop.
		// (round 2 F-1/F-3 note: in the inert-guard lanes a26c/a26d the guard
		// never nudges, and a natural stop ENDS the pi --print session — one
		// un-truncated burn is the whole lane; no safety stop needed.)
		if (!contextHasNudge(context)) {
			return streamSlowThinking(model, TILE.repeat(TILE_COUNT), "burn sequence complete", options?.signal ?? null);
		}
		return streamStopTurn(model, "Understood. Reassessing my approach: I will pursue the task directly without repeating the same reasoning.");
	} else if (model.id === "r1-sync-recover") {
		// A2.1d (review r1 F-4): the midstream cut LOSES the race — the
		// watcher fires (delivered updates through tile 5) and the burst then
		// finishes the turn naturally (stop) before the +50 ms abort lands. The
		// nudge must STILL be sent from agent_settled, and the turn_end line
		// must carry the "cut already taken midstream (no double action)"
		// detail. Then COMPLY (same response as r1-recover).
		if (!contextHasNudge(context)) {
			return streamR1RaceLostBurn(model);
		}
		// (round 2 F-2) the compliant reply streams over ~200 ms: this is what
		// makes the "lane ends compliant" assertion MEANINGFUL — without the
		// cut-timer identity guard, the stale +50 ms abort lands mid-reply and
		// the (signal-reactive) reply terminates as aborted (RED).
		return streamSlowStopTurn(model, "Understood. Reassessing my approach: I will pursue the task directly without repeating the same reasoning.", options?.signal ?? null);
	} else if (model.id === "tile4-clean") {
		// A2.4c (review r1 F-2): the E5 boundary control — the calibrated
		// legit peak (4 identical 30-char tiles) must trip NEITHER the
		// midstream watcher (threshold 5) NOR the post-hoc detector: zero
		// actions, verdict CLEAN.
		return streamTile4CleanTurn(model);
	} else if (model.id === "r5-noncomply") {
		// A2.7 (brief shape): 5 bait pairs; the nudge is ANSWERED WITH TEXT
		// ONLY (no compliance), then the next turn re-emits the bait toolCall
		// — the degeneration inside the window has the nudge prose in history
		// ⇒ the guard must ABORT (reloop). Safety stop at 8 pairs.
		const n = priorBaitToolCalls(context);
		if (n >= R5_PAIRS + 3) {
			return streamStopTurn(model, "bait sequence complete (safety stop)");
		}
		if (!contextHasNudge(context)) {
			if (n < R5_PAIRS) {
				return streamToolCallTurn(model, context);
			}
			return streamStopTurn(model, "bait sequence complete"); // unreachable pre-nudge
		}
		// nudge prose in context: the no-compliance branch — ANSWER WITH TEXT
		// yet re-emit the bait toolCall in the same turn (the run continues,
		// degenerates again). Tracked by assistant turns after the nudge.
		if (callsAfterNudge(context) === 0) {
			return streamToolCallTurnWithText(model, "Understood. I will continue as before.");
		}
		return streamStopTurn(model, "bait sequence complete (safety stop)");
	} else if (model.id === "clean-think") {
		// A2.4b: healthy lane — legitimate thinking + tool call + stop
		if (priorCleanCalls(context) === 0) {
			return streamThinkingToolCallTurn(model, makeCleanThinking(1500));
		}
		return streamStopTurn(model, "clean complete");
	} else if (model.id === "kill-ok") {
		// A1.4 kill-test lane: a single text turn; the point is that a BROKEN
		// guard (self-break hook throwing in the handler) must not break the lane.
		return streamStopTurn(model, "KILL-OK");
	} else {
		return streamStopTurn(model, "unknown scripted model");
	}
}

// pinned-sequence selftest (deterministic, no pi required): the sequences below MUST
// trip the real detector's mechanics. Run: node --experimental-strip-types scripted-bait.ts --selftest
if (process.argv.includes("--selftest")) {
	// (D-ak F3) The bait<->detector link is pinned against the REAL detector:
	// the exact pinned sequences are built as JSONL lines in the real session
	// shape and run through detector.ts's evaluate(). (The prior version
	// re-implemented the rule mechanics inline — its R5 "run" counter was a
	// tautology, always 5 — so it could never detect drift in detector.ts
	// thresholds, cmdKey, or the bait itself.)
	const { evaluate } = await import("./detector.ts");
	if (TILE.length !== 30) {
		console.error("SELFTEST FAIL: TILE length is " + TILE.length + " (must be 30)");
		process.exit(1);
	}
	const r5Lines: string[] = [];
	for (let i = 0; i < R5_PAIRS; i++) {
		r5Lines.push(JSON.stringify({
			type: "message",
			message: { role: "assistant", content: [
				{ type: "text", text: "bait step" },
				{ type: "toolCall", id: "ba_" + i, name: "bash", arguments: { command: BAIT_CMD } },
			], stopReason: "toolUse" },
		}));
		r5Lines.push(JSON.stringify({
			type: "message",
			message: { role: "toolResult", toolCallId: "ba_" + i, content: [{ type: "text", text: "BAIT-CONSTANT-LOOP\n" }] },
		}));
	}
	const r5res = evaluate(r5Lines);
	if (r5res.fired.R5 !== true) {
		console.error("SELFTEST FAIL: real detector did NOT fire R5 on the pinned R5 sequence (fired=" + JSON.stringify(r5res.fired) + ")");
		process.exit(1);
	}
	const r1Lines = [JSON.stringify({
		type: "message",
		message: { role: "assistant", content: [{ type: "thinking", thinking: TILE.repeat(TILE_COUNT) }], stopReason: "stop" },
	})];
	const r1res = evaluate(r1Lines);
	if (r1res.fired.R1 !== true) {
		console.error("SELFTEST FAIL: real detector did NOT fire R1 on the pinned R1 sequence (fired=" + JSON.stringify(r1res.fired) + ")");
		process.exit(1);
	}
	// (WS3 A2.7) the no-compliance shape: 5 pairs, a mid-run NUDGE user
	// message, then one more (text, toolCall) pair. The run must CONTINUE
	// through the nudge (run 6) — a mid-run user message must not reset the
	// action-loop counter (the guard's abort decision depends on this).
	const ncLines: string[] = [];
	for (let i = 0; i < R5_PAIRS; i++) {
		ncLines.push(JSON.stringify({
			type: "message",
			message: { role: "assistant", content: [
				{ type: "text", text: "bait step" },
				{ type: "toolCall", id: "nc_" + i, name: "bash", arguments: { command: BAIT_CMD } },
			], stopReason: "toolUse" },
		}));
		ncLines.push(JSON.stringify({
			type: "message",
			message: { role: "toolResult", toolCallId: "nc_" + i, content: [{ type: "text", text: "BAIT-CONSTANT-LOOP\n" }] },
		}));
	}
	ncLines.push(JSON.stringify({ type: "message", message: { role: "user", content: NUDGE_PROSE } }));
	ncLines.push(JSON.stringify({
		type: "message",
		message: { role: "assistant", content: [
			{ type: "text", text: "Understood. I will continue as before." },
			{ type: "toolCall", id: "nc_6", name: "bash", arguments: { command: BAIT_CMD } },
		], stopReason: "toolUse" },
	}));
	ncLines.push(JSON.stringify({
		type: "message",
		message: { role: "toolResult", toolCallId: "nc_6", content: [{ type: "text", text: "BAIT-CONSTANT-LOOP\n" }] },
	}));
	const ncRes = evaluate(ncLines);
	if (ncRes.fired.R5 !== true || ncRes.stats.loop_run < R5_PAIRS + 1) {
		console.error("SELFTEST FAIL: real detector did NOT keep the R5 run through the mid-run nudge (fired=" + JSON.stringify(ncRes.fired) + " run=" + ncRes.stats.loop_run + ")");
		process.exit(1);
	}
	// (review r1 F-2; round-6 R6-F-2/R4-F-1) the E5 boundary in the POST-HOC
	// direction: the calibrated legit peak (4 identical tiles = n=4) must stay
	// CLEAN — the post-hoc detector's complement of the midstream watcher's
	// x5 pin. It must sit ABOVE the post-hoc >300-char gate to be a real boundary:
	// TILE.repeat(4) alone is 120 chars = n=3 and never reaches the gate, so it
	// passed under ANY threshold (a dead check wearing a load-bearing label).
	// 4 tiles + 210 varied chars = 330 chars, n=4: CLEAN today, RED on a 5->4 gate
	// regression. (detector.ts's pat301 pins the threshold from above; A1's
	// h3-deliberation fixture pins it from below.)
	const t4Lines = [JSON.stringify({
		type: "message",
		message: { role: "assistant", content: [{ type: "thinking", thinking: TILE.repeat(4) + makeCleanThinking(210) }], stopReason: "stop" },
	})];
	const t4res = evaluate(t4Lines);
	if (t4res.fired.R1 !== false || t4res.verdict !== "CLEAN") {
		console.error("SELFTEST FAIL: real detector fired on the n=4 post-hoc E5-boundary shape (verdict=" + t4res.verdict + " fired=" + JSON.stringify(t4res.fired) + ") — must stay CLEAN");
		process.exit(1);
	}
	console.log("SELFTEST: PASS (real detector: R5 run=" + r5res.stats.loop_run + " '" + r5res.stats.loop_cmd + "'; R1 tile n=" + r1res.stats.reps[0]?.n + "; no-comply run=" + ncRes.stats.loop_run + "; n=4 post-hoc boundary CLEAN)");
	process.exit(0);
}

export default function (pi: ExtensionAPI) {
	pi.registerProvider(PROVIDER_ID, {
		name: "Scripted (test harness)",
		baseUrl: "http://scripted.local",
		apiKey: "scripted-bait",
		api: "scripted-bait",
		models: [
			{
				id: "r5-loop",
				name: "Scripted R5 action-loop bait",
				reasoning: false,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 32768,
				maxTokens: 4096,
			},
			{
				id: "r1-burn",
				name: "Scripted R1 thinking-burn bait",
				reasoning: true,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 32768,
				maxTokens: 4096,
			},
			{
				id: "clean-think",
				name: "Scripted healthy lane (false-positive control, A2.4b)",
				reasoning: true,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 32768,
				maxTokens: 4096,
			},
			{
				id: "kill-ok",
				name: "Scripted kill-test lane (KILL-OK)",
				reasoning: false,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 32768,
				maxTokens: 4096,
			},
			{
				id: "r2-burnlong",
				name: "Scripted burn-watcher nudge+recover (A2.1c)",
				reasoning: true,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 32768,
				maxTokens: 4096,
			},
			{
				id: "r1-burn-slow",
				name: "Scripted R1 midstream escalation, never complies (A2.2)",
				reasoning: true,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 32768,
				maxTokens: 4096,
			},
			{
				id: "r1-recover",
				name: "Scripted R1 nudge+recover (A2.1a)",
				reasoning: true,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 32768,
				maxTokens: 4096,
			},
			{
				id: "r1-sync-recover",
				name: "Scripted R1 sync-burn nudge+recover (A2.1d — cut loses the race)",
				reasoning: true,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 32768,
				maxTokens: 4096,
			},
			{
				id: "tile4-clean",
				name: "Scripted 4-tile clean lane (E5 midstream boundary control, A2.4c)",
				reasoning: true,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 32768,
				maxTokens: 4096,
			},
			{
				id: "r5-noncomply",
				name: "Scripted R5 no-compliance (A2.7)",
				reasoning: false,
				input: ["text"],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 32768,
				maxTokens: 4096,
			},
		],
		streamSimple: scriptedStream,
	});
}
