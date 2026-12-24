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
import loopGuard, { canActPure } from "./index.ts";
import * as os from "node:os";
import * as path from "node:path";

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

// ---------- scope-cache cadence (round 3, R6 F-1 / R4 F-3) ----------
// The watcher's scope is computed ONCE PER MESSAGE and cached in mid.gen.
// The round-2 fix added the fields to the declaration and the message_start
// reset but DROPPED them in the per-slice reassignment
// (`mid = { thinking, thinkingText, text, tool, cut: mid.cut }`) — mid.gen
// was undefined after the first slice, so the scope was recomputed on EVERY
// delivery slice (readFileSync + JSON.parse + marker existsSync — the hot
// path of a runaway thinking stream, the class this guard targets).
//
// Method (counting technique proven in the audit worktree): drive the
// REGISTERED message_start + message_update handlers through a fake pi and
// count JSON.parse of the exact config bytes (index.ts's readConfigFile),
// asserting the config is parsed EXACTLY ONCE across two slices of one
// message. Content: varied thinking, no repeated 30-char tile (peaks at the
// banked 4× E5 boundary, below the x5 rule), below the burn threshold → no
// rule fires → zero writes (no log line, no state record, no signal —
// hermetic). The reassignment site is only reached on the ACTING path
// (scope on + mode acting), so the vector pins DEGRADATION_WATCH=on /
// LOOP_GUARD_REPORT_ONLY=0 for its duration (env is read at call time and
// env beats config — a26a — so this is deterministic regardless of the
// owner's live config state) and restores both afterwards.
{
  const cfgPath = path.join(os.homedir(), ".pi", "agent", "extensions", "loop-guard", "config.json");
  const cfgRaw = fs.readFileSync(cfgPath, "utf8");
  let cfgParses = 0;
  const OrigParse = JSON.parse;
  (JSON as any).parse = function (s: any, ...rest: any[]) {
    if (typeof s === "string" && s === cfgRaw) cfgParses++;
    return OrigParse.call(JSON, s, ...rest);
  };
  const saveWatch = process.env.DEGRADATION_WATCH;
  const saveRO = process.env.LOOP_GUARD_REPORT_ONLY;
  process.env.DEGRADATION_WATCH = "on";
  process.env.LOOP_GUARD_REPORT_ONLY = "0";
  try {
    const handlers: Record<string, any> = {};
    loopGuard(
      {
        on: (n: string, f: any) => {
          handlers[n] = f;
        },
        sendUserMessage: () => {},
        registerCommand: () => {},
      },
      {},
    );
    const ctx = {
      sessionManager: {
        getSessionFile: () => "/tmp/lg-selftest-void.jsonl",
        getSessionId: () => "lg-selftest-void",
      },
    };
    const varied = (n: number) => {
      let s = "";
      let i = 0;
      while (s.length < n) {
        s += String.fromCharCode(97 + (i % 26)) + "q";
        i++;
      }
      return s.slice(0, n);
    };
    handlers.message_start({}, ctx);
    handlers.message_update(
      { message: { role: "assistant", content: [{ type: "thinking", thinking: varied(100) }] } },
      ctx,
    );
    const after1 = cfgParses;
    handlers.message_update(
      { message: { role: "assistant", content: [{ type: "thinking", thinking: varied(200) }] } },
      ctx,
    );
    const after2 = cfgParses;
    (JSON as any).parse = OrigParse;
    check("scope-cache control: config parsed on slice 1 (gate reached; 0 = probe void)", after1 === 1, true);
    check("scope-cache: 2nd slice adds no reparse (once per message, not per delivery slice)", after2 === after1, true);
  } finally {
    (JSON as any).parse = OrigParse;
    if (saveWatch === undefined) delete process.env.DEGRADATION_WATCH;
    else process.env.DEGRADATION_WATCH = saveWatch;
    if (saveRO === undefined) delete process.env.LOOP_GUARD_REPORT_ONLY;
    else process.env.LOOP_GUARD_REPORT_ONLY = saveRO;
  }
}

// wiring pin: definition + midstream-watcher site + turn_end site
const src = fs.readFileSync(new URL("./index.ts", import.meta.url), "utf8");
const sites = (src.match(/canActPure\(/g) || []).length;
const wiringOk = sites >= 3;
console.log(
  `${wiringOk ? "ok" : "FAIL"} wiring: ${sites} canActPure sites in index.ts (want >= 3: definition + midstream watcher + turn_end)`,
);
if (!wiringOk) fail++;

// R6-F1 wiring pin (round 5; hardened round 6 R4-F2): pin the turn_end update()
// CALL SITE to the exact 3-argument post-hoc form, not a token count. Counting
// `cfg.burn_chars` occurrences is blind to a re-thread via the other spellings
// this file uses (mid.burnChars, scopeCfg.burn_chars) AND to a destructured alias
// (const { burn_chars: x } = cfg; update(..., x)) AND false-REDs if the dead
// BURN_MIDSTREAM_CHARS constant is deleted (a counted site lived in its comment).
// This regex matches the 3-arg call (detState, message, toolResults); ANY 4th
// argument (any spelling, any alias) breaks the match -> RED, while unrelated
// edits (deleting the unused legacy constant, which lives outside the call) leave
// it GREEN. (A burn-substring check inside the call was rejected first: it misses
// the destructured alias R4-F2 demonstrated.)
const updateCall3Arg =
  /update\(\s*detState,\s*e\?\.message\s*\?\?\s*null,\s*Array\.isArray\(e\?\.toolResults\)\s*\?\s*e\.toolResults\s*:\s*\[\],\s*\)/;
const burnWiringOk = updateCall3Arg.test(src);
console.log(
  `${burnWiringOk ? "ok" : "FAIL"} wiring: turn_end update() is the exact 3-arg post-hoc form (any re-threaded 4th argument, any spelling or alias, breaks this match)`,
);
if (!burnWiringOk) fail++;

if (fail > 0) {
  console.error(`ACTION-GATE-SELFTEST: ${fail} FAILURE(S)`);
  process.exit(1);
}
console.log("ACTION-GATE-SELFTEST: GREEN (6 predicate vectors + scope-cache cadence pin + wiring pin, real predicate code)");
process.exit(0);
