// loop-guard — in-harness degradation guard.
// Wave 2 (WS2): REPORT-ONLY WIRING. Wave 3 (WS3): ACTION PATH (nudge/abort).
// Plan of record: ~/projects/pi/plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md (v1.13.15)
//
// What this wave does: config (3 keys + env overrides + /degradation command),
// per-instance scope self-detection (dual-signal predicate, D-ae/D-ag),
// turn_end handler driving the PURE incremental detector (detector.ts,
// plan §3.3 — O(1) per turn, never a whole-session re-evaluation), the §3.4
// decision rule, logging (§3.5), and fail-open guards.
//
// WS3 action path (plan §3.4, owner-directed D-x/D-z; mechanics live-verified
// E16/E17, cut-trigger safety E15): on a PER-TURN degeneration (R1∨R2∨R4∨R5 —
// R3 never action-triggers, including the guard's own aborted turns): derive
// the decision by scanning the session file for an EXACT copy of the
// configured nudge prose in the last `recurrence` tokens (no stored budget),
// CUT (ctx.abort() — mid-stream for the thinking class per the §3.3 triggers,
// boundary for R5), and — if no nudge is in the window — send the prose from
// the agent_settled handler of the aborted run (E17: the turn_end-boundary
// send is silently dropped; the settled send is the verified hinge). A nudge
// in the window → abort + "fail open and loudly" (no further action on the
// session). The cumulative stateResult verdict is the SESSION-level record;
// the action trigger is the PER-TURN delta (a run that already degenerated
// must not re-fire on every later turn — no self-amplification).
//
// Test hooks (NOT product config values):
//   LOOP_GUARD_REPORT_ONLY=1  — report-only stage: log + signal, zero actions.
//                                ("0" forces acting — the A2 lanes act while
//                                the owner's marker file stays in place.
//                                Accepted aliases: 1/on/true and 0/off/false.)
//   LOOP_GUARD_SIGNAL=<path>  — where the run-local signal block is written
//                                (default: the §3.5 shared path). Test hook:
//                                the A2 oracle points it at its own tree so a
//                                worktree run never touches main-repo state.
//   LOOP_GUARD_SELF_BREAK=1   — A1.4 kill-test: the detector "build" is broken;
//                                the handler must log the error and pass through.
// Both also accept a marker file next to this extension (<extdir>/report-only,
// <extdir>/self-break) because SPAWNED SUBAGENT LANES DO NOT INHERIT THE
// SPAWNING SESSION'S ENV (empirical: tools/loop-guard/probe/e-lane/
// env-full-dump.txt, 2026-11-07 — the lane env carries a different
// HERDR_PANE_ID and lacks the spawner's PI_JAIL; it is the multiplexer pane
// env plus the spawner's fixed prefix). The env var is the primary channel
// (headless runs, owner launches); the marker covers the live fleet stage.
//
// Fail-open invariant: every handler body is try/catch; an internal error
// logs an `event: "error"` line and passes through. The guard must never
// crash or slow a healthy lane. Out-of-scope instances log NOTHING (A2.5:
// "the main interactive session shows the guard off (no load/action lines)").

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { initialDetState, mostCommonTile, stateResult, update, type DetState } from "./detector.ts";

// The extension dir is plan-pinned (~/.pi/agent/extensions/loop-guard) and
// this file is loaded through a symlink from that dir (D-ab record-of-truth
// pattern, as detector.ts): anchor the paths here, not to the load path.
const EXT_DIR = path.join(os.homedir(), ".pi", "agent", "extensions", "loop-guard");
const CONFIG_PATH = path.join(EXT_DIR, "config.json");
const LOG_PATH = path.join(EXT_DIR, "loop-guard.log");
const REPORT_ONLY_MARKER = path.join(EXT_DIR, "report-only");
const SELF_BREAK_MARKER = path.join(EXT_DIR, "self-break");
// §3.5 — last-action block, same convention as the existing watch-gemma-signal.txt.
// Test-hook override (LOOP_GUARD_SIGNAL) so an A2 oracle run from a review
// worktree writes its signal inside its own tree (worktree-target safety,
// D-af F-1 class: an oracle must test the tree it lives in).
const SIGNAL_PATH =
  process.env.LOOP_GUARD_SIGNAL || "/home/sid/projects/pi/tools/k2-loop-test/loop-guard-signal.txt";
// §3.4 — append-only POST-MORTEM action record ({ts, watch, rules, action,
// nudge_distance_tokens, reason}) — never consulted for decisions (D-p pin).
// Test-hook override (LOOP_GUARD_STATE) next to LOOP_GUARD_SIGNAL: an A2
// oracle run from a review worktree appends its records to its OWN tree,
// not the owner's live extension dir (worktree-target safety, same class).
const STATE_PATH =
  process.env.LOOP_GUARD_STATE || path.join(EXT_DIR, "loop-guard-state.json");

// (WS3 §3.3, E15-safe) mid-stream cut triggers, both measured on the
// in-flight assistant message: the clean-lane corpus (e8a0bdcc, 136 turns)
// peaked at 3,265 thinking chars (0 turns > 4000) and 4× tile repeats
// (0 blocks at 5×) — the triggers sit above the legit peaks.
// FIX A (2026-12-11): BURN_MIDSTREAM_CHARS now config-driven (degradation_burn_chars, default 24576).
const BURN_MIDSTREAM_CHARS = 24576; // legacy; overridden by cfg.burn_chars per turn
const R1_TILE_MIDSTREAM = 5;

// Token approximation for the derived-state window (README documents it): the
// window is a rate limit, not a security boundary; 4 chars/token with a 2x
// scan margin is well inside the prose's own false-positive remoteness.
export const CHARS_PER_TOKEN = 4;

const DEFAULTS = {
  degradation_watch: "on", // built-in default (owner's D-c yes)
  degradation_nudge_recurrence: 20000,
  degradation_nudge_prompt:
    "You seem to be caught in a loop. Reassess your task and methodology to pursue it directly.",
  degradation_burn_chars: 24576, // ~6.3K tokens; just under medium budget's ~31K-char forced close
};

type WatchValue = "on" | "subagents" | "off";

interface Cfg {
  watch: WatchValue;
  recurrence: number;
  prompt: string;
  burn_chars: number;
}

// ---------- config: 3 keys, precedence runtime > env > file > default ----------
// The file is re-read on EVERY turn_end evaluation (D-l pin — no cached
// config), so an edit applies from the session's NEXT turn with no reload.

interface KeySpec {
  key: keyof typeof DEFAULTS;
  env: string;
  runtime: "watch" | "recurrence" | "prompt" | "burn_chars";
}
const KEYS: KeySpec[] = [
  { key: "degradation_watch", env: "DEGRADATION_WATCH", runtime: "watch" },
  { key: "degradation_nudge_recurrence", env: "DEGRADATION_NUDGE_RECURRENCE", runtime: "recurrence" },
  { key: "degradation_nudge_prompt", env: "DEGRADATION_NUDGE_PROMPT", runtime: "prompt" },
  { key: "degradation_burn_chars", env: "DEGRADATION_BURN_CHARS", runtime: "burn_chars" },
];

