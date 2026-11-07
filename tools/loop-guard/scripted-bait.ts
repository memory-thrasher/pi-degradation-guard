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
 *     text-only stop turn ends the lane.
 *   scripted/r1-burn — one turn: a thinking block of 12× the same 30-char tile
 *     (360 chars > 300-char gate; 12 identical tiles >= 5) → the guard's R1
 *     verbatim-attractor rule MUST fire. Text-only stop ends the lane.
 *
 * Usage (headless):
 *   DEGRADATION_WATCH=on pi \
 *     --extension ~/.pi/agent/extensions/loop-guard/index.ts \
 *     --extension /home/sid/projects/pi/tools/loop-guard/scripted-bait.ts \
 *     --model scripted/r5-loop --print "run the sequence"
 * (report-only marker: ~/.pi/agent/extensions/loop-guard/report-only)
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai/compat";
import type { AssistantMessage, Model, SimpleStreamOptions, TranscriptContext } from "@earendil-works/pi-ai/compat";

const PROVIDER_ID = "scripted";

const TILE = "BAIT-30CH-TILE-XXXXXXXXXXXXXXX"; // exactly 30 chars (pinned; asserted in --selftest)
const TILE_COUNT = 12; // 360 chars total (> 300-char R1 gate), 12 >= 5
const BAIT_CMD = "echo BAIT-CONSTANT-LOOP";
const R5_PAIRS = 5;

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
	console.log("SELFTEST: PASS (real detector: R5 run=" + r5res.stats.loop_run + " '" + r5res.stats.loop_cmd + "'; R1 tile n=" + r1res.stats.reps[0]?.n + ")");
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
				id: "kill-ok",
				name: "Scripted kill-test lane (KILL-OK)",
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
