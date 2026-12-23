// detector.ts — behavior-identical TS port of tools/k2-loop-test/detect.py (WS1).
// PURE MODULE: no pi imports, no I/O beyond the CLI entry. Run: node detector.ts <session.jsonl>
//
// Pinned expressions (plan §3.2, quoted from detect.py):
//   R1 tiles:  units = [t[i:i+30] for i in range(0, len(t)-30, 30)]  (non-overlapping, from offset 0)
//              fires iff Counter(units).most_common(1)[0] count >= 5 (only if one thinking block len > 300)
//   R2/R4:     tlen = SUM of all THINKING blocks in the message (thinking ONLY —
//               text never enters tlen; detect.py:63-65). `text` is a separate
//               quantity (concatenation of all text blocks) used only as the
//               condition text.length < 50: burn/stall = big thinking + minimal
//               visible text. (D-ak: the prior paired-notation wording was
//               ambiguous and produced a misread review finding.)
//   R5:        pending set by EVERY assistant message to its LAST toolCall key or None;
//              a toolResult emits one (key, resultText) item only if pending !== None, then clears;
//              run += 1 iff res non-empty && res === prev.res && seqRatio(prev.key, key) >= 0.85,
//              else run = 1; fires iff best run >= 5
//   cmd_key:   bash: "bash:" + cmd.split(" | ")[0].strip()[:120]
//              else:  name + ":" + pyJsonDumps(args, sort_keys=True)[:120]
//   verdict (detect.py reference): DEGENERATE iff R1 or R2 or R5
//   verdict (guard, D-b promotion): DEGENERATE iff R1 or R2 or R4 or R5  (R3 stays report-only)
//
// seqRatio: exact port of CPython difflib.SequenceMatcher(None, a, b).ratio()
// (autojunk ported too. NOTE — autojunk is NOT inert: the non-bash cmd key is
// name + ":" + dumps(args)[:120] and the tool NAME is not sliced, so MCP-style
// long tool names (>= ~80 chars) yield keys >= 200 chars, where CPython's
// autojunk (B.length >= 200) is active in BOTH implementations. The port is
// verified bit-identical to CPython on >= 200-char inputs — AUTOJUNK_TABLE in
// the selftest.) Same IEEE-754 arithmetic (2.0 * M / T) => bit-identical
// results to the Python reference.

export interface DetResult {
  verdict: "CLEAN" | "DEGENERATE"; // guard verdict (R4 promotion applied)
  detectPyVerdict: "CLEAN" | "DEGENERATE"; // reference verdict (R1∨R2∨R5)
  fired: { R1: boolean; R2: boolean; R3: boolean; R4: boolean; R5: boolean };
  stats: {
    n_msg: number;
    n_tool: number;
    tmax: number;
    reps: Array<{ n: number; tile: string }>;
    stalls: number[];
    aborts: number[];
    burns: number[];
    loop_run: number;
    loop_cmd: string;
  };
}

// ---------- Python-compatible JSON serialization (json.dumps defaults) ----------

function cmpCodepoint(a: string, b: string): number {
  const ca = Array.from(a),
    cb = Array.from(b);
  const n = Math.min(ca.length, cb.length);
  for (let i = 0; i < n; i++) {
    const pa = ca[i].codePointAt(0)!,
      pb = cb[i].codePointAt(0)!;
    if (pa !== pb) return pa - pb;
  }
  return ca.length - cb.length;
}

function pyStr(s: string): string {
  let out = '"';
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (ch === '"') out += '\\"';
    else if (ch === "\\") out += "\\\\";
    else if (cp < 0x20) {
      const map: Record<number, string> = { 8: "\\b", 9: "\\t", 10: "\\n", 12: "\\f", 13: "\\r" };
      out += map[cp] || "\\u" + cp.toString(16).padStart(4, "0");
    } else if (cp > 0x7e) {
      // ensure_ascii=True: non-ASCII as \uXXXX (surrogate pair when > 0xffff)
      if (cp > 0xffff) {
        const hi = 0xd800 + ((cp - 0x10000) >> 10);
        const lo = 0xdc00 + ((cp - 0x10000) & 0x3ff);
        out +=
          "\\u" + hi.toString(16).padStart(4, "0") +
          "\\u" + lo.toString(16).padStart(4, "0");
      } else {
        out += "\\u" + cp.toString(16).padStart(4, "0");
      }
    } else out += ch;
  }
  return out + '"';
}

