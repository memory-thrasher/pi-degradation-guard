// loop-guard — in-harness degradation guard. Wave 2 (WS2): REPORT-ONLY WIRING.
// Plan of record: ~/projects/pi/plans/LOOP-GUARD-IMPLEMENTATION-PLAN.md (v1.13.6)
//
// What this wave does: config (3 keys + env overrides + /degradation command),
// per-instance scope self-detection (dual-signal predicate, D-ae/D-ag),
// turn_end handler driving the PURE incremental detector (detector.ts,
// plan §3.3 — O(1) per turn, never a whole-session re-evaluation), the §3.4
// decision rule (computed, never executed), logging (§3.5), and fail-open
// guards. ZERO ACTIONS: no ctx.abort(), no pi.sendUserMessage — that is WS3.
//
// Test hooks (NOT product config values):
//   LOOP_GUARD_REPORT_ONLY=1  — report-only stage: log + signal, zero actions.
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
import { initialDetState, stateResult, update, type DetState } from "./detector.ts";

// The extension dir is plan-pinned (~/.pi/agent/extensions/loop-guard) and
// this file is loaded through a symlink from that dir (D-ab record-of-truth
// pattern, as detector.ts): anchor the paths here, not to the load path.
const EXT_DIR = path.join(os.homedir(), ".pi", "agent", "extensions", "loop-guard");
const CONFIG_PATH = path.join(EXT_DIR, "config.json");
const LOG_PATH = path.join(EXT_DIR, "loop-guard.log");
const REPORT_ONLY_MARKER = path.join(EXT_DIR, "report-only");
const SELF_BREAK_MARKER = path.join(EXT_DIR, "self-break");
// §3.5 — last-action block, same convention as the existing watch-gemma-signal.txt
const SIGNAL_PATH = "/home/sid/projects/pi/tools/k2-loop-test/loop-guard-signal.txt";

// Token approximation for the derived-state window (README documents it): the
// window is a rate limit, not a security boundary; 4 chars/token with a 2x
// scan margin is well inside the prose's own false-positive remoteness.
export const CHARS_PER_TOKEN = 4;

const DEFAULTS = {
  degradation_watch: "on", // built-in default (owner's D-c yes)
  degradation_nudge_recurrence: 20000,
  degradation_nudge_prompt:
    "You seem to be caught in a loop. Reassess your task and methodology to pursue it directly.",
};

type WatchValue = "on" | "subagents" | "off";

interface Cfg {
  watch: WatchValue;
  recurrence: number;
  prompt: string;
}

// ---------- config: 3 keys, precedence runtime > env > file > default ----------
// The file is re-read on EVERY turn_end evaluation (D-l pin — no cached
// config), so an edit applies from the session's NEXT turn with no reload.

interface KeySpec {
  key: keyof typeof DEFAULTS;
  env: string;
  runtime: "watch" | "recurrence" | "prompt";
}
const KEYS: KeySpec[] = [
  { key: "degradation_watch", env: "DEGRADATION_WATCH", runtime: "watch" },
  { key: "degradation_nudge_recurrence", env: "DEGRADATION_NUDGE_RECURRENCE", runtime: "recurrence" },
  { key: "degradation_nudge_prompt", env: "DEGRADATION_NUDGE_PROMPT", runtime: "prompt" },
];

let runtimeOverrides: Partial<Record<"watch" | "recurrence" | "prompt", unknown>> = {};