let runtimeOverrides: Partial<Record<"watch" | "recurrence" | "prompt" | "burn_chars", unknown>> = {};

function readConfigFile(): Record<string, unknown> {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

// Owner fix 2026-12-23 (round-3 R5 F-1): `/degradation ... persist` used to
// mutate the in-memory config object and never write it back, so the
// "persisted to config.json" confirmation was a lie — only the current process
// got the override. Write the full object back in the same 2-space, no-trailing-
// newline format the live config and the A2.6a swap use.
function writeConfigFile(file: Record<string, unknown>): void {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(file, null, 2));
}

function parseValue(spec: KeySpec, raw: unknown): { value: unknown; error: string | null } {
  if (spec.runtime === "watch") {
    const v = String(raw ?? "");
    if (v === "on" || v === "subagents" || v === "off") return { value: v, error: null };
    return { value: "off", error: `invalid degradation_watch ${JSON.stringify(v)} (want on|subagents|off) -> fail-open: off` };
  }
  if (spec.runtime === "recurrence") {
    // Round-5 R4 F-3: reject null/empty/blank/non-integer BEFORE Number() —
    // Number(null)===0 and Number("")===0 would silently coerce a malformed
    // config to recurrence 0 (a ~4K-token scan window instead of the default
    // 20000), making scanNudgeProse report absent and decide() re-nudge where
    // §3.4 / the no-self-amplification invariant require abort. Mirror the
    // burn_chars guard; allow a leading minus (recurrence<0 = no-nudge mode).
    const rs = String(raw ?? "").trim();
    if (!/^-?\d+$/.test(rs)) {
      return {
        value: DEFAULTS.degradation_nudge_recurrence,
        error: `invalid degradation_nudge_recurrence ${JSON.stringify(raw)} -> fail-open: default`,
      };
    }
    const n = Number(rs);
    if (Number.isFinite(n)) return { value: n, error: null };
    return {
      value: DEFAULTS.degradation_nudge_recurrence,
      error: `invalid degradation_nudge_recurrence ${JSON.stringify(raw)} -> fail-open: default`,
    };
  }
  if (spec.runtime === "burn_chars") {
    // Round-4 R4 F-3: reject null/empty/blank/non-digit BEFORE Number() —
    // Number(null)===0 and Number("")===0 pass isFinite&&>=0 and would fail
    // open to the most dangerous threshold (0 → R4 fires on every >30-char
    // thinking message). Only a non-negative integer is accepted; anything
    // else fails open to the default.
    const bs = String(raw ?? "").trim();
    if (!/^\d+$/.test(bs)) {
      return {
        value: DEFAULTS.degradation_burn_chars,
        error: `invalid degradation_burn_chars ${JSON.stringify(raw)} -> fail-open: default`,
      };
    }
    const n = Number(bs);
    if (Number.isFinite(n) && n >= 0) return { value: n, error: null };
    return {
      value: DEFAULTS.degradation_burn_chars,
      error: `invalid degradation_burn_chars ${JSON.stringify(raw)} -> fail-open: default`,
    };
  }
  const s = String(raw ?? "").trim();
  if (s.length > 0) return { value: s, error: null };
  return { value: DEFAULTS.degradation_nudge_prompt, error: `empty degradation_nudge_prompt -> fail-open: default prose` };
}

function effectiveCfg(): { cfg: Cfg; sources: Record<string, string>; errors: string[] } {
  const file = readConfigFile();
  const sources: Record<string, string> = {};
  const errors: string[] = [];
  const out: Record<string, unknown> = {};
  for (const spec of KEYS) {
    if (runtimeOverrides[spec.runtime] !== undefined) {
      const p = parseValue(spec, runtimeOverrides[spec.runtime]);
      out[spec.key] = p.value;
      sources[spec.key] = "runtime";
      if (p.error) errors.push(p.error);
    } else if (process.env[spec.env] !== undefined && process.env[spec.env] !== "") {
      const p = parseValue(spec, process.env[spec.env]);
      out[spec.key] = p.value;
      sources[spec.key] = "env";
      if (p.error) errors.push(p.error);
    } else if (file[spec.key] !== undefined) {
      const p = parseValue(spec, file[spec.key]);
      out[spec.key] = p.value;
      sources[spec.key] = "file";
      if (p.error) errors.push(p.error);
    } else {
      out[spec.key] = DEFAULTS[spec.key];
      sources[spec.key] = "default";
    }
  }
  return {
    cfg: { watch: out.degradation_watch as WatchValue, recurrence: out.degradation_nudge_recurrence as number, prompt: out.degradation_nudge_prompt as string, burn_chars: out.degradation_burn_chars as number },
    sources,
    errors,
  };
}

// ---------- scope: per-instance self-detection (dual signal, D-ae/D-ag) ----------

// (D-ag F-4) exported pure form — the predicate's 3-vector selftest runs
// THIS code (env-only / absolute-path-only / neither), not a re-implementation.
export function isSubagentInstancePure(
  envName: string | undefined,
  sessionFile: string | undefined,
  homedir: string,
): { yes: boolean; signal: "env" | "session-path" | "none" } {
  if (envName) return { yes: true, signal: "env" };
  // Signal B — the resolved ABSOLUTE form (D-ag F-4): a literal "~" match
  // against a real (absolute) session path would silently kill this signal.
  const sp = sessionFile ?? "";
  const prefix = path.join(homedir, ".pi", "subagent-sessions") + path.sep;
  if (sp.startsWith(prefix)) return { yes: true, signal: "session-path" };
  return { yes: false, signal: "none" };
}

function isSubagentInstance(): { yes: boolean; signal: "env" | "session-path" | "none" } {
  return isSubagentInstancePure(process.env.PI_SUBAGENT_NAME, process.env.PI_SESSION_FILE ?? process.env.PI_SESSION, os.homedir());
}