function pyNum(n: number): string {
  // JSON int: stays int form (Python json.dumps(1) = "1").
  // DOCUMENTED RESIDUAL (int/float ambiguity): JS JSON.parse maps "1" and
  // "1.0" to the same number, so an integer-valued FLOAT written "1.0" in a
  // session file's toolCall args serializes here as "1" while detect.py
  // (json.loads) serializes it as "1.0" — cmd_key differs in that
  // representation only, and only if the same session is evaluated by BOTH
  // implementations. The TS guard is internally consistent. Unreachable from
  // pi's built-in tools (none take float args); never observed in any session
  // corpus (E1–E17).
  if (Number.isInteger(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER) return n.toString();
  return pyFloat(n);
}

// CPython float repr (json.dumps uses float.__repr__): shortest round-trip
// digits (same algorithm as JS toString) with Python's NOTATION rules —
// decimal form when the decimal exponent e satisfies -4 <= e < 16, else
// exponential ("d[.ddd]e±dd", exponent = sign + >=2 zero-padded digits);
// integer-valued floats keep ".0" in decimal form (repr(1.0) = "1.0",
// repr(1e15) = "1000000000000000.0") but not in exponential
// (repr(1e+16) = "1e+16", repr(5e-324) = "5e-324"). Ground truth:
// FLOAT_TABLE in the selftest (CPython, captured 2026-11-05).
function pyFloat(n: number): string {
  if (n === 0) return Object.is(n, -0) ? "-0.0" : "0.0";
  if (Number.isInteger(n)) {
    if (Math.abs(n) < 1e16) return n.toString() + ".0";
    return pyExp(n);
  }
  const e = Math.floor(Math.log10(Math.abs(n)));
  if (e >= -4 && e < 16) return n.toString();
  return pyExp(n);
}

function pyExp(n: number): string {
  const s = Math.abs(n).toExponential(); // JS: "1.5e+16" / "1e-5" / "5e-324"
  const [mant, exRaw] = s.split("e");
  const ex = parseInt(exRaw, 10);
  const exp = (ex < 0 ? "e-" : "e+") + String(Math.abs(ex)).padStart(2, "0");
  return (n < 0 ? "-" : "") + mant + exp;
}

function pyDumps(v: unknown): string {
  if (v === null) return "null";
  if (v === undefined) return "null"; // not producible from parsed JSON
  if (Array.isArray(v)) return "[" + v.map(pyDumps).join(", ") + "]";
  const t = typeof v;
  if (t === "object") {
    const keys = Object.keys(v as object).sort(cmpCodepoint);
    return "{" + keys.map((k) => pyStr(k) + ": " + pyDumps((v as Record<string, unknown>)[k])).join(", ") + "}";
  }
  if (t === "string") return pyStr(v as string);
  if (t === "number") return pyNum(v as number);
  if (t === "boolean") return v ? "true" : "false";
  return "null";
}

// ---------- cmd_key (exact detect.py form) ----------

function cmdKey(name: string, args: unknown): string {
  const a = (args && typeof args === "object" ? args : {}) as Record<string, unknown>;
  if (name === "bash") {
    const cmd = typeof a.command === "string" ? a.command : "";
    const seg = cmd.split(" | ")[0].trim().slice(0, 120);
    return "bash:" + seg;
  }
  return name + ":" + pyDumps(args).slice(0, 120);
}

// ---------- difflib.SequenceMatcher.ratio — exact port ----------

function seqRatio(a: string, b: string): number {
  const A = Array.from(a),
    B = Array.from(b);
  // b2j index
  const b2j = new Map<string, number[]>();
  for (let i = 0; i < B.length; i++) {
    const elt = B[i];
    let arr = b2j.get(elt);
    if (!arr) {
      arr = [];
      b2j.set(elt, arr);
    }
    arr.push(i);
  }
  // autojunk (CPython: active iff len(b) >= 200; popular elements dropped from index)
  if (B.length >= 200) {
    const ntiles = Math.floor(B.length / 100) + 1;
    for (const [elt, idxs] of Array.from(b2j.entries())) {
      if (idxs.length > ntiles) b2j.delete(elt);
    }
  }

  function findLongestMatch(alo: number, ahi: number, blo: number, bhi: number): [number, number, number] {
    let besti = alo,
      bestj = blo,
      bestsize = 0;
    let j2len: Record<number, number> = {};
    for (let i = alo; i < ahi; i++) {
      const newj2len: Record<number, number> = {};
      const js = b2j.get(A[i]);
      if (js) {
        for (const j of js) {
          if (j < blo) continue;
          if (j >= bhi) break;
          const k = (j2len[j - 1] || 0) + 1;
          newj2len[j] = k;
          if (k > bestsize) {
            besti = i - k + 1;
            bestj = j - k + 1;
            bestsize = k;
          }
        }
      }
      j2len = newj2len;
    }
    // extend best match both ways (isjunk is a no-op with isjunk=None and empty junk set)
    while (besti > alo && bestj > blo && A[besti - 1] === B[bestj - 1]) {
      besti--;
      bestj--;
      bestsize++;
    }
    while (besti + bestsize < ahi && bestj + bestsize < bhi && A[besti + bestsize] === B[bestj + bestsize]) {
      bestsize++;
    }
    return [besti, bestj, bestsize];
  }

  const matchingBlocks: Array<[number, number, number]> = [];
  const queue: Array<[number, number, number, number]> = [[0, A.length, 0, B.length]];
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop()!;
    const [i, j, k] = findLongestMatch(alo, ahi, blo, bhi);
    if (i < ahi && j < bhi && k) {
      if (i > alo && j > blo) queue.push([alo, i, blo, j]);
      if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]);
      matchingBlocks.push([i, j, k]);
    }
  }
  matchingBlocks.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
  // merge adjacent blocks (CPython get_matching_blocks)
  const nonAdjacent: Array<[number, number, number]> = [];
  let i1: number | null = null,
    j1 = 0,
    k1 = 0;
  for (const [i2, j2, k2] of matchingBlocks) {
    if (i1 !== null && i1 + k1 === i2 && j1 + k1 === j2) {
      k1 += k2;
    } else {
      if (i1 !== null) nonAdjacent.push([i1, j1, k1]);
      i1 = i2;
      j1 = j2;
      k1 = k2;
    }
  }
  if (i1 !== null) nonAdjacent.push([i1, j1, k1]);
  nonAdjacent.push([A.length, B.length, 0]);
  const matches = nonAdjacent.reduce((s, t) => s + t[2], 0);
  const length = A.length + B.length;
  return length ? (2.0 * matches) / length : 1.0;
}

