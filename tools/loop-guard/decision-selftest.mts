// decision-selftest.mts — DETERMINISTIC selftest for the §3.4 decision rule.
//
// D-aj F2 (WS2 review round 1, R6/Qwen): scanNudgeProse/decide had ZERO
// executable tests — the load-bearing branches (prose-in-window → abort;
// recurrence<0 → abort; the distance math; the re-nudge-after-window case;
// the JSON-escape assumption about how the nudge prose appears in the
// session file) were never exercised, and no committed artifact ever shows
// `would: abort`.
//
// The real pi storage form (verified in the E1/E2 sessions): a nudge user
// message lands as
//   {"role":"user","content":[{"type":"text","text":"<prose>"}]}
// so the prose appears in the file in JSON-escaped inner form — exactly
// the needle scanNudgeProse builds (JSON.stringify(prompt).slice(1,-1)).
// Vector 6 pins that assumption for quote-containing prose.
//
// No model, no network, no live session: temp files only.
// Usage: node decision-selftest.mts   (exit 0 = all vectors hold)
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { scanNudgeProse, decide, CHARS_PER_TOKEN } from "./index.ts";

let failures = 0;
function ok(cond: boolean, label: string): void {
  if (cond) console.log("ok    " + label);
  else { console.log("FAIL  " + label); failures++; }
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lg-decision-"));
function tmpfile(name: string): string {
  const p = path.join(dir, name);
  fs.writeFileSync(p, "");
  return p;
}
function userLine(prose: string): string {
  // the EXACT form pi writes (verified in the E1/E2 sessions)
  return JSON.stringify({ type: "message", message: { role: "user", content: [{ type: "text", text: prose }] } }) + "\n";
}
function fillerLine(n: number): string {
  return JSON.stringify({ type: "message", message: { role: "assistant", content: [{ type: "text", text: "filler-block-" + n }] } }) + "\n";
}

const PROMPT = "You seem to be caught in a loop. Reassess your task and methodology to pursue it directly.";
const NEEDLE = JSON.stringify(PROMPT).slice(1, -1);

// ---- vector 1: absent → nudge ------------------------------------------
{
  const f = tmpfile("absent.jsonl");
  fs.appendFileSync(f, userLine("please run the tests") + fillerLine(1));
  const scan = scanNudgeProse(f, PROMPT, 20000);
  ok(scan.found === false && scan.distance === -1, "V1 absent: scan={found:false,distance:-1}");
  const d = decide({ recurrence: 20000 }, scan);
  ok(d.would === "nudge", "V1 absent: decide → nudge");
}

// ---- vector 2: present in window → abort (fail open) ---------------------
{
  const f = tmpfile("present.jsonl");
  fs.appendFileSync(f, userLine(PROMPT));
  const scan = scanNudgeProse(f, PROMPT, 20000);
  ok(scan.found === true && scan.distance >= 0, "V2 in-window: scan found=true, distance=" + scan.distance);
  const d = decide({ recurrence: 20000 }, scan);
  ok(d.would === "abort" && /fail open/.test(d.reason), "V2 in-window: decide → abort (fail open, no second nudge)");
}

// ---- vector 3: distance math (exact, deterministic) ----------------------
{
  const f = tmpfile("distance.jsonl");
  const tail = userLine("after the nudge, the model wrote this much");
  const body = userLine(PROMPT) + tail;
  fs.appendFileSync(f, body);
  const size = fs.statSync(f).size;
  const idx = body.lastIndexOf(NEEDLE);
  const charsSince = size - idx - NEEDLE.length;
  const scan = scanNudgeProse(f, PROMPT, 20000);
  const want = Math.max(0, Math.round(charsSince / CHARS_PER_TOKEN));
  ok(scan.found === true, "V3 distance: found");
  ok(scan.distance === want, `V3 distance: exact math (distance=${scan.distance}, want=${want}; charsSince=${charsSince})`);
}

// ---- vector 4: recurrence < 0 → abort regardless of the scan ------------
{
  const d = decide({ recurrence: -1 }, { found: false, distance: -1 });
  ok(d.would === "abort" && /no nudge/.test(d.reason), "V4 recurrence<0: decide → abort (no nudge at all)");
}

// ---- vector 5: window expired → re-nudge allowed --------------------------
{
  // windowChars = max(recurrence,0)*4*2 + 16384. recurrence=100 → 17184.
  // Put > 17184 chars AFTER the prose: lastIndexOf must miss it.
  const f = tmpfile("expired.jsonl");
  const proseLine = userLine(PROMPT);
  let tail = "";
  while (tail.length < 18000) tail += fillerLine(tail.length);
  fs.appendFileSync(f, proseLine + tail);
  const scan = scanNudgeProse(f, PROMPT, 100);
  ok(scan.found === false, "V5 window-expired: prose outside the window → not found (re-nudge allowed)");
  const d = decide({ recurrence: 100 }, scan);
  ok(d.would === "nudge", "V5 window-expired: decide → nudge (a degeneration > N tokens after the last nudge)");
}

// ---- vector 6: the escape assumption (quote-containing prose) ------------
{
  const quoted = `He said "loop" twice.`;
  const f = tmpfile("escaped.jsonl");
  fs.appendFileSync(f, userLine(quoted) + fillerLine(9));
  // the file contains `He said \"loop\" twice.` (escaped); the needle must be
  // the SAME escaped inner form or the scan misses the nudge forever
  const fileText = fs.readFileSync(f, "utf8");
  const needleQuoted = JSON.stringify(quoted).slice(1, -1);
  ok(fileText.includes(needleQuoted), "V6 escaped-prose: stored form == needle form (the assumption under test)");
  const scan = scanNudgeProse(f, quoted, 20000);
  ok(scan.found === true, "V6 escaped-prose: scan found the escaped-in-file nudge prose");
}

// ---- vector 7: null session file → fail-open to nudge ---------------------
{
  const scan = scanNudgeProse(null, PROMPT, 20000);
  ok(scan.found === false && scan.distance === -1, "V7 null-file: fail-open (nudge, not abort — safe direction for a rate limiter)");
}

fs.rmSync(dir, { recursive: true, force: true });
if (failures) { console.log(`DECISION-SELFTEST: ${failures} FAILURE(S)`); process.exit(1); }
console.log("DECISION-SELFTEST: GREEN (7 vectors)");
process.exit(0);
