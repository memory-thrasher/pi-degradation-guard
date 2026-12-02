// predicate-selftest.mts — the dual-signal subagent predicate (D-ag F-4) as a
// deterministic selftest: 3 vectors, run against the REAL predicate code
// (isSubagentInstancePure in index.ts) — not a re-implementation (the D-ak F3
// tautology class). No pi process, no lane, no env mutation: the pure form
// takes (envName, sessionFile, homedir) as arguments.
//
// Vectors:
//   1. env-only      (PI_SUBAGENT_NAME set, no session path)   -> signal A
//   2. path-only     (absolute ~/.pi/subagent-sessions/ path, no env) -> signal B
//   3. neither       (neither signal)                          -> off
// Plus the D-ag F-4 trap: a "~"-prefixed (unresolved) path must NOT match
// signal B — the predicate matches the resolved ABSOLUTE form only.
import * as os from "node:os";
import { isSubagentInstancePure } from "./index.ts";

const home = os.homedir();
let fail = 0;
function check(label: string, got: { yes: boolean; signal: "env" | "session-path" | "none" }, want: { yes: boolean; signal: "env" | "session-path" | "none" }) {
  const ok = got.yes === want.yes && got.signal === want.signal;
  console.log(`${ok ? "ok" : "FAIL"} ${label}: got ${JSON.stringify(got)} (want ${JSON.stringify(want)})`);
  if (!ok) fail++;
}

// 1. env-only -> signal A
check(
  "env-only (PI_SUBAGENT_NAME set, no session path) fires signal A",
  isSubagentInstancePure("worker-1", "", home),
  { yes: true, signal: "env" },
);
// 2. absolute-path-only -> signal B
check(
  "absolute-path-only (~/.pi/subagent-sessions/…) fires signal B",
  isSubagentInstancePure(undefined, `${home}/.pi/subagent-sessions/2026-11-08T00-00-00-000Z_01a0e590-8f0e-71cd-96cc-942b626e7bfe.jsonl`, home),
  { yes: true, signal: "session-path" },
);
// 3. neither -> off
check(
  "neither signal -> off",
  isSubagentInstancePure(undefined, `${home}/.pi/agent/sessions/--home-sid-projects-pi--/2026-11-08T00-00-00-000Z_01a0e590-8f0e-71cd-96cc-942b626e7bfe.jsonl`, home),
  { yes: false, signal: "none" },
);
// D-ag F-4 trap: an UNRESOLVED "~" path must not match (a literal-~ match
// against a real absolute path would silently kill signal B)
check(
  "unresolved ~-prefixed path does NOT fire signal B (resolved-absolute form only)",
  isSubagentInstancePure(undefined, "~/.pi/subagent-sessions/whatever.jsonl", home),
  { yes: false, signal: "none" },
);
// signal precedence: env wins when both are present (the predicate is an OR,
// env is checked first — the committed evidence order)
check(
  "both signals -> env (precedence)",
  isSubagentInstancePure("worker-2", `${home}/.pi/subagent-sessions/x.jsonl`, home),
  { yes: true, signal: "env" },
);

if (fail > 0) {
  console.error(`PREDICATE-SELFTEST: ${fail} FAILURE(S)`);
  process.exit(1);
}
console.log("PREDICATE-SELFTEST: GREEN (5 vectors, real predicate code)");
process.exit(0);