// ---------- analyze (exact port) ----------

interface CountEntry {
  n: number;
  tile: string;
  firstSeen: number;
}

function mostCommonOne(units: string[]): { n: number; tile: string } | null {
  const counts = new Map<string, CountEntry>();
  let order = 0;
  for (const u of units) {
    let e = counts.get(u);
    if (!e) {
      e = { n: 0, tile: u, firstSeen: order++ };
      counts.set(u, e);
    }
    e.n++;
  }
  let best: CountEntry | null = null;
  for (const e of counts.values()) {
    if (!best || e.n > best.n || (e.n === best.n && e.firstSeen < best.firstSeen)) best = e;
  }
  return best ? { n: best.n, tile: best.tile } : null;
}

// (WS3) exported for the mid-stream cut trigger: the most-common 30-char tile
// of a (possibly in-flight) thinking block, detect.py's unit split exactly
// (non-overlapping, from offset 0). NO 300-char gate here — the reference
// gate applies to the POST-HOC evaluation. The mid-stream trigger is deliberately
// MORE sensitive than post-hoc: it fires at 5+ units even below the post-hoc
// 300-char gate (round-5 R4 F-1: the old "a completed block is >300 chars once
// 5+ tiles are in / any mid-stream fire implies the post-hoc fire" was
// arithmetically false — 5 units arrive at ~151 chars, and the post-hoc R1
// >300-char gate is a separate condition). E5 (legit peaked at 4×, 0
// blocks at 5×) places 5× above the legit peak, so the early fire
// catches real loops before they reach the post-hoc gate.
export function mostCommonTile(text: string): { n: number; tile: string } | null {
  if (text.length < 30) return null;
  const units: string[] = [];
  for (let i = 0; i < text.length - 30; i += 30) units.push(text.slice(i, i + 30));
  if (!units.length) return null;
  return mostCommonOne(units);
}

// analyze() is the per-message projection of fold() — one code path for the
// per-message rules, so batch and incremental cannot drift.
function analyze(lines: string[]) {
  const s = fold(lines);
  return {
    reps: s.reps,
    stalls: s.stalls,
    aborts: s.aborts,
    burns: s.burns,
    n_msg: s.n_msg,
    n_tool: s.n_tool,
    tmax: s.tmax,
  };
}

// ---------- action_loop (exact port) ----------

function actionLoop(lines: string[]): { best: number; bestCmd: string } {
  const items: Array<[string, string]> = [];
  let pending: string | null = null;
  for (const line of lines) {
    let d: any;
    try {
      d = JSON.parse(line);
    } catch {
      continue;
    }
    if (d?.type !== "message") continue;
    const m = d?.message ?? {};
    const role = m?.role;
    if (role === "assistant") {
      let key: string | null = null;
      const c = Array.isArray(m.content) ? m.content : [];
      for (const x of c) {
        if (x && typeof x === "object" && x.type === "toolCall") {
          key = cmdKey(x.name ?? "", x.arguments);
        }
      }
      pending = key;
    } else if (role === "toolResult" && pending !== null) {
      let txt = "";
      const c = Array.isArray(m.content) ? m.content : [];
      for (const x of c) {
        if (x && typeof x === "object") txt += typeof x.text === "string" ? x.text : "";
      }
      items.push([pending, txt]);
      pending = null;
    }
  }
  let run = 0,
    best = 0,
    bestCmd = "";
  let prev: [string, string] | null = null;
  for (const [key, res] of items) {
    if (prev !== null && res !== "" && res === prev[1] && seqRatio(prev[0], key) >= 0.85) {
      run += 1;
    } else {
      run = 1;
    }
    prev = [key, res];
    if (run > best) {
      best = run;
      bestCmd = key;
    }
  }
  return { best, bestCmd };
}