function safeExists(p: string): boolean {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

function reportOnlyHook(): boolean {
  // (D-ar) explicit env override beats the marker: "1"=force report-only,
  // "0"=force acting (the A2 test scope acts while the owner's marker file
  // stays in place until the flip), unset = marker decides (WS2 behavior).
  const env = process.env.LOOP_GUARD_REPORT_ONLY;
  if (env === "1" || env === "on" || env === "true") return true;
  if (env === "0" || env === "off" || env === "false") return false;
  // (review r1, below-bar note) the aliases are documented above; the lanes
  // and the runbook use only "1"/"0".
  return safeExists(REPORT_ONLY_MARKER);
}
function selfBreak(): boolean {
  return process.env.LOOP_GUARD_SELF_BREAK === "1" || safeExists(SELF_BREAK_MARKER);
}

function scopeFor(cfg: Cfg, hook: boolean): { on: boolean; mode: "report-only" | "acting"; reason: string } {
  const sub = isSubagentInstance();
  if (hook) return { on: true, mode: "report-only", reason: `report-only hook (watch=${cfg.watch}${sub.yes ? ", subagent via " + sub.signal : ""})` };
  if (cfg.watch === "on") return { on: true, mode: "acting", reason: "watch=on" };
  if (cfg.watch === "subagents") {
    return sub.yes
      ? { on: true, mode: "acting", reason: `watch=subagents, subagent instance (signal: ${sub.signal})` }
      : { on: false, mode: "acting", reason: "watch=subagents, not a subagent instance" };
  }
  return { on: false, mode: "acting", reason: "watch=off" };
}

// ---------- logging (§3.5) ----------

function appendLog(line: Record<string, unknown>): void {
  try {
    fs.appendFileSync(LOG_PATH, JSON.stringify(line) + "\n");
  } catch {
    // last resort: the log write itself failed; nothing else to do (fail-open)
  }
}

function baseLine(session: string, piVersion: string, watch: WatchValue, recurrence: number): Record<string, unknown> {
  return {
    ts: new Date().toISOString(),
    pi_version: piVersion,
    watch,
    session,
    event: "",
    verdict: null,
    rules: {},
    stats: {},
    action: "none",
    nudge_distance_tokens: -1,
    // (WS3 A2.6) the effective recurrence rides on every line — the
    // DEGRADATION_NUDGE_RECURRENCE override is visible in the log
    recurrence,
    detail: "",
  };
}

// §3.4 — append-only post-mortem action record; NEVER consulted for decisions
function appendPostMortem(rec: Record<string, unknown>): void {
  try {
    fs.appendFileSync(STATE_PATH, JSON.stringify(rec) + "\n");
  } catch {
    /* best-effort; the log line is the record */
  }
}

// pi_version: env override, else the package.json nearest the pi entry point,
// else "unknown". Computed once per process.
let cachedPiVersion: string | null = null;
function piVersion(): string {
  if (cachedPiVersion !== null) return cachedPiVersion;
  cachedPiVersion = "unknown";
  try {
    if (process.env.PI_VERSION) {
      cachedPiVersion = process.env.PI_VERSION;
      return cachedPiVersion;
    }
    if (process.argv[1]) {
      let dir = path.dirname(fs.realpathSync(process.argv[1]));
      for (let i = 0; i < 8 && dir.length > 1; i++) {
        const pj = path.join(dir, "package.json");
        try {
          const pkg = JSON.parse(fs.readFileSync(pj, "utf8"));
          if (pkg.name === "@earendil-works/pi-coding-agent" && typeof pkg.version === "string") {
            cachedPiVersion = pkg.version;
            return cachedPiVersion;
          }
        } catch {
          /* keep walking */
        }
        dir = path.dirname(dir);
      }
    }
  } catch {
    /* unknown */
  }
  return cachedPiVersion;
}

function sessionLabel(ctx: any): string {
  try {
    const id = ctx?.sessionManager?.getSessionId?.();
    const file = ctx?.sessionManager?.getSessionFile?.();
    if (id && file) return `${id}@${path.basename(file)}`;
    if (id) return String(id);
    if (file) return path.basename(file);
  } catch {
    /* fall through */
  }
  return process.env.PI_SESSION_ID ?? "unknown-session";
}

// ---------- derived state (plan §3.4): scan the last N tokens of the session
// history for an EXACT copy of the currently-configured nudge prose ----------
// The conversation history is the state — no stored nudge budget. The session
// file is the source of truth (survives resume; the live view could miss
// pre-existing history). The nudge appears in history as a user message, so
// its prose is present in the file in JSON-escaped form (JSON.stringify of the
// prose, inner form). Token distances are approximate (CHARS_PER_TOKEN).
//
// QUOTE-POISONING FIX (2026-12-11, owner-approved): the scan counts ONLY
// occurrences inside USER-role messages — the delivery channel of a guard
// nudge (sendUserMessage, the verified E17 path). A blind substring search
// also matched the prose wherever it was QUOTED: assistant thinking/text,
// toolCall arguments, toolResult output, and compaction summaries all carry
// it once anyone discusses the guard (observed 2026-12-11: 18 occurrences in
// one session, all from investigating the guard's own false positives, zero
// nudges ever sent — the quotes made the guard believe a nudge was already
// in-window, so an R4 fire aborted WITHOUT a nudge instead of nudging).
// Unparseable lines (the window can start mid-line) are skipped conservatively.

// Exported for the deterministic selftest (decision-selftest.mts, D-aj F2):
// the §3.4 decision rule is load-bearing (the "no second nudge" invariant)
// and must not rest on untested code.
function isUserMessageAt(text: string, idx: number): boolean {
  const lineStart = text.lastIndexOf("\n", idx - 1) + 1;
  let lineEnd = text.indexOf("\n", idx);
  if (lineEnd === -1) lineEnd = text.length;
  const line = text.slice(lineStart, lineEnd);
  try {
    const o = JSON.parse(line);
    return o?.type === "message" && o?.message?.role === "user";
  } catch {
    return false; // truncated line at the window start, or not a message line
  }
}

export function scanNudgeProse(sessFile: string | null, prompt: string, windowTokens: number): { found: boolean; distance: number } {
  if (!sessFile) return { found: false, distance: -1 };
  try {
    const size = fs.statSync(sessFile).size;
    const windowChars = Math.max(windowTokens, 0) * CHARS_PER_TOKEN * 2 + 16384;
    const start = Math.max(0, size - windowChars);
    const len = Math.min(windowChars, size - start);
    const fd = fs.openSync(sessFile, "r");
    try {
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, start);
      const text = buf.toString("utf8");
      const needle = JSON.stringify(prompt).slice(1, -1);
      // last occurrence INSIDE a user-role message (quotes elsewhere don't count)
      let bestIdx = -1;
      let from = 0;
      for (;;) {
        const idx = text.indexOf(needle, from);
        if (idx === -1) break;
        if (isUserMessageAt(text, idx)) bestIdx = idx;
        from = idx + 1;
      }
      if (bestIdx === -1) return { found: false, distance: -1 };
      const charsSince = len - bestIdx - needle.length;
      return { found: true, distance: Math.max(0, Math.round(charsSince / CHARS_PER_TOKEN)) };
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    // fail-open: unreadable history => treat as "no nudge in window" (nudge,
    // not abort) — the safe direction for a rate limiter.
    return { found: false, distance: -1 };
  }
}

export function decide(
  cfg: Pick<Cfg, "recurrence">,
  scan: { found: boolean; distance: number },
): { would: "nudge" | "abort"; reason: string } {
  if (cfg.recurrence < 0) return { would: "abort", reason: "degradation_nudge_recurrence<0 (no nudge)" };
  if (scan.found) return { would: "abort", reason: `nudge prose in window (distance ${scan.distance} tokens) — fail open, no second nudge` };
  return { would: "nudge", reason: "no nudge prose in window" };
}

// ---------- rules/stats projection for the log line ----------

function rulesMap(fired: Record<string, boolean>, det: DetState): Record<string, string> {
  const out: Record<string, string> = {};
  if (fired.R1 && det.reps.length > 0) {
    const best = det.reps.reduce((m, r) => (r.n > m.n ? r : m), det.reps[0]);
    out.R1 = `x${best.n} '${best.tile}'`;
  }
  if (fired.R2 && det.stalls.length > 0) out.R2 = `stall ${Math.max(...det.stalls)} chars`;
  if (fired.R3 && det.aborts.length > 0) out.R3 = `aborted ${Math.max(...det.aborts)} chars`;
  if (fired.R4 && det.burns.length > 0) out.R4 = `burn ${Math.max(...det.burns)} chars`;
  if (fired.R5) out.R5 = `run ${det.r5_best} '${det.r5_bestCmd}'`;
  return out;
}

function statsMap(fired: Record<string, boolean>, det: DetState): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (fired.R1 && det.reps.length > 0) out.r1_max = det.reps.reduce((m, r) => (r.n > m ? r.n : m), 0);
  if (fired.R2 && det.stalls.length > 0) out.r2_chars = Math.max(...det.stalls);
  if (fired.R3 && det.aborts.length > 0) out.r3_chars = Math.max(...det.aborts);
  if (fired.R4 && det.burns.length > 0) out.r4_chars = Math.max(...det.burns);
  if (fired.R5) {
    out.r5_run = det.r5_best;
    if (det.r5_bestCmd) out.r5_cmd = det.r5_bestCmd;
  }
  return out;
}