function readConfigFile(): Record<string, unknown> {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function parseValue(spec: KeySpec, raw: unknown): { value: unknown; error: string | null } {
  if (spec.runtime === "watch") {
    const v = String(raw ?? "");
    if (v === "on" || v === "subagents" || v === "off") return { value: v, error: null };
    return { value: "off", error: `invalid degradation_watch ${JSON.stringify(v)} (want on|subagents|off) -> fail-open: off` };
  }
  if (spec.runtime === "recurrence") {
    const n = Number(raw);
    if (Number.isFinite(n)) return { value: n, error: null };
    return {
      value: DEFAULTS.degradation_nudge_recurrence,
      error: `invalid degradation_nudge_recurrence ${JSON.stringify(raw)} -> fail-open: default`,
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
    cfg: { watch: out.degradation_watch as WatchValue, recurrence: out.degradation_nudge_recurrence as number, prompt: out.degradation_nudge_prompt as string },
    sources,
    errors,
  };
}

// ---------- scope: per-instance self-detection (dual signal, D-ae/D-ag) ----------

function isSubagentInstance(): { yes: boolean; signal: "env" | "session-path" | "none" } {
  if (process.env.PI_SUBAGENT_NAME) return { yes: true, signal: "env" };
  // Signal B — the resolved ABSOLUTE form (D-ag F-4): a literal "~" match
  // against a real (absolute) session path would silently kill this signal.
  const sp = process.env.PI_SESSION_FILE ?? process.env.PI_SESSION ?? "";
  const prefix = path.join(os.homedir(), ".pi", "subagent-sessions") + path.sep;
  if (sp.startsWith(prefix)) return { yes: true, signal: "session-path" };
  return { yes: false, signal: "none" };
}

function safeExists(p: string): boolean {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

function reportOnlyHook(): boolean {
  return process.env.LOOP_GUARD_REPORT_ONLY === "1" || safeExists(REPORT_ONLY_MARKER);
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

function baseLine(session: string, piVersion: string, watch: WatchValue): Record<string, unknown> {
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
    detail: "",
  };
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

// Exported for the deterministic selftest (decision-selftest.mts, D-aj F2):
// the §3.4 decision rule is load-bearing (the "no second nudge" invariant)
// and must not rest on untested code.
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
      const idx = text.lastIndexOf(needle);
      if (idx === -1) return { found: false, distance: -1 };
      const charsSince = len - idx - needle.length;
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

function writeSignal(line: Record<string, unknown>, dec: { would: "nudge" | "abort"; reason: string } | null, mode: string): void {
  try {
    const rules = (line.rules as Record<string, string>) ?? {};
    const ruleStr = Object.entries(rules)
      .map(([k, v]) => `${k} ${v}`)
      .join("; ");
    const block = [
      `loop-guard signal ${line.ts}`,
      `session: ${line.session}`,
      `verdict: DEGENERATE (rules: ${ruleStr || "none"})`,
      `watch: ${line.watch}   mode: ${mode}   pi: ${line.pi_version}`,
      `action taken: log (report-only)   would: ${dec ? dec.would : "n/a"}   ${dec ? dec.reason : ""}`,
      `nudge_distance_tokens: ${line.nudge_distance_tokens}`,
      `reloop: ${dec && dec.would === "abort" && /in window/.test(dec.reason) ? "true" : "false"}`,
      `log: ${LOG_PATH}`,
    ];
    fs.mkdirSync(path.dirname(SIGNAL_PATH), { recursive: true });
    fs.writeFileSync(SIGNAL_PATH, block.join("\n") + "\n");
  } catch {
    /* signal write is best-effort; the log line is the record */
  }
}

// ---------- extension ----------

export default function loopGuard(pi: any, _init: any) {
  // One extension instance per pi process => one DetState per session
  // (plan §3.1). Held in closure; never shared, never consulted for decisions
  // beyond the current verdict.
  let detState: DetState = initialDetState();

  const safeHandler = (name: string, fn: (e: any, ctx: any) => void) => (e: any, ctx: any) => {
    try {
      fn(e, ctx);
    } catch (err) {
      // fail-open: log + pass through. A guard must never crash a healthy lane.
      // The error line carries the REAL session label so per-session snapshots
      // (A1.4 kill-test) can attribute it. sessionLabel never throws.
      try {
        const l = baseLine(sessionLabel(ctx), piVersion(), "off");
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
    const l = baseLine(sessionLabel(ctx), piVersion(), cfg.watch);
    l.event = "load";
    l.detail = `loop-guard loaded: mode=${scope.mode}; ${scope.reason}`;
    appendLog(l);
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
      const l = baseLine(sessionLabel(ctx), piVersion(), cfg.watch);
      l.event = "error";
      l.detail = errLine;
      appendLog(l);
    }
    // Incremental update — O(1) per turn (plan §3.3). The pure detector is
    // driven on (event.message, event.toolResults); no whole-session re-scan.
    detState = update(
      detState,
      e?.message ?? null,
      Array.isArray(e?.toolResults) ? e.toolResults : [],
    );
    const result = stateResult(detState);
    const sessFile: string | null = (() => {
      try {
        return ctx?.sessionManager?.getSessionFile?.() ?? null;
      } catch {
        return null;
      }
    })();
    let dec: { would: "nudge" | "abort"; reason: string } | null = null;
    let detail = "";
    if (result.verdict === "DEGENERATE") {
      const scan = scanNudgeProse(sessFile, cfg.prompt, cfg.recurrence);
      dec = decide(cfg, scan);
      const rules = rulesMap(result.fired, detState);
      detail =
        Object.entries(rules)
          .map(([k, v]) => `${k} ${v}`)
          .join("; ") + `; would: ${dec.would} (${dec.reason}) [report-only: computed, not executed]`;
      const l = baseLine(sessionLabel(ctx), piVersion(), cfg.watch);
      l.event = "turn_end";
      l.verdict = result.verdict;
      l.rules = rules;
      l.stats = statsMap(result.fired, detState);
      l.action = "none";
      l.nudge_distance_tokens = scan.distance;
      l.detail = detail;
      appendLog(l);
      writeSignal(l, dec, scope.mode);
      return;
    }
    const l = baseLine(sessionLabel(ctx), piVersion(), cfg.watch);
    l.event = "turn_end";
    l.verdict = result.verdict;
    appendLog(l);
  }));

  // ---------- /degradation command (in-session configuration) ----------
  // status | watch on|subagents|off | nudge-recurrence N | nudge-prompt "..."
  // Runtime-scoped by default; a trailing `persist` writes config.json.

  const renderStatus = (withSources: boolean): string => {
    const { cfg, sources, errors } = effectiveCfg();
    const scope = scopeFor(cfg, reportOnlyHook());
    const lines = [
      `loop-guard: mode=${scope.mode} (${scope.reason})`,
      `  degradation_watch: ${cfg.watch}${withSources ? `  [${sources.degradation_watch}]` : ""}`,
      `  degradation_nudge_recurrence: ${cfg.recurrence}${withSources ? `  [${sources.degradation_nudge_recurrence}]` : ""}`,
      `  degradation_nudge_prompt: ${JSON.stringify(cfg.prompt)}${withSources ? `  [${sources.degradation_nudge_prompt}]` : ""}`,
      `  subagent-detection: ${JSON.stringify(isSubagentInstance())}`,
      `  report-only hook: ${reportOnlyHook()}`,
    ];
    if (errors.length) lines.push("  errors: " + errors.join(" | "));
    lines.push("  (Wave 2: report-only wiring — the decision is computed and logged, never executed; nudge/abort land in WS3)");
    return lines.join("\n");
  };

  pi.registerCommand("degradation", {
    description:
      "Degradation guard: /degradation status | watch on|subagents|off | nudge-recurrence N | nudge-prompt \"...\"  [persist]",
    handler: async (args: any) => {
      try {
        const raw = String(args ?? "").trim();
        const tokens = raw.length ? raw.split(/\s+/) : [];
        const cmd = tokens[0] ?? "status";
        const persist = tokens[tokens.length - 1] === "persist" && tokens.length > 1;
        const body = tokens.slice(1, persist ? -1 : 1);
        if (cmd === "status") {
          return { text: renderStatus(true) };
        }
        const file = readConfigFile();
        if (cmd === "watch" && body.length >= 1) {
          const v = body[0];
          if (v !== "on" && v !== "subagents" && v !== "off") {
            return { text: `invalid watch value ${JSON.stringify(v)} (want on|subagents|off)` };
          }
          runtimeOverrides.watch = v;
          if (persist) file.degradation_watch = v;
          return { text: `degradation_watch = ${v} (${persist ? "persisted to config.json" : "runtime, this session only"})\n` + renderStatus(false) };
        }
        if (cmd === "nudge-recurrence" && body.length >= 1) {
          const n = Number(body[0]);
          if (!Number.isFinite(n)) return { text: `invalid nudge-recurrence ${JSON.stringify(body[0])} (want an integer; < 0 = no nudge)` };
          runtimeOverrides.recurrence = n;
          if (persist) file.degradation_nudge_recurrence = n;
          return { text: `degradation_nudge_recurrence = ${n} (${persist ? "persisted to config.json" : "runtime, this session only"})\n` + renderStatus(false) };
        }
        if (cmd === "nudge-prompt") {
          const prose = raw.slice(raw.indexOf(cmd) + cmd.length).trim().replace(/^["']|["']$/g, "");
          if (prose.length === 0) return { text: "nudge-prompt needs a non-empty prose argument" };
          runtimeOverrides.prompt = prose;
          if (persist) file.degradation_nudge_prompt = prose;
          return { text: `degradation_nudge_prompt = ${JSON.stringify(prose)} (${persist ? "persisted to config.json" : "runtime, this session only"})\n` + renderStatus(false) };
        }
        return { text: `unknown /degradation subcommand ${JSON.stringify(cmd)} — try: status | watch on|subagents|off | nudge-recurrence N | nudge-prompt "..."  [persist]` };
      } catch (err) {
        return { text: `/degradation error (fail-open): ${(err as Error)?.message ?? String(err)}` };
      }
    },
  });
}