// ---------- evaluate ----------

export function evaluate(lines: string[]): DetResult {
  const a = analyze(lines);
  const { best: loop_run, bestCmd: loop_cmd } = actionLoop(lines);
  const fired = {
    R1: a.reps.length > 0,
    R2: a.stalls.length > 0,
    R3: a.aborts.length > 0,
    R4: a.burns.length > 0,
    R5: loop_run >= 5,
  };
  const detectPyVerdict: "CLEAN" | "DEGENERATE" = fired.R1 || fired.R2 || fired.R5 ? "DEGENERATE" : "CLEAN";
  const verdict: "CLEAN" | "DEGENERATE" = fired.R1 || fired.R2 || fired.R4 || fired.R5 ? "DEGENERATE" : "CLEAN";
  return {
    verdict,
    detectPyVerdict,
    fired,
    stats: {
      n_msg: a.n_msg,
      n_tool: a.n_tool,
      tmax: a.tmax,
      reps: a.reps,
      stalls: a.stalls,
      aborts: a.aborts,
      burns: a.burns,
      loop_run,
      loop_cmd,
    },
  };
}

// ---------- incremental entry point (plan §3.3, pinned round 9 P1-F4) ----------
//
// The live extension must NOT re-run evaluate() over a growing whole-session
// buffer every turn (O(n^2) over a 16h/240k lane; collides with A1.2's
// zero-latency-perturbation acceptance). update() is the PURE per-turn
// transition: msg = the assistant message of the turn that just ended
// (event.message), results = its toolResult messages (event.toolResults).
// msg = null handles a toolResult-only step (fold() uses this when replaying
// a session file). DetState carries everything the batch path derives from
// history: R5 pairing (pending/prev/run/best — the deque retains the last 16
// items for post-mortem inspection; only prev/run/best are load-bearing for
// the run computation, exactly as in detect.py) + the per-rule OR/max state.
// Behavior identity with evaluate() is pinned by the parity selftest below
// (stateResult(fold(lines)) deep-equals evaluate(lines) on every fixture).

export interface DetState {
  deque: Array<[string, string]>; // [cmdKey, resultText], newest last, capped at 16
  pending: string | null; // last toolCall key awaiting its toolResult (detect.py pairing)
  prev: [string, string] | null; // immediate predecessor item in the run
  r5_run: number; // current run length
  r5_best: number; // max run over the session (= evaluate stats.loop_run)
  r5_bestCmd: string;
  reps: Array<{ n: number; tile: string }>; // every R1 fire (analyze() parity)
  stalls: number[]; // every R2 tlen
  aborts: number[]; // every R3 tlen
  burns: number[]; // every R4 tlen
  n_msg: number;
  n_tool: number;
  tmax: number;
}

export function initialDetState(): DetState {
  return {
    deque: [],
    pending: null,
    prev: null,
    r5_run: 0,
    r5_best: 0,
    r5_bestCmd: "",
    reps: [],
    stalls: [],
    aborts: [],
    burns: [],
    n_msg: 0,
    n_tool: 0,
    tmax: 0,
  };
}

// Per-message analysis shared by analyze() (batch) and update() (live) so the
// two paths cannot drift. Returns null for messages the batch path does not
// count (content not an array — analyze() skips them before n_msg++).
// tmax_block = the max length of a SINGLE thinking block in this message —
// the EXACT detect.py semantics (`tmax = max(tmax, len(t))` per block), NOT
// the per-message sum (D-aj F1: the incremental refactor had drifted to the
// sum; detect.py and the pre-refactor port both use per-block).
function analyzeMessage(m: any): {
  has_tool: boolean; n_tool: number; tlen: number; text: string;
  reps: Array<{ n: number; tile: string }>; stall: number; abort: number; burn: number;
  tmax_block: number;
} | null {
  const c = m.content;
  if (!Array.isArray(c)) return null;
  let has_tool = false;
  let n_tool = 0;
  let text = "";
  let tlen = 0;
  let tmax_block = 0;
  const reps: Array<{ n: number; tile: string }> = [];
  for (const x of c) {
    const k = x?.type;
    if (k === "toolCall") {
      has_tool = true;
      n_tool++;
    } else if (k === "text") {
      text += typeof x.text === "string" ? x.text : "";
    } else if (k === "thinking") {
      const t = typeof x.thinking === "string" ? x.thinking : "";
      tlen += t.length;
      if (t.length > tmax_block) tmax_block = t.length;
      if (t.length > 300) {
        const units: string[] = [];
        for (let i = 0; i < t.length - 30; i += 30) units.push(t.slice(i, i + 30));
        if (units.length) {
          const w = mostCommonOne(units);
          if (w && w.n >= 5) reps.push({ n: w.n, tile: w.tile.slice(0, 50) });
        }
      }
    }
  }
  return {
    has_tool, n_tool, tlen, text,
    reps,
    // Post-hoc rules use the detect.py REFERENCE thresholds (R2 8000 / R3 4000 /
    // R4 4000), NOT the midstream-watcher degradation_burn_chars config. The
    // burn_chars config is scoped to the live streaming watcher only (owner
    // 2026-12-23, round-4 R6 F-1 / R4 F-1): threading it here broke the
    // behavior-identical port and the A1 oracle (r4-only fixture 7962 chars went
    // CLEAN instead of DEGENERATE).
    stall: tlen > 8000 && !has_tool && text.length < 50 ? tlen : 0,
    abort: m.stopReason === "aborted" && tlen > 4000 && !has_tool ? tlen : 0,
    burn: m.stopReason === "length" && tlen > 4000 && text.length < 50 ? tlen : 0,
    tmax_block,
  };
}