// ---------- signal file (last-action block, §3.5, <= 8 lines) ----------

function writeSignal(line: Record<string, unknown>, dec: { would: "nudge" | "abort"; reason: string } | null, mode: string, actionTaken: string): void {
  try {
    const rules = (line.rules as Record<string, string>) ?? {};
    const ruleStr = Object.entries(rules)
      .map(([k, v]) => `${k} ${v}`)
      .join("; ");
    const reloop = line.action === "abort" && dec && /in window/.test(dec.reason);
    const block = [
      `loop-guard signal ${line.ts}`,
      `session: ${line.session}`,
      `verdict: DEGENERATE (rules: ${ruleStr || "none"})`,
      `watch: ${line.watch}   mode: ${mode}   pi: ${line.pi_version}`,
      `action taken: ${actionTaken}   would: ${dec ? dec.would : "n/a"}   ${dec ? dec.reason : ""}`,
      `nudge_distance_tokens: ${line.nudge_distance_tokens}`,
      `reloop: ${reloop ? "true" : "false"}`,
      `log: ${LOG_PATH}`,
    ];
    fs.mkdirSync(path.dirname(SIGNAL_PATH), { recursive: true });
    fs.writeFileSync(SIGNAL_PATH, block.join("\n") + "\n");
  } catch {
    /* signal write is best-effort; the log line is the record */
  }
}

// (WS3) per-turn fire delta: the action path triggers on THIS turn's
// degeneration, not on the cumulative session verdict (which stays
// DEGENERATE after the first fire — acting on that would re-fire on every
// later turn, including the nudge's own response turn: self-amplification).
function firedThisTurn(before: DetState, after: DetState): { R1: boolean; R2: boolean; R4: boolean; R5: boolean; any: boolean } {
  const R1 = after.reps.length > before.reps.length;
  const R2 = after.stalls.length > before.stalls.length;
  const R4 = after.burns.length > before.burns.length;
  // R5: a (cmdKey,result) pair was added this turn (prev changed) and the
  // run is >= 5 — first reach (run 4→5) and re-reach (run 5→6, escalation)
  const R5 = after.prev !== before.prev && after.r5_run >= 5;
  return { R1, R2, R4, R5, any: R1 || R2 || R4 || R5 };
}

// (WS3.4) Midstream burn watcher: R4 class fires only on length, not repetition.
// OWNER DIRECTION 2026-12-23: a nudge WITHOUT an abort is useless — the abort is
// what makes the E17 hinge (abort → settled → nudge) deliver the loop-elimination
// prompt immediately. Fix B's "midstream R4 → nudge-only, NO cut" left the nudge
// queued until the loop ended on its own; Kwaka 2026-12-22 (R4 burn 24577) then
// ran 389 s to natural completion and the queued nudge went stale and was dropped
// (fail-open). So midstream R1 (repetition) AND R4 (burn) both cut now.
function shouldCutMidstream(ruleKey: string): boolean {
  return true; // always abort when nudging (owner 2026-12-23); R4 no longer exempt
}

// (review r1 F-1) the ACTION GATE as an exported pure predicate — the
// turn_end `canAct` expression and the midstream watcher's fail-open early
// return both route through it so the two sites cannot drift. The
// fail-open direction ("no re-arm after an abort") has NO lane shape that
// can exercise it (the abort ends the run; nothing in a scripted lane starts
// a new turn), so the vectors in action-gate-selftest.mts ARE the test.
export function canActPure(args: {
  mode: "acting" | "report-only";
  perTurnAny: boolean;
  pendingAction: boolean;
  actedThisTurn: boolean;
  failOpen: boolean;
}): boolean {
  return (
    args.mode === "acting" &&
    args.perTurnAny &&
    !args.pendingAction &&
    !args.actedThisTurn &&
    !args.failOpen
  );
}

// ---------- extension ----------

