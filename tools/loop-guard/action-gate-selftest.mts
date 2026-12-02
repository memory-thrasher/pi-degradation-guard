// action-gate-selftest.mts — the exported pure ACTION GATE (review r1 F-1)
// as a deterministic selftest: the "fail open and loudly / no re-arm"
// property has NO lane shape that can exercise it (the abort ends the run;
// nothing in a scripted lane starts a new turn on the session), so these
// vectors against the REAL predicate code (canActPure in index.ts) ARE the
// test — the same pattern as predicate-selftest.mts (isSubagentInstancePure)
// and decision-selftest.mts (decide).
//
// Vectors (all against the real predicate):
//   1. baseline: acting + per-turn fire, nothing pending        -> ACT
//   2. fail-open: the session was aborted earlier               -> NO ACT
//   3. a cut is already pending (midstream/boundary in flight)  -> NO ACT
//   4. already acted this turn (the aborted message's own turn_end) -> NO ACT
//   5. report-only mode                                          -> NO ACT
//   6. no per-turn fire (session-level residue only)             -> NO ACT
// Plus the WIRING pin: both guard sites in index.ts (the midstream watcher's
// early return and the turn_end canAct) must route through canActPure — a
// handler that stops calling it is a regression the vectors cannot see.
import * as fs from "node:fs";
import { canActPure } from "./index.ts";

let fail = 0;
function check(label: string, got: boolean, want: boolean) {
  const ok = got === want;
  console.log(`${ok ? "ok" : "FAIL"} ${label}: got ${got} (want ${want})`);
  if (!ok) fail++;
}

const base = {
  mode: "acting" as const,
  perTurnAny: true,
  pendingAction: false,
  actedThisTurn: false,
  failOpen: false,
};

check("baseline: acting + per-turn fire -> act", canActPure({ ...base }), true);
check(
  "fail-open: aborted earlier -> NO act (no re-arm)",
  canActPure({ ...base, failOpen: true }),
  false,
);
check(
  "cut already pending -> NO second action",
  canActPure({ ...base, pendingAction: true }),
  false,
);
check(
  "already acted this turn (aborted message's own turn_end) -> NO double action",
  canActPure({ ...base, actedThisTurn: true }),
  false,
);
check(
  "report-only mode -> NO act",
  canActPure({ ...base, mode: "report-only" }),
  false,
);
check(
  "no per-turn fire (residue only) -> NO act",
  canActPure({ ...base, perTurnAny: false }),
  false,
);

// wiring pin: definition + midstream-watcher site + turn_end site
const src = fs.readFileSync(new URL("./index.ts", import.meta.url), "utf8");
const sites = (src.match(/canActPure\(/g) || []).length;
const wiringOk = sites >= 3;
console.log(
  `${wiringOk ? "ok" : "FAIL"} wiring: ${sites} canActPure sites in index.ts (want >= 3: definition + midstream watcher + turn_end)`,
);
if (!wiringOk) fail++;

if (fail > 0) {
  console.error(`ACTION-GATE-SELFTEST: ${fail} FAILURE(S)`);
  process.exit(1);
}
console.log("ACTION-GATE-SELFTEST: GREEN (6 vectors + wiring pin, real predicate code)");
process.exit(0);