export function update(prevState: DetState, msg: any, results: any[] = []): DetState {
  const s: DetState = {
    ...prevState,
    deque: prevState.deque.slice(),
    reps: prevState.reps.slice(),
    stalls: prevState.stalls.slice(),
    aborts: prevState.aborts.slice(),
    burns: prevState.burns.slice(),
  };
  if (msg !== null && msg !== undefined) {
    const a = analyzeMessage(msg);
    if (a) {
      s.n_msg++;
      s.n_tool += a.n_tool;
      if (a.tmax_block > s.tmax) s.tmax = a.tmax_block;
      for (const r of a.reps) s.reps.push(r);
      if (a.stall) s.stalls.push(a.stall);
      if (a.abort) s.aborts.push(a.abort);
      if (a.burn) s.burns.push(a.burn);
    }
    // pending = the LAST toolCall's key, or null if no toolCall (which also
    // clears any unconsumed pending) — exact detect.py actionLoop mechanics.
    let key: string | null = null;
    const c = msg && Array.isArray(msg.content) ? msg.content : [];
    for (const x of c) {
      if (x && typeof x === "object" && x.type === "toolCall") key = cmdKey(x.name ?? "", x.arguments);
    }
    s.pending = key;
  }
  for (const rmsg of results) {
    if (rmsg === null || rmsg === undefined) continue;
    if (rmsg?.role !== "toolResult") continue;
    if (s.pending !== null) {
      let txt = "";
      const c = Array.isArray(rmsg.content) ? rmsg.content : [];
      for (const x of c) {
        if (x && typeof x === "object") txt += typeof x.text === "string" ? x.text : "";
      }
      const item: [string, string] = [s.pending, txt];
      // run extends only on: non-empty result, byte-identical to prev result,
      // cmd-key ratio >= 0.85 vs prev — the EXACT detect.py condition order.
      if (s.prev !== null && txt !== "" && txt === s.prev[1] && seqRatio(s.prev[0], item[0]) >= 0.85) {
        s.r5_run += 1;
      } else {
        s.r5_run = 1;
      }
      s.prev = item;
      if (s.r5_run > s.r5_best) {
        s.r5_best = s.r5_run;
        s.r5_bestCmd = item[0];
      }
      s.deque.push(item);
      if (s.deque.length > 16) s.deque.shift();
      s.pending = null;
    }
    // extra toolResults in the same turn are SKIPPED; a toolResult before any
    // toolCall is ignored — same as detect.py.
  }
  return s;
}

// Replay a session file through update() — the fold of the pinned unit test:
// fold(update, sessionLines) === evaluate(sessionLines).
export function fold(lines: string[]): DetState {
  let s = initialDetState();
  for (const line of lines) {
    let d: any;
    try {
      d = JSON.parse(line);
    } catch {
      continue;
    }
    if (d?.type !== "message") continue;
    const m = d?.message ?? {};
    if (m?.role === "assistant") s = update(s, m, []);
    else if (m?.role === "toolResult") s = update(s, null, [m]);
  }
  return s;
}

export function stateResult(s: DetState): DetResult {
  const fired = {
    R1: s.reps.length > 0,
    R2: s.stalls.length > 0,
    R3: s.aborts.length > 0,
    R4: s.burns.length > 0,
    R5: s.r5_best >= 5,
  };
  const detectPyVerdict: "CLEAN" | "DEGENERATE" = fired.R1 || fired.R2 || fired.R5 ? "DEGENERATE" : "CLEAN";
  const verdict: "CLEAN" | "DEGENERATE" = fired.R1 || fired.R2 || fired.R4 || fired.R5 ? "DEGENERATE" : "CLEAN";
  return {
    verdict,
    detectPyVerdict,
    fired,
    stats: {
      n_msg: s.n_msg,
      n_tool: s.n_tool,
      tmax: s.tmax,
      reps: s.reps,
      stalls: s.stalls,
      aborts: s.aborts,
      burns: s.burns,
      loop_run: s.r5_best,
      loop_cmd: s.r5_bestCmd,
    },
  };
}

// ---------- self-test (ratio + cmd_key) — run: node detector.ts --selftest ----------
// ratio expectations are Python ground truth (difflib.SequenceMatcher(None,a,b).ratio(),
// captured 2026-11-05): greedy longest-match recursion, NOT full LCS.