export default function loopGuard(pi: any, _init: any) {
  // One extension instance per pi process => one DetState per session
  // (plan §3.1). Held in closure; never shared, never consulted for decisions
  // beyond the current verdict.
  let detState: DetState = initialDetState();

  // ---------- WS3 action-path state (per process = per session) ----------
  // pendingAction: set at the cut (midstream or boundary), consumed at the
  // agent_settled of the aborted run (the verified send point, E17).
  let pendingAction: {
    kind: "nudge" | "abort";
    reason: string;
    rule: string;
    distance: number;
    ts: number;
    session: string;
    cutKind: "midstream" | "boundary" | "none";
    prose: string;
    watch: WatchValue;
    recurrence: number;
    rules: Record<string, string>;
  } | null = null;
  // "Fail open and loudly" (owner): after an abort the guard takes NO further
  // action on that session — the human decides the next step.
  const failOpenSessions = new Set<string>();
  // The signal block is the session's LAST ACTION DECISION (the watchdog /
  // operator surface): once an action has been recorded, passive residue
  // lines (action=none) no longer overwrite it. Report-only mode always
  // writes (the computed decision is the only record there).
  let lastSignalActioned = false;
  // set on any cut; cleared on the next message_start (no double action on the
  // aborted message's own turn_end — E17(3): the boundary abort adds an extra
  // turn_end with empty content whose cumulative verdict is still DEGENERATE)
  let actedThisTurn = false;
  // midstream watcher state for the CURRENT assistant message (reset on
  // message_start): cumulative thinking chars + longest block's text, and the
  // "no tool/text yet" precondition of the burn watcher.
  let mid: {
    thinking: number; thinkingText: string; text: number; tool: boolean; cut: boolean;
    scope: { on: boolean; mode: "report-only" | "acting"; reason: string };
    burnChars: number;
    gen: number;
  } = {
    thinking: 0, thinkingText: "", text: 0, tool: false, cut: false,
    scope: { on: false, mode: "acting", reason: "not computed yet" },
    burnChars: DEFAULTS.degradation_burn_chars, gen: -1,
  };
  // (round 2 F-2; round 3 R4-F-2 corrected) cut-timer identity: the 50 ms
  // cut must only abort the run it was scheduled FOR. `msgGen` = the message
  // generation (bumped on every message_start); `cutMsgGen` = the generation
  // the cut was scheduled in. If the cut LOSES the race, the nudge reply's
  // run becomes the activeRun before the timer fires — an unconditional abort
  // would silently kill the recovery (a21d pins this: its compliant reply
  // streams ~200 ms).
  // (round 3) the round-2 reference comparison (`e.message === cutMsg`) was
  // DEAD: the loop emits message_update with a `{...partialMessage}` COPY and
  // message_end with the separate `finalMessage` (pi-agent-core
  // agent-loop.js:309,325), so the two objects never compared equal and the
  // clear never ran. Both halves now key on the generation: the cut message's
  // own message_end arrives while msgGen === cutMsgGen (every later message —
  // the nudge, the reply — has already bumped it), and the fire-time check
  // rejects a stale fire either way.
  let cutTimer: ReturnType<typeof setTimeout> | null = null;
  let cutMsgGen = 0;
  let msgGen = 0;

  const safeHandler = (name: string, fn: (e: any, ctx: any) => void) => (e: any, ctx: any) => {
    try {
      fn(e, ctx);
    } catch (err) {
      // fail-open: log + pass through. A guard must never crash a healthy lane.
      // The error line carries the REAL session label so per-session snapshots
      // (A1.4 kill-test) can attribute it. sessionLabel never throws.
      try {
        const l = baseLine(sessionLabel(ctx), piVersion(), "off", 0);
        l.event = "error";
        l.detail = `${name}: ${(err as Error)?.message ?? String(err)}`;
        appendLog(l);
      } catch {
        /* nothing left to do */
      }
    }
  };

  pi.on("session_start", safeHandler("session_start", (_e: any, ctx: any) => {
    const hook = reportOnlyHook();
    const { cfg } = effectiveCfg();
    const scope = scopeFor(cfg, hook);
    if (!scope.on) return; // out of scope: zero log lines (A2.5)
    const l = baseLine(sessionLabel(ctx), piVersion(), cfg.watch, cfg.recurrence);
    l.event = "load";
    l.detail = `loop-guard loaded: mode=${scope.mode}; ${scope.reason}`;
    appendLog(l);
  }));

  // ---------- WS3: per-turn state reset ----------
  pi.on("message_start", safeHandler("message_start", (_e: any, _ctx: any) => {
    actedThisTurn = false;
    mid = { thinking: 0, thinkingText: "", text: 0, tool: false, cut: false, scope: mid.scope, burnChars: mid.burnChars, gen: -1 };
    msgGen += 1;
  }));

  // (round 3, R4 F-2) cut-timer identity, half 1: if the cut message ENDS
  // before the timer fires (the race-lost path), clear the timer — otherwise
  // it would abort whatever is activeRun at +50 ms (the nudge reply's run).
  // Keyed on the generation (NOT a reference — the round-2 reference half was
  // dead, see the declaration comment): the cut message is the only assistant
  // message whose message_end arrives while msgGen === cutMsgGen. This kills
  // the timer in the race-lost path BEFORE the settled/nudge/reply sequence
  // begins. The fire-time check below is the second half (covers a missing
  // message_end).
  pi.on("message_end", safeHandler("message_end", (e: any, _ctx: any) => {
    if (cutTimer && cutMsgGen !== 0 && e?.message?.role === "assistant" && msgGen === cutMsgGen) {
      clearTimeout(cutTimer);
      cutTimer = null;
      cutMsgGen = 0;
    }
  }));

  // ---------- WS3: MIDSTREAM CUT WATCHER (plan §3.3; E15-safe; acting only) ----------
  // Two live cut triggers on the in-flight assistant message:
  //   R1 attractor: most-common 30-char tile of the thinking block reaches >= 5
  //                 (deliberately MORE sensitive than the post-hoc R1 gate — fires at
  //                 5+ units even below 300 chars; round-5 R4 F-1 corrected the old false
  //                 "implies the post-hoc fire" claim — 5 units arrive at ~151 chars.
  //                 E5: legit peaked at 4×, 0 blocks at 5× — 5× is above the legit peak);
  //   burn watcher (R4 class): thinking over the configured burn-chars threshold
  //                 (default 24576, config-driven since Dec-11 FIX A), no toolCall
  //                 yet, no visible text yet (E15: legit peak 3,265 chars).
  // Cut = ctx.abort() scheduled OUTSIDE the message_update delivery stack
  // (WS0 probe mechanics). The nudge (if the decision says nudge) is sent
  // from agent_settled of the aborted run — never from here (E17 negative
  // control: the turn_end-boundary send is silently dropped).
  pi.on("message_update", safeHandler("message_update", (e: any, ctx: any) => {
    const m = e?.message;
    if (m?.role !== "assistant") return;
    // (round 2 F-1) SCOPE GATE — mirrors session_start/turn_end: out-of-scope
    // instances log NOTHING and do NOTHING, midstream cuts included (watch=off,
    // or watch=subagents on a main session). The report-only stage
    // (mode="report-only") is inert here too: zero actions. Computed once per
    // message (cached in mid.gen), not per delivery slice.
    if (mid.gen !== msgGen) {
      const hook = reportOnlyHook();
      const { cfg: scopeCfg } = effectiveCfg();
      mid.scope = scopeFor(scopeCfg, hook);
      // FIX-A follow-up (2026-12-23): burn_chars is part of the same once-per-
      // message config read. FIX A had introduced a SEPARATE uncached
      // effectiveCfg() for burnThreshold, which re-read+re-parsed config on
      // EVERY delivery slice of a runaway thinking stream — the exact hot-path
      // regression the scope cache (round 3 F-1) exists to prevent, and the one
      // action-gate-selftest's scope-cache vector pins. Cache it here.
      mid.burnChars = scopeCfg.burn_chars;
      mid.gen = msgGen;
    }
    const scope = mid.scope;
    if (!scope.on) return; // out of scope: zero log lines, zero work
    if (scope.mode !== "acting") return; // report-only stage: the watcher is fully inert
    // Fail-open is absolute: once the guard has ABORTED this session it takes
    // NO further action on it (no re-arm — the human decides the next step).
    // (F-1) routed through the shared pure predicate — this site and the
    // turn_end gate must not drift; the lane shape can't exercise this
    // direction, so the selftest vectors are the test.
    // (round 3, R4 note) the REAL gate values, not literals: pendingAction is
    // always null at this site in reachable states (a prior turn's action was
    // consumed at its agent_settled, which precedes this message) and
    // actedThisTurn is reset on message_start and only set by this message's
    // own action (after which mid.cut short-circuits) — so this is
    // behavior-neutral today, but a site that passes literals can silently
    // drift from the turn_end site, and the action-gate selftest's wiring pin
    // counts sites, not values.
    if (!canActPure({ mode: scope.mode, perTurnAny: true, pendingAction: !!pendingAction, actedThisTurn, failOpen: failOpenSessions.has(sessionLabel(ctx)) })) return;
    const c = Array.isArray(m.content) ? m.content : [];
    let thinking = 0;
    let thinkingText = "";
    let text = 0;
    let tool = false;
    for (const x of c) {
      const k = x?.type;
      if (k === "thinking") {
        const t = typeof x.thinking === "string" ? x.thinking : "";
        thinking += t.length;
        if (t.length >= thinkingText.length) thinkingText = t;
      } else if (k === "text") {
        text += typeof x.text === "string" ? x.text.length : 0;
      } else if (k === "toolCall") {
        tool = true;
      }
    }
    // (round 3, R6 F-1 / R4 F-3) carry scope+gen across the reassignment —
    // the round-2 fix added them to the declaration and the message_start
    // reset but DROPPED them here, which made mid.gen undefined after the
    // first slice and killed the once-per-message cache (the scope was
    // recomputed — readFileSync + JSON.parse + marker existsSync — on EVERY
    // ~10 ms delivery slice, in the hot path of a runaway thinking stream,
    // and the line was a latent TS2739). The cadence is pinned by the
    // scope-cache vector in action-gate-selftest.mts (config parsed exactly
    // once across two slices of one message).
    mid = { thinking, thinkingText, text, tool, cut: mid.cut, scope: mid.scope, burnChars: mid.burnChars, gen: mid.gen };
    if (mid.cut || tool || text > 0 || thinking <= 30) return;
    const w = mostCommonTile(thinkingText);
    let rule = "";
    let ruleKey = "";
    let stats: Record<string, unknown> = {};
    const burnThreshold = mid.burnChars; // cached once per message (scope block); no per-slice config read
    if (w && w.n >= R1_TILE_MIDSTREAM) {
      ruleKey = "R1";
      rule = `R1 attractor x${w.n} '${w.tile.slice(0, 50)}' (midstream)`;
      stats = { r1_max: w.n };
    } else if (thinking > burnThreshold) {
      ruleKey = "R4";
      rule = `burn ${thinking} chars (midstream watcher: no tool/text yet)`;
      stats = { r4_chars: thinking };
    }
    if (!rule) return;
    const label = sessionLabel(ctx);
    const { cfg } = effectiveCfg();
    const sessFile: string | null = (() => {
      try {
        return ctx?.sessionManager?.getSessionFile?.() ?? null;
      } catch {
        return null;
      }
    })();
    const scan = scanNudgeProse(sessFile, cfg.prompt, cfg.recurrence);
    const dec = decide(cfg, scan);
    const rules = { [ruleKey]: rule };
    const l = baseLine(label, piVersion(), cfg.watch, cfg.recurrence);
    l.event = "midstream-cut";
    l.verdict = "DEGENERATE";
    l.rules = rules;
    l.stats = stats;
    l.action = dec.would;
    l.nudge_distance_tokens = dec.would === "nudge" ? -1 : scan.distance;
    l.detail = rule + "; " + dec.reason + (dec.would === "abort" && scan.found ? " (reloop — fail open and loudly)" : "");
    appendLog(l);
    writeSignal(l, dec, "acting", dec.would === "nudge" ? "nudge (prose sent from agent_settled)" : "abort (no second nudge — fail open)");
    lastSignalActioned = true;
    actedThisTurn = true;
    mid.cut = true;
    
    // Owner 2026-12-23: always abort when nudging (nudge-without-abort is useless).
    // Midstream R1 (repetition) and R4 (burn) both cut; the nudge rides the
    // E17 hinge from agent_settled of the aborted run instead of sitting queued.
    const shouldCut = shouldCutMidstream(ruleKey);
    
    pendingAction = {
      kind: dec.would, reason: dec.reason, rule, distance: scan.distance, ts: Date.now(),
      session: label, cutKind: shouldCut ? "midstream" : "none", prose: cfg.prompt, watch: cfg.watch,
      recurrence: cfg.recurrence, rules,
    };
    appendPostMortem({ ts: l.ts, watch: cfg.watch, rules, action: dec.would, nudge_distance_tokens: l.nudge_distance_tokens, reason: `midstream ${shouldCut ? "cut" : "nudge-only"}: ${rule}; ${dec.reason}` });

    // shouldCutMidstream() is unconditionally true (owner 2026-12-23: always
    // abort when nudging), so there is no nudge-only early return any more —
    // every midstream fire (R1 and R4) schedules the cut below.
    const cutCtx = ctx;
    // E15/E16: scheduled OUTSIDE the delivery stack (the WS0 probe's mechanics)
    // (round 2 F-2; round 3 corrected): tag the timer with the generation of
    // the run being cut (the round-2 message REFERENCE was dead — copies are
    // emitted, see the declaration comment). The message_end handler clears
    // it if the cut message ends first (race-lost, half 1); the fire-time
    // check below rejects a stale fire either way (half 2).
    cutMsgGen = msgGen;
    if (cutTimer) clearTimeout(cutTimer);
    cutTimer = setTimeout(() => {
      cutTimer = null;
      // Stale: a new message started since the cut (msgGen bumped by the
      // nudge's or the reply's message_start) — the activeRun is no longer
      // the cut's run; aborting here would silently kill the recovery
      // (a21d pins this: its compliant reply streams ~200 ms). In the
      // race-lost path half 1 normally already removed the timer at the cut
      // message's message_end; this check is the belt for a missing
      // message_end.
      if (msgGen !== cutMsgGen) return;
      cutMsgGen = 0;
      try {
        cutCtx?.abort?.();
      } catch {
        /* fail-open: if the cut is unavailable the turn ends naturally; the
           nudge path still runs at agent_settled (the WS0 probe's fallback) */
      }
    }, 50);
  }));

  pi.on("turn_end", safeHandler("turn_end", (e: any, ctx: any) => {
    // A1.4 kill-test hook: a deliberately broken "detector build" throws here;
    // the fail-open catch must log it and let the lane complete normally.
    if (selfBreak()) {
      throw new Error("LOOP_GUARD_SELF_BREAK: deliberate detector failure (kill-test)");
    }
    const hook = reportOnlyHook();
    const { cfg, errors } = effectiveCfg();
    const scope = scopeFor(cfg, hook);
    if (!scope.on) return; // out of scope: zero log lines, zero work
    for (const errLine of errors) {
      const l = baseLine(sessionLabel(ctx), piVersion(), cfg.watch, cfg.recurrence);
      l.event = "error";
      l.detail = errLine;
      appendLog(l);
    }
    // Incremental update — O(1) per turn (plan §3.3). The pure detector is
    // driven on (event.message, event.toolResults); no whole-session re-scan.
    const before = detState;
    // burn_chars is scoped to the midstream watcher below — NOT the post-hoc
    // detector (owner 2026-12-23, round-4 F-1). update() uses the detect.py
    // reference thresholds (R2 8000 / R3 4000 / R4 4000).
    detState = update(
      detState,
      e?.message ?? null,
      Array.isArray(e?.toolResults) ? e.toolResults : [],
    );
    const result = stateResult(detState);
    const label = sessionLabel(ctx);
    const sessFile: string | null = (() => {
      try {
        return ctx?.sessionManager?.getSessionFile?.() ?? null;
      } catch {
        return null;
      }
    })();
    if (result.verdict === "DEGENERATE") {
      const scan = scanNudgeProse(sessFile, cfg.prompt, cfg.recurrence);
      const dec = decide(cfg, scan);
      const rules = rulesMap(result.fired, detState);
      const ruleStr = Object.entries(rules).map(([k, v]) => `${k} ${v}`).join("; ");
      const perTurn = firedThisTurn(before, detState);
      // The action trigger is the PER-TURN delta (see firedThisTurn). The
      // cumulative session verdict stays DEGENERATE after the first fire —
      // acting on it would re-fire on every later turn, including the nudge's
      // own response turn (no self-amplification; the owner's principle).
      // (F-1) the gate is the exported pure predicate (vectors:
      // action-gate-selftest.mts).
      const canAct = canActPure({ mode: scope.mode, perTurnAny: perTurn.any, pendingAction: !!pendingAction, actedThisTurn, failOpen: failOpenSessions.has(label) });
      const l = baseLine(label, piVersion(), cfg.watch, cfg.recurrence);
      l.event = "turn_end";
      l.verdict = result.verdict;
      l.rules = rules;
      l.stats = statsMap(result.fired, detState);
      if (canAct) {
        // WS3 action path (plan §3.4): CUT + decision.
        // R5 (and any toolUse-ending turn) is inherently cross-turn: the cut
        // prevents the NEXT iteration from starting. A turn that already ended
        // naturally (stop/length) needs no cut — the run is settling and the
        // session is idle at agent_settled, where the nudge is sent.
        let cutKind: "boundary" | "none" = "none";
        if (e?.message?.stopReason === "toolUse") {
          try {
            ctx.abort();
            cutKind = "boundary";
          } catch {
            /* fail-open: the nudge path still runs at agent_settled */
          }
        }
        pendingAction = {
          kind: dec.would, reason: dec.reason, rule: ruleStr, distance: scan.distance, ts: Date.now(),
          session: label, cutKind, prose: cfg.prompt, watch: cfg.watch,
          recurrence: cfg.recurrence, rules,
        };
        actedThisTurn = true;
        l.action = dec.would;
        l.nudge_distance_tokens = dec.would === "nudge" ? -1 : scan.distance;
        l.detail = ruleStr + `; cut: ${cutKind}; ` + dec.reason + (dec.would === "abort" && scan.found ? " (reloop — fail open and loudly)" : "");
        appendLog(l);
        writeSignal(l, dec, "acting", dec.would === "nudge" ? "nudge (prose sent from agent_settled)" : "abort (no second nudge — fail open)");
        lastSignalActioned = true;
        appendPostMortem({ ts: l.ts, watch: cfg.watch, rules, action: dec.would, nudge_distance_tokens: l.nudge_distance_tokens, reason: `turn_end cut (${cutKind}): ${ruleStr}; ${dec.reason}` });
      } else {
        l.action = "none";
        l.nudge_distance_tokens = scan.distance;
        if (scope.mode === "acting") {
          l.detail = perTurn.any
            ? pendingAction
              ? "cut already taken midstream (no double action)"
              : actedThisTurn
                ? "already acted this turn (no double action)"
                : "fail-open: no further guard action after an earlier abort"
            : "no per-turn fire (session-level residue only; the action trigger is the per-turn delta)";
        } else {
          l.detail = ruleStr + `; would: ${dec.would} (${dec.reason}) [report-only: computed, not executed]`;
        }
        appendLog(l);
        if (scope.mode !== "acting" || !lastSignalActioned) {
          writeSignal(l, dec, scope.mode, scope.mode === "acting" ? "none (no action this turn)" : "log (report-only)");
        }
      }
      return;
    }
    const l = baseLine(label, piVersion(), cfg.watch, cfg.recurrence);
    l.event = "turn_end";
    l.verdict = result.verdict;
    appendLog(l);
  }));

  // ---------- WS3: agent_settled — the VERIFIED send point (E17) ----------
  // "runs requested here start after all settled handlers finish" — the only
  // boundary where a post-abort send starts a fresh turn (the turn_end-boundary
  // send is silently dropped; banked negative control). Also the confirmation
  // point for the abort ("fail open and loudly": beyond the abort the guard
  // takes NO further action on the session).
  pi.on("agent_settled", safeHandler("agent_settled", (_e: any, _ctx: any) => {
    if (!pendingAction) return; // settled for an unrelated reason — nothing owed
    const p = pendingAction;
    pendingAction = null;
    const stale = Date.now() - p.ts > 120_000;
    if (p.kind === "nudge" && !stale) {
      const t0 = Date.now();
      let sent = false;
      let sendErr = "";
      try {
        // the configured prose VERBATIM — prose, NOT a command (no
        // expandPromptTemplates); the model's next turn starts with it as the
        // first new content after the cut (the owner's UI flow, mechanized)
        pi.sendUserMessage(p.prose);
        sent = true;
      } catch (err) {
        sendErr = String((err as Error)?.message ?? err);
      }
      const l = baseLine(p.session, piVersion(), p.watch, p.recurrence);
      l.event = "nudge-sent";
      l.action = "nudge";
      l.nudge_distance_tokens = -1;
      l.detail = sent
        ? `nudge prose sent from agent_settled (${Date.now() - t0} ms; ${p.prose.length} chars verbatim; cut: ${p.cutKind})`
        : `nudge send FAILED: ${sendErr}`;
      appendLog(l);
      appendPostMortem({ ts: l.ts, watch: p.watch, rules: p.rules, action: "nudge", nudge_distance_tokens: -1, reason: sent ? `nudge sent at settled (cut: ${p.cutKind})` : `nudge send failed: ${sendErr}` });
    } else {
      // abort (reloop or no-nudge mode) — or a stale pending nudge, which is
      // dropped in the safe direction (no unverified nudge). Fail open loudly.
      failOpenSessions.add(p.session);
      const l = baseLine(p.session, piVersion(), p.watch, p.recurrence);
      l.event = "fail-open";
      l.action = "abort";
      l.nudge_distance_tokens = p.kind === "abort" ? p.distance : -1;
      l.detail = stale
        ? "pending action stale at settled — dropped; fail open and loudly (no further guard action on this session)"
        : `fail open and loudly: ${p.reason} — no further guard action on this session (the human decides the next step)`;
      appendLog(l);
      appendPostMortem({ ts: l.ts, watch: p.watch, rules: p.rules, action: "abort", nudge_distance_tokens: l.nudge_distance_tokens, reason: `abort confirmed at settled (cut: ${p.cutKind}); ${p.reason}` });
    }
  }));

  // ---------- /degradation command (in-session configuration) ----------
  // status | watch on|subagents|off | nudge-recurrence N | burn-chars N | nudge-prompt "..."
  // Runtime-scoped by default; a trailing `persist` writes config.json.
  //
  // OUTPUT (fixed 2026-12-11): pi DISCARDS the handler's return value — the
  // 1.9.1 bundle dispatches with `await command.handler(args, ctx), !0` and
  // never reads the result (verified in dist/bundle/chunks/chunk-6RC3ZVZ7.js).
  // The {text} return shape silently produced NO output — the cause of the
  // "`/degradation status` produced no output" report. Output must go through
  // ctx.ui.notify: notify → showStatus → ThemedText → Text.render →
  // wrapTextWithAnsi, which SPLITS ON \n — multi-line text renders correctly
  // (verified through the render chain). Headless: notify is a no-op/console —
  // safe to call unconditionally. The {text} return is kept as belt-and-braces.

  const renderStatus = (withSources: boolean): string => {
    const { cfg, sources, errors } = effectiveCfg();
    const scope = scopeFor(cfg, reportOnlyHook());
    const lines = [
      `loop-guard: mode=${scope.mode} (${scope.reason})`,
      `  degradation_watch: ${cfg.watch}${withSources ? `  [${sources.degradation_watch}]` : ""}`,
      `  degradation_nudge_recurrence: ${cfg.recurrence}${withSources ? `  [${sources.degradation_nudge_recurrence}]` : ""}`,
      `  degradation_burn_chars: ${cfg.burn_chars}${withSources ? `  [${sources.degradation_burn_chars}]` : ""}`,
      `  degradation_nudge_prompt: ${JSON.stringify(cfg.prompt)}${withSources ? `  [${sources.degradation_nudge_prompt}]` : ""}`,
      `  subagent-detection: ${JSON.stringify(isSubagentInstance())}`,
      `  report-only hook: ${reportOnlyHook()}`,
    ];
    if (errors.length) lines.push("  errors: " + errors.join(" | "));
    lines.push(scope.mode === "acting"
      ? "  (WS3: action path live — nudge/abort per the §3.4 decision rule)"
      : "  (report-only stage — the decision is computed and logged, never executed)");
    return lines.join("\n");
  };

  // emit: deliver the text through ctx.ui.notify (the ONLY channel pi renders
  // for command output) and also return {text} for hosts that may consume it.
  // Fail-open: a notify failure must never break the command.
  const emit = (ctx: any, text: string, type = "info"): { text: string } => {
    try {
      ctx?.ui?.notify?.(text, type);
    } catch {
      /* fail-open */
    }
    return { text };
  };

  pi.registerCommand("degradation", {
    description:
      "Degradation guard: /degradation status | watch on|subagents|off | nudge-recurrence N | burn-chars N | nudge-prompt \"...\"  [persist]",
    handler: async (args: any, ctx: any) => {
      try {
        const raw = String(args ?? "").trim();
        const tokens = raw.length ? raw.split(/\s+/) : [];
        const cmd = tokens[0] ?? "status";
        const persist = tokens[tokens.length - 1] === "persist" && tokens.length > 1;
        // (fixed 2026-12-11) the original `tokens.slice(1, persist ? -1 : 1)`
        // evaluated to slice(1,1) = [] when persist was absent, so NO argument
        // subcommand ever matched without a trailing `persist` (latent since
        // 2026-11-07; only bare `status` and the `... persist` form worked).
        const body = persist ? tokens.slice(1, -1) : tokens.slice(1);
        if (cmd === "status") {
          return emit(ctx, renderStatus(true));
        }
        const file = readConfigFile();
        if (cmd === "watch" && body.length >= 1) {
          const v = body[0];
          if (v !== "on" && v !== "subagents" && v !== "off") {
            return emit(ctx, `invalid watch value ${JSON.stringify(v)} (want on|subagents|off)`);
          }
          runtimeOverrides.watch = v;
          if (persist) { file.degradation_watch = v; writeConfigFile(file); }
          return emit(ctx, `degradation_watch = ${v} (${persist ? "persisted to config.json" : "runtime, this session only"})\n` + renderStatus(false));
        }
        if (cmd === "nudge-recurrence" && body.length >= 1) {
          const n = Number(body[0]);
          if (!Number.isFinite(n)) return emit(ctx, `invalid nudge-recurrence ${JSON.stringify(body[0])} (want an integer; < 0 = no nudge)`);
          runtimeOverrides.recurrence = n;
          if (persist) { file.degradation_nudge_recurrence = n; writeConfigFile(file); }
          return emit(ctx, `degradation_nudge_recurrence = ${n} (${persist ? "persisted to config.json" : "runtime, this session only"})\n` + renderStatus(false));
        }
        if (cmd === "burn-chars" && body.length >= 1) {
          const n = Number(body[0]);
          if (!Number.isFinite(n) || n < 0) return emit(ctx, `invalid burn-chars ${JSON.stringify(body[0])} (want a non-negative integer)`);
          runtimeOverrides.burn_chars = n;
          if (persist) { file.degradation_burn_chars = n; writeConfigFile(file); }
          return emit(ctx, `degradation_burn_chars = ${n} (${persist ? "persisted to config.json" : "runtime, this session only"})\n` + renderStatus(false));
        }
        if (cmd === "nudge-prompt") {
          // Owner fix 2026-12-23 (round-3 R5 F-1): strip the trailing `persist`
          // token from the prose BEFORE unquoting. The old code sliced from
          // `raw` (which still contains ` persist`), so
          // `nudge-prompt "..." persist` stored `..." persist` — the closing
          // quote plus the flag — as the prompt.
          let rest = raw.slice(raw.indexOf(cmd) + cmd.length);
          if (persist) rest = rest.replace(/\s+persist\s*$/, "");
          const prose = rest.trim().replace(/^["']|["']$/g, "");
          if (prose.length === 0) return emit(ctx, "nudge-prompt needs a non-empty prose argument");
          runtimeOverrides.prompt = prose;
          if (persist) { file.degradation_nudge_prompt = prose; writeConfigFile(file); }
          return emit(ctx, `degradation_nudge_prompt = ${JSON.stringify(prose)} (${persist ? "persisted to config.json" : "runtime, this session only"})\n` + renderStatus(false));
        }
        return emit(ctx, `unknown /degradation subcommand ${JSON.stringify(cmd)} — try: status | watch on|subagents|off | nudge-recurrence N | burn-chars N | nudge-prompt "..."  [persist]`);
      } catch (err) {
        return emit(ctx, `/degradation error (fail-open): ${(err as Error)?.message ?? String(err)}`, "error");
      }
    },
  });
}
