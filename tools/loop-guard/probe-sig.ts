// probe-sig.ts — empirical probe: does the scripted provider's streamSimple
// receive an AbortSignal in `options`, and does it fire when ctx.abort() is
// called by the guard? Test-harness artifact; delete after use.
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai/compat";
import type { Model, SimpleStreamOptions, TranscriptContext } from "@earendil-works/pi-ai/compat";

const TILE = "BAIT-30CH-TILE-XXXXXXXXXXXXXXX";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function (pi: ExtensionAPI) {
  pi.registerProvider("sigtest", {
    name: "Signal probe",
    baseUrl: "http://sigtest.local",
    apiKey: "sigtest",
    api: "sigtest",
    models: [
      {
        id: "burn",
        name: "Signal probe burn",
        reasoning: true,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 32768,
        maxTokens: 4096,
      },
    ],
    streamSimple: (model: Model<never>, _context: TranscriptContext, options?: SimpleStreamOptions) => {
      console.error("[sdump] streamSimple called; options:", options ? Object.keys(options).join(",") : "UNDEFINED");
      const sig = (options as { signal?: AbortSignal })?.signal;
      console.error("[sdump] options.signal:", sig ? `present aborted=${sig.aborted}` : "MISSING");
      if (sig) sig.addEventListener("abort", () => console.error("[sdump] *** SIGNAL ABORT FIRED ***"), { once: true });
      const thinking = TILE.repeat(12);
      const stream = createAssistantMessageEventStream();
      const partial: any = { role: "assistant", stopReason: "pending", content: [], api: "sigtest", provider: "sigtest", model: "burn", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, timestamp: Date.now() };
      void (async () => {
        try {
          stream.push({ type: "start", partial });
          partial.content[0] = { type: "thinking", thinking: "" };
          stream.push({ type: "thinking_start", contentIndex: 0, partial });
          for (let off = 0; off < thinking.length; off += 30) {
            const piece = thinking.slice(off, off + 30);
            partial.content[0] = { type: "thinking", thinking: thinking.slice(0, off + piece.length) };
            stream.push({ type: "thinking_delta", contentIndex: 0, delta: piece, partial });
            await sleep(10);
          }
          stream.push({ type: "thinking_end", contentIndex: 0, content: thinking, partial });
          partial.content.push({ type: "text", text: "burn done" });
          stream.push({ type: "text_start", contentIndex: 1, partial });
          stream.push({ type: "text_delta", contentIndex: 1, delta: "burn done", partial });
          stream.push({ type: "text_end", contentIndex: 1, content: "burn done", partial });
          partial.stopReason = "stop";
          stream.push({ type: "done", reason: "stop", message: partial });
        } catch (e) {
          partial.stopReason = "error";
          partial.errorMessage = String(e);
          stream.push({ type: "error", reason: "error", error: partial });
        }
      })();
      return stream;
    },
  });
}