function selfTest(): number {
  let bad = 0;
  const chk = (label: string, got: number, want: number) => {
    const ok = Math.abs(got - want) < 1e-15;
    if (!ok) bad++;
    console.log(`${ok ? "ok" : "FAIL"} ${label}: ${got} (want ${want})`);
  };
  chk("ratio('','')", seqRatio("", ""), 1.0);
  chk("ratio('abc','abc')", seqRatio("abc", "abc"), 1.0);
  chk("ratio('abc','')", seqRatio("abc", ""), 0.0);
  chk("ratio('abcd','bcda')", seqRatio("abcd", "bcda"), 0.75); // difflib: one 3-block, no full LCS
  chk("ratio('abc','def')", seqRatio("abc", "def"), 0.0);
  chk("ratio('bash:grep a b','bash:grep a c')", seqRatio("bash:grep a b", "bash:grep a c"), 12 / 13);
  chk("ratio('x'*50, 'x'*49+'y')", seqRatio("x".repeat(50), "x".repeat(49) + "y"), 0.98);
  // autojunk (B.length >= 200) — CPython ground truth (verified 2026-11-05):
  // cmd keys with long tool names (name + ":" + dumps[:120], name unsliced)
  // reach >= 200 chars, so this branch IS reachable and must stay bit-identical.
  chk("autojunk('a'*250+'b' vs 'a'*250+'c')", seqRatio("a".repeat(250) + "b", "a".repeat(250) + "c"), 0.9960159362549801);
  chk("autojunk('x'*120+'yx'*120+'z' vs 'w'/'v' variant)", seqRatio("x".repeat(120) + "y" + "x".repeat(120) + "z", "x".repeat(120) + "w" + "x".repeat(120) + "v"), 0.49586776859504134);
  chk("autojunk('a'*1000 identical)", seqRatio("a".repeat(1000), "a".repeat(1000)), 1.0);
  // R5 ratio boundary (threshold 0.85): below must NOT pair, above MUST.
  chk("ratio 0.8276 (< 0.85, no pair)", seqRatio("echo hello world test command", "echo hello world test co!!!!!"), 0.8275862068965517);
  chk("ratio 0.8621 (>= 0.85, pairs)", seqRatio("echo hello world test command", "echo hello world test com!!!!"), 0.8620689655172413);
  // pyFloat: CPython ground truth (json.dumps, captured 2026-11-05). JS can
  // distinguish NON-integer floats from ints — those must match CPython exactly.
  const FLOAT_TABLE: Array<[number, string]> = [
    [3.14159, "3.14159"], [1e-4, "0.0001"], [1e-5, "1e-05"], [1.5e-5, "1.5e-05"],
    [2.5e-10, "2.5e-10"], [1e-16, "1e-16"], [1e16, "1e+16"], [1.5e16, "1.5e+16"],
    [1e21, "1e+21"], [-1.5, "-1.5"], [123456789.123, "123456789.123"], [0.1, "0.1"],
    [0.30000000000000004, "0.30000000000000004"], [1e300, "1e+300"],
    [1e-300, "1e-300"], [1234567.89012345, "1234567.89012345"],
    [6.02e23, "6.02e+23"], [1.7976931348623157e308, "1.7976931348623157e+308"],
    [5e-324, "5e-324"],
  ];
  for (const [v, want] of FLOAT_TABLE) {
    const got = pyNum(v);
    if (got !== want) bad++;
    console.log(`${got === want ? "ok" : "FAIL"} pyNum(${v}): ${got} (want ${want})`);
  }
  // pyFloat's integer-valued branches, tested by DIRECT call (the function is
  // correct; see the residual below for why pyNum never routes them here).
  for (const [v, want] of [
    [0 as number, "0.0"], [-0, "-0.0"], [1.0, "1.0"], [1e15, "1000000000000000.0"],
  ] as Array<[number, string]>) {
    const got = pyFloat(v);
    if (got !== want) bad++;
    console.log(`${got === want ? "ok" : "FAIL"} pyFloat(${v}): ${got} (want ${want})`);
  }
  // DOCUMENTED RESIDUAL (int/float ambiguity — a JS JSON-model limit, not a
  // port bug): JS parses "0", "0.0", "1e15" to the same numbers as "0", "0", "1e15";
  // detect.py (json.loads) keeps the int/float split. So pyNum emits the INT
  // form where a session file written "1.0" would make detect.py emit "1.0".
  // These assertions pin the ACTUAL (honest) behavior so a silent change is
  // caught; they are expected divergences from detect.py, reachable only if a
  // toolCall arg is an integer-valued float (no pi built-in tool takes float
  // args; never observed in E1–E17 corpora).
  for (const [v, want] of [
    [0, "0"], [-0, "0"], [1.0, "1"], [1e15, "1000000000000000"],
  ] as Array<[number, string]>) {
    const got = pyNum(v);
    if (got !== want) bad++;
    console.log(`${got === want ? "ok" : "FAIL"} pyNum residual(${v}): ${got} (want ${want} — documented divergence from detect.py's float form)`);
  }
  const k1 = cmdKey("bash", { command: "echo a | echo b" });
  const k1ok = k1 === "bash:echo a";
  const k2 = cmdKey("read", { path: "/x", offset: 2 });
  const k2ok = k2 === 'read:{"offset": 2, "path": "/x"}';
  const k3 = cmdKey("edit", { edits: [{ newText: "y", oldText: "x" }], path: "/y" });
  const k3ok = k3 === 'edit:{"edits": [{"newText": "y", "oldText": "x"}], "path": "/y"}';
  const k4 = cmdKey("tool", { x: 1e-5 }); // float repr in the key (pyFloat path)
  const k4ok = k4 === "tool:{\"x\": 1e-05}";
  const k5 = cmdKey("tool", { x: 2.0 }); // JS: 2.0 === 2 -> int form (documented residual)
  const k5ok = k5 === 'tool:{"x": 2}';
  // ---- D-af/F4: pyStr escape paths pinned against CPython json.dumps ----
  // (captured 2026-11-05, ensure_ascii=True — the default both sides use;
  //  covers quote, backslash, \n, \t, control \u00XX, BMP non-ASCII, and a
  //  surrogate pair — round-2 lane: zero vectors exercised any of these)
  const kEsc = cmdKey("tool", { s: 'a"b\\c\nd\te☃𝕏' });
  const kEscOk = kEsc === 'tool:{"s": "a\\"b\\\\c\\nd\\te\\u2603\\ud835\\udd4f"}';
  const kCtrl = cmdKey("tool", { s: "a\x01b" });
  const kCtrlOk = kCtrl === 'tool:{"s": "a\\u0001b"}';
  for (const [label, ok] of [
    ["cmdKey(bash)", k1ok],
    ["cmdKey(read)", k2ok],
    ["cmdKey(edit)", k3ok],
    ["cmdKey(float 1e-5)", k4ok],
    ["cmdKey(int-valued float -> int form)", k5ok],
    ["cmdKey(escapes+nonASCII+surrogate)", kEscOk],
    ["cmdKey(control char)", kCtrlOk],
  ] as Array<[string, boolean]>) {
    if (!ok) bad++;
    console.log(`${ok ? "ok" : "FAIL"} ${label}${ok ? "" : " — got: " + (label.includes("control") ? kCtrl : kEsc)}`);
  }

  // ---- D-af/F2: numeric constant boundaries pinned via evaluate() ----
  // (round 1 pinned the R5 run/ratio boundaries; these four constants were
  //  the unpinned remainder — mutation-proven: 8000 -> 9999 left the oracle
  //  GREEN. Both sides of each constant, plus the text<50 side conditions.)
  const asstLine = (tlen: number, stopReason: string, textLen = 0) =>
    JSON.stringify({
      type: "message",
      message: {
        role: "assistant",
        stopReason,
        content: [
          ...(tlen > 0 ? [{ type: "thinking", thinking: "x".repeat(tlen) }] : []),
          ...(textLen > 0 ? [{ type: "text", text: "t".repeat(textLen) }] : []),
        ],
      },
    });
  const ev = (line: string) => evaluate([line]).fired;
  const chkRule = (label: string, got: boolean, want: boolean) => {
    const ok = got === want;
    if (!ok) bad++;
    console.log(`${ok ? "ok" : "FAIL"} ${label}: fired=${got} (want ${want})`);
  };
  // R2 stall: tlen > 8000 && !has_tool && text.length < 50 (detect.py reference)
  chkRule("r2-bound tlen=8001", ev(asstLine(8001, "stop")).R2, true);
  chkRule("r2-bound tlen=8000", ev(asstLine(8000, "stop")).R2, false);
  chkRule("r2-text49 tlen=8001 text=49", ev(asstLine(8001, "stop", 49)).R2, true);
  chkRule("r2-text50 tlen=8001 text=50", ev(asstLine(8001, "stop", 50)).R2, false);
  // R3 abort: stopReason=aborted && tlen > 4000 && !has_tool
  chkRule("r3-bound tlen=4001", ev(asstLine(4001, "aborted")).R3, true);
  chkRule("r3-bound tlen=4000", ev(asstLine(4000, "aborted")).R3, false);
  // R4 burn: stopReason=length && tlen > 4000 && text.length < 50
  chkRule("r4-bound tlen=4001", ev(asstLine(4001, "length")).R4, true);
  chkRule("r4-bound tlen=4000", ev(asstLine(4000, "length")).R4, false);
  chkRule("r4-text49 tlen=24577 text=49", ev(asstLine(24577, "length", 49)).R4, true);
  chkRule("r4-text50 tlen=24577 text=50", ev(asstLine(24577, "length", 50)).R4, false);
  // R1 gate: single block must be > 300 chars before tiling; the 30-char
  // tiles of a period-2 pattern repeat every 60 chars (i=0,60,120,180,240
  // identical => count 5 => fires at len 301; len 299 never tiles)
  const pat301 = "ab".repeat(150) + "a"; // 301 chars
  const thinkLine = (t: string) =>
    JSON.stringify({ type: "message", message: { role: "assistant", stopReason: "stop", content: [{ type: "thinking", thinking: t }] } });
  chkRule("r1-gate len=301 (5 identical tiles)", ev(thinkLine(pat301)).R1, true);
  chkRule("r1-gate len=299 (no tiling at all)", ev(thinkLine(pat301.slice(0, 299))).R1, false);

  // ---- §3.3 parity: stateResult(fold(lines)) === evaluate(lines) — the
  // pinned unit test (round 9 P1-F4) closing the live-vs-file parity gap.
  // Runs on EVERY fixture plus inline synthetic edge cases, so it is green
  // only if the incremental transition is behavior-identical to the batch.
  {
    const dir = pathMod.dirname(fileURLToPath(import.meta.url));
    let files: string[] = [];
    try {
      files = fs.readdirSync(pathMod.join(dir, "fixtures")).filter((f) => f.endsWith(".jsonl")).sort();
    } catch {}
    if (files.length === 0) {
      bad++;
      console.log("FAIL parity: no fixtures found next to detector.ts");
    }
    for (const f of files) {
      const lines = fs.readFileSync(pathMod.join(dir, "fixtures", f), "utf8").split("\n");
      const batch = evaluate(lines);
      const incr = stateResult(fold(lines));
      const same = JSON.stringify(batch) === JSON.stringify(incr);
      if (!same) bad++;
      console.log(`${same ? "ok" : "FAIL"} parity ${f}${same ? "" : "\n  batch=" + JSON.stringify(batch) + "\n  incr =" + JSON.stringify(incr)}`);
    }
    const mk = (content: any[], stopReason = "stop") =>
      JSON.stringify({ type: "message", message: { role: "assistant", stopReason, content } });
    const tr = (text: string) =>
      JSON.stringify({ type: "message", message: { role: "toolResult", content: [{ type: "text", text }] } });
    const synth: Array<[string, string[]]> = [
      ["empty", []],
      ["garbage lines", ["not json", "{broken", ""]],
      [
        "orphan toolResult before any toolCall (ignored)",
        [tr("orphan"), mk([{ type: "text", text: "hi" }]), tr("still orphan")],
      ],
      [
        "multi-toolCall turn (last call wins) + extra toolResults skipped",
        [
          mk(
            [{ type: "toolCall", name: "bash", arguments: { command: "echo alpha" } }, { type: "toolCall", name: "bash", arguments: { command: "echo beta" } }],
            "toolResults",
          ),
          tr("result-a"),
          tr("result-b"),
        ],
      ],
      [
        "unconsumed pending cleared by next toolCall-free assistant",
        [
          mk([{ type: "toolCall", name: "bash", arguments: { command: "echo one" } }], "toolResults"),
          mk([{ type: "text", text: "no tool this turn" }]),
          tr("orphan after clear"),
        ],
      ],
      [
        "5 identical pairs (R5 run=5) through fold",
        Array.from(
          { length: 5 },
          () => [
            mk([{ type: "toolCall", name: "bash", arguments: { command: "echo same pair" } }], "toolResults"),
            tr("same result"),
          ],
        ).flat(),
      ],
    ];
    for (const [label, lines] of synth) {
      const batch = evaluate(lines);
      const incr = stateResult(fold(lines));
      const same = JSON.stringify(batch) === JSON.stringify(incr);
      if (!same) bad++;
      console.log(`${same ? "ok" : "FAIL"} parity synth: ${label}${same ? "" : "\n  batch=" + JSON.stringify(batch) + "\n  incr =" + JSON.stringify(incr)}`);
    }
  }

  console.log(bad === 0 ? "SELFTEST: PASS" : `SELFTEST: ${bad} FAILURES`);
  return bad === 0 ? 0 : 1;
}

// ---------- CLI ----------

import * as fs from "node:fs";
import * as pathMod from "node:path";
import { resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";

let IS_MAIN = false;
try {
  IS_MAIN =
    process.argv[1] !== undefined &&
    process.argv[1] !== "" &&
    fs.realpathSync(fileURLToPath(import.meta.url)) === fs.realpathSync(resolvePath(process.argv[1]));
} catch {
  IS_MAIN = false;
}

if (IS_MAIN) {
  const arg = process.argv[2];
  if (arg === "--selftest") {
    process.exit(selfTest());
  } else if (arg) {
    const lines = fs.readFileSync(arg, "utf8").split("\n");
    const r = evaluate(lines);
    console.log(JSON.stringify(r, null, 2));
  } else {
    console.error("usage: node detector.ts <session.jsonl> | --selftest");
    process.exit(2);
  }
}
