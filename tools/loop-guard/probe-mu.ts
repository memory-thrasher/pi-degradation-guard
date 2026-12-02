// probe-mu.ts — debug probe: dump the shape of message_update events (and
// message_start) as delivered to extensions in THIS pi version. Test-harness
// artifact; not shipped.
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.on("message_start", (e: any) => {
    console.error("[probe-mu] message_start keys:", e ? Object.keys(e) : null);
    console.error("[probe-mu]   e.message keys:", e?.message ? Object.keys(e.message) : null);
    console.error("[probe-mu]   e.message.role:", e?.message?.role, "content type:", typeof e?.message?.content, Array.isArray(e?.message?.content) ? "array" : "");
  });
  let n = 0;
  pi.on("message_update", (e: any) => {
    n++;
    if (n <= 2 || n % 25 === 0) {
      const m = e?.message ?? null;
      console.error(`[probe-mu] message_update #${n} e-keys=${e ? Object.keys(e) : null}`);
      console.error(`[probe-mu]   m.role=${m?.role} content-type=${typeof m?.content} is-array=${Array.isArray(m?.content)}`);
      if (Array.isArray(m?.content)) {
        console.error("[probe-mu]   content[0]:", JSON.stringify(m.content[0])?.slice(0, 200));
        console.error("[probe-mu]   content kinds:", m.content.map((x: any) => x?.type).join(","));
      } else if (typeof m?.content === "string") {
        console.error("[probe-mu]   content(str):", m.content.slice(0, 120));
      }
      if (m && !Array.isArray(m?.content) && typeof m?.content !== "string") {
        console.error("[probe-mu]   m full (first 400):", JSON.stringify(m).slice(0, 400));
      }
    }
  });
}
