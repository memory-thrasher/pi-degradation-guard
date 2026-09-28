# Implementation Plan — Agent-Assisted Development Standards

Implements the process described in `process-standards-export/` in this environment.
Tooling-first: what to install, what to create, where it lives, and how each piece is
proven to work before it is trusted (per `10-verification-and-measurement.md`: a clean
result from an unverified detector is evidence of nothing).

## Status (2025-07-28)

**Phase 0 + Phase 1 COMPLETE and acceptance-tested:**
- Qdrant running (docker, 127.0.0.1:6333, volume qdrant-data, verified NI=10).
- palazzo v0.14.2 built (~/src/palazzo), three user units running and enabled
  (6334/6335/6336, Nice=10), MCP endpoint installed (11 tools, `local-mcp_palace_*`).
- Acceptance tests passed: store/find round-trip; supersede (default find hides old
  point, `include_superseded` shows both with reason); delete without reason refused;
  export count == stats (with `include_superseded=true`); seeding idempotent via 0.95
  dedup (10/10 duplicates returned on re-seed); no egress (loopback-only);
  find-before-store gate verified in the extension (block pre-search, pass post-search).
- Calibration published (all three environments): answerable 0.63–0.80, unanswerable
  0.37–0.51 → thresholds ≥0.60 real / 0.52–0.60 marginal / <0.52 nothing.
  (`~/.local/share/agentmem/calibration.md`)
- Hot layer v1 written (`~/.pi/agent/AGENTS.md`); backup timer armed (daily);
  first durable memories stored, including the qdrant-entrypoint and sort/awk traps.
- Known deviation: built from `main` (v0.14.2) — no v0.14.2 git tag exists; latest
  release tag is v0.14.0.

**Phase 2 (sandbox + execution safety) COMPLETE except OOM helper install:**
- `jail.sh` (bwrap, private PID ns, ro root, writable workdir+memdir, --net-off,
  pidfile lineage): verified — workdir writable, /etc + home RO, /root invisible,
  net cut by flag, shared by default.
- `run-capped` (ulimit -v cap, stdbuf line-buffering, oom_score_adj=1000 volunteer,
  no nesting): verified — 1 GB cap kills a 2 GB allocation (MemoryError).
- sandbox extension (example + `@anthropic-ai/sandbox-runtime` 0.0.26 + global
  sandbox.json with network allowlist + denyRead of credential files): verified in
  real headless pi sessions — /etc RO, allowed domain 200 / unlisted 403.
- **Upstream bug found and fixed**: sandbox-runtime's mandatory deny paths for
  non-existent files made bwrap create 0-byte 0444 placeholder FILES on the live
  host (polluting projects; second run then fails: 'Can't mkdir parents: Not a
  directory'). Fix: `patch-sandbox-runtime.sh` (postinstall, marker
  SANDBOX-RUNTIME-EXISTENCE-FIX) filters mandatory deny paths to existing ones;
  `sanitizeDenyPaths()` in index.ts does the same for config entries. Verified:
  two consecutive runs, zero files created. Fake files from the first run removed
  from this project dir. Finding stored in memory (room: sandbox).
- `guard` extension (kill-by-pattern/pkill/killall refused; git push gated behind
  /push-authorized; bare experiment-script invocations refused in favor of
  run-capped; pre-read secret-scan of reports/ + subagent-output/): 12/12 stub
  tests pass, including a real-credential dirty-report block.
- `secret-scan.sh` (scan + redact; values never printed; exit 1 on hit) and
  `secrets-scan.list` (0600, the 4 live credential values extracted without
  printing): verified with dirty/clean fixtures.
- OOM protector: `oom-protect-priv.sh` installed root:root 0755 (user, via
  `sudo install -D`), `oom-protect.sh` + 30 s user timer enabled. Verified:
  first run set all three pi sessions + the shell session to oom_score_adj=-500;
  timer fired under systemd, exit 0, 200 ms.

**Remaining:** OOM helper install, Phase 3 (audit-run), Phase 4
(beat/monitor/cost-guard/notify), Phase 5 (compact-capture), Phase 6
(preflight-count/idem-check/oracle/test-falsify/checker-lib — secret-scan and
the report-copy half of 8.1 already done), Phase 7 (adoption sweep).

---

## 1. Environment survey (verified 2025-07)

| Capability | Status |
|---|---|
| pi 0.87.1 (extension system, `tool_call` blocking, `session_before_compact`, `registerTool`, `--print/--mode json` headless) | ✅ installed |
| Example extensions: `sandbox` (bwrap-based), `subagent`, `notify`, `custom-compaction`, `permission-gate`, `protected-paths`, `git-checkpoint` | ✅ in package |
| bwrap (unprivileged user namespaces, `unprivileged_userns_clone=1`) | ✅ works |
| llama.cpp router on `127.0.0.1:8000`, 4 slots | ✅ running |
| Local model families: **Qwen** (3.5-4B ×4, 3.8-27B Q4/Q8, adi-9b), **Mistral-Small-3.1-24B**, stable-code-3b | ✅ two families, zero egress |
| External auth: `anthropic` (default model claude-opus-4-8), `openai`, `xai` | ✅ in auth.json |
| MCP: `ddg-search` | ✅ installed |
| Postgres 16 local, tmux, flock, setsid, notify-send, docker, cgroup2, swap 64.8G | ✅ |
| Python 3.12 (no numpy/scipy), Node 25, git, jq, rg, fd, cargo 1.95, docker | ✅ |
| Memory store (palazzo v0.14.2 + Qdrant) | ❌ to deploy (see §3) |
| All extensions, scripts below | ❌ must create |

**Model assignments (two families, per `03`):**
- Family A: `llama.cpp` Qwen3.8-27B (heavy lanes), Qwen3.5-4B (cheap lanes)
- Family B: `llama.cpp` Mistral-Small-3.1-24B
- Countersign / fallback-ladder external: `anthropic`, `xai`, `openai` (03 failure ladder step 3; cross-family dismissals)
- Monitor tier (07): Qwen3.5-4B local (zero cost) — external flash tier only if local proves inadequate

**Disk note:** `/` at 83% used (64G free). Disk-watch is not optional; it is phase 1.

---

## 2. Phase 0 — Installs (concrete)

Memory is handled by **palazzo** (github.com/calibrae/palazzo, MIT, v0.14.2) — a Rust
MCP memory server whose semantics match `05`/`06` clause-for-clause (evaluation in §3.1).
It replaces the originally-planned custom SQLite service, and with it installs 1, 2, 3
(sqlite3, Ollama, sqlite-vec). **Postgres is not used for memory**: palazzo's backend is
Qdrant (auto-creates its collection at first boot). Keeping postgres for this would mean
hand-building every semantic palazzo already ships (§3.1 table).

```bash
# Qdrant (palazzo's store) — docker, localhost-bound, one named volume
docker run -d --name qdrant --restart unless-stopped \
  -p 127.0.0.1:6333:6333 -v qdrant-data:/qdrant/storage qdrant/qdrant

# palazzo — build from the v0.14.2 tag with the local cargo (prebuilt v0.14.0
# release binaries exist as fallback). Default feature = fastembed: local ONNX
# nomic-embed-text-v1.5-Q (INT8, 768-dim), no Ollama, no python.
git clone --depth 1 --branch v0.14.2 https://github.com/calibrae/palazzo /opt/src/palazzo
cd /opt/src/palazzo && cargo build --release    # → target/release/palazzo (~28 MB)

# sandbox-runtime for the bwrap bash sandbox extension (NOT memory — phase 2)
cd ~/.pi/agent/extensions/sandbox && npm install   # after copying the example (phase 2.1)
```

sudoers (OOM protector, phase 2.5 — NOT memory). One line in `/etc/sudoers.d/agent-oom`,
validated with `visudo -cf /etc/sudoers.d/agent-oom` before install:

```
sid ALL=(root) NOPASSWD: /usr/local/lib/agent-tools/oom-protect-priv.sh
```

The helper is root-owned 0755 and only writes `oom_score_adj` for PIDs it resolves from
the tmux/pi process tree — never from a caller-supplied pattern.

**No other MCP servers are needed.** palazzo itself is the memory MCP server (Streamable
HTTP); pi's already-installed mcp gateway connects to it by URL.

---

## 3. Phase 1 — Memory stack (`05`, `06`) — palazzo

### 3.1 Evaluation of palazzo (why adopt)

palazzo (Rust, ~6.5k LOC, single binary) is effectively the reference implementation
the standards packet was extracted from — its schema is literally the 05 taxonomy:

| Standard (doc) | palazzo |
|---|---|
| 4-level taxonomy: category / wing / room / hall (05) | identical facet schema, keyword-indexed, `palace_taxonomy` dump for the drift sweep |
| Supersede, never overwrite; reason recorded (05) | `palace_supersede`: new point + `valid_until` / `superseded_by` / `superseded_reason` on the old |
| Search hides superseded; explicit flag for archaeology (05/06) | default `palace_find` excludes past `valid_until`; `include_superseded: true` surfaces the timeline |
| Deletion human-gated (06) | `palace_delete` / `palace_delete_by_filter` require `confirm: true` + `reason`, WAL-logged; vectors unrecoverable (documented); filter variant is two-step dry-run → `expected_count` |
| Near-verbatim dedup ~0.95, and the warning that dedup is not the defence (06) | 0.95 cosine + exact-text check at write; `palace_check_duplicate` probe; find-before-store stays a discipline (enforced in 3.4) |
| Provenance: session, source, timestamps (05) | `session`, `source_file`, `timestamp` + optional original `event_time` on every point |
| Local embeddings, no egress (05) | fastembed ONNX `nomic-embed-text-v1.5-Q` (INT8, 768-dim, 8192 ctx) in-process; egress audit of src/ found only localhost/Qdrant/Ollama URLs (the rest are OAuth test fixtures); one-time ~110 MB model download into `FASTEMBED_CACHE_DIR` |
| Bulk paths bypassing the conversation (05) | `POST /ingest` (NDJSON, 64 MiB cap) + `palace_store_batch` (256/call, per-item dedup) |
| Export streams whole collection, one record per line (06 backups) | `GET /export` NDJSON stream, optional filters (incl. vectors) |
| Append-only mutation log (05) | `PALAZZO_WAL` JSONL, every mutation incl. deletions |
| Per-environment collection (05) | one `COLLECTION` per instance → three instances, one Qdrant (§3.2) |
| MCP-native for pi | Streamable HTTP (or stdio); pi's installed mcp gateway connects by URL |
| Score/rank discipline extras | `recency_half_life_days` re-rank, `event_time` filtering — opt-in, default pure cosine |

Risks accepted / mitigated:

- **No auth, no TLS** (their own warning): bind `127.0.0.1` (the default), single-user
  host, `PALAZZO_ALLOWED_HOSTS` left at default. Never expose the port. `PALAZZO_AUTH`
  (email/token) exists in v0.14 if multi-user ever arrives.
- **Qdrant is a second daemon**: one docker container, one volume, `restart
  unless-stopped`; palazzo auto-creates its collection at first boot and tolerates
  Qdrant being down at its own boot (health poller reports it).
- **3 instances ≈ 3 GB resident** (fastembed model per process): 93 GiB host — fine.
  (Alternative: one Ollama + three ~30 MB palazzo processes; rejected — reintroduces
  the Ollama service we are avoiding.)
- **Hard-delete approval gate**: pi runs with prompts bypassed, so per 06 the gate is
  carried in the hot layer as a hard constraint ("`palace_delete*` only on explicit
  human instruction in this session, with a reason") on top of the confirm/reason
  parameters and the WAL audit trail.
- **Third-party trust**: source is small enough to read (14 files, ~6.5k LOC); egress
  audited; built from the v0.14.2 tag with the local cargo rather than running a
  downloaded binary.

### 3.2 Deployment (one Qdrant, three environments)

- Qdrant docker container per phase 0 — `127.0.0.1:6333` only, volume `qdrant-data`.
- Three `palazzo serve` instances as systemd **user** units (no root beyond docker;
  their `install.sh` is a root/system-service variant, so write three small user units):

| unit | port | COLLECTION | WAL |
|---|---|---|---|
| `palazzo-interactive.service` | 127.0.0.1:6334 | `mem-interactive` | `~/.local/share/agentmem/wal-interactive.jsonl` |
| `palazzo-loop.service` | 127.0.0.1:6335 | `mem-loop` | `~/.local/share/agentmem/wal-loop.jsonl` |
| `palazzo-audit.service` | 127.0.0.1:6336 | `mem-audit` | `~/.local/share/agentmem/wal-audit.jsonl` |

  Shared: `QDRANT_URL=http://127.0.0.1:6333`, `FASTEMBED_CACHE_DIR=~/.cache/fastembed`
  (one 110 MB model download, three processes), `Restart=on-failure`, `RUST_LOG=palazzo=info`.
- pi wiring: `mcp({action:"install", url:"http://127.0.0.1:6334/mcp"})` for interactive
  sessions; loop/audit briefs point their sessions at 6335/6336. The hot layer states
  explicitly which collection is this environment's and that the others are out of scope
  (05 isolation rule).

### 3.3 Calibration (06 score thresholds — before trusting any search)

Run 10 known-answerable + 10 known-unanswerable `palace_find` queries per collection;
publish the two score ranges in the hot layer. Until calibrated, the published table
says "uncalibrated — treat all hits as marginal." (06: there is no relevance floor; the
top hit on an unknown topic still scores ~0.5.)

### 3.4 pi-side discipline — extension `~/.pi/agent/extensions/memory/` (small)

palazzo supplies the tools (`palace_find`, `palace_store`, `palace_recall`,
`palace_supersede`, `palace_check_duplicate`, `palace_status`, `palace_taxonomy`); the
extension only adds what palazzo cannot:

- **find-before-store, enforced**: `palace_store` / `palace_store_batch` calls are
  blocked until a `palace_find` has run in the current session (session state; 06 —
  dedup catches near-verbatim only, ~0.85 paraphrases sail through).
- `/mem-calibrate` — runs the 3.3 sweep, updates the hot-layer numbers.
- `/mem-backup` + `mem-backup.timer` (systemd user timer): `curl /export` per
  collection → `~/.local/share/agentmem/backups/<env>-YYYYMMDD.ndjson`, keep 30.
  (06: backed up like any production datastore; not reproducible from anywhere else.)
- The 06 memory-write template (fact / mechanism / how-to-apply / how-verified /
  invalidation / related) lives in the hot layer as instruction, not code.
- Room-list discipline (05 taxonomy drift): `palace_taxonomy` reviewed periodically;
  in-use rooms published in the hot layer; reuse before minting.

### 3.5 Hot layer (05 layer 1)

`~/.pi/agent/AGENTS.md` (auto-loaded by pi in every session). Strict promotion
criterion: a line earns its place **only** if it must be in every session unprompted.
Initial content: the five carry-most-value ideas (README), memory access cycle
(search-before-investigate / write-in-same-session / supersede-never-overwrite),
the hard-delete rule, containment honesty statement (phase 2.4), secret-hygiene rules,
kill-by-pid-only rule, score table (3.3), in-use room list, pointers to the detailed
files below. Target: ≤ ~150 lines.

**Do-not-regrow rule:** new durable knowledge → store, never the hot file (05).

---

## 4. Phase 2 — Sandbox & execution safety (`04`)

### 4.1 Bash jail — adopt the `sandbox` example extension

Copy `examples/extensions/sandbox/` → `~/.pi/agent/extensions/sandbox/`, `npm install`,
then `.pi/sandbox.json` (project) with:

```json
{
  "enabled": true,
  "network":  { "allowedDomains": ["localhost","127.0.0.1","registry.npmjs.org","*.npmjs.org",
                                   "pypi.org","*.pypi.org"], "deniedDomains": [] },
  "filesystem": {
    "denyRead":   ["~/.pi/agent/auth.json", "~/.ssh", "~/.aws", "~/.gnupg"],
    "allowWrite": [".", "/tmp/agent-scratch", "~/.local/share/agentmem"],
    "denyWrite":  ["~/.pi/agent", ".env", "*.pem", "*.key"]
  }
}
```

- Credentials **absent, not forbidden**: denyRead on the credential files + the jail
  launcher (4.2) does not mount anything else.
- Nested-sandbox note (04 lesson): bwrap-inside-bwrap is denied — the sandbox extension
  is the only boundary; record that in the hot layer so nobody re-enables a second one.

### 4.2 `tools/jail.sh` — launcher for headless loop runs (reviewers, monitors)

bwrap invocation: `--ro-bind / /` (system RO), `--bind <workdir> <workdir>` (RW),
`--bind ~/.local/share/agentmem` (RW, memory store), `--dev`, `--proc`,
`--unshare-pid --unshare-ipc --unshare-uts --unshare-ns`, network kept (04 permits
low-blast-radius outbound), `--die-with-parent`, and **inherited address-space ceiling**:
`ulimit -v $((8*1024*1024))` (8G, measured-generous per 04's "set it generously" — one
runtime needed 4× its heap) before `exec`. Writes `PIDFILE` for lineage (phase 5).
The agent's instructions state honestly: no secondary sandbox; writable reach = mounts.

### 4.3 `tools/run-capped` — wrapper for exploratory scripts (04 layer 2)

```
usage: run-capped [--mem GB] [--] command...
```
- `ulimit -v` default 4G, overridable per call
- `stdbuf -oL -eL` (unbuffered so partial output survives a kill)
- child `oom_score_adj=1000` (offender volunteers as victim — the privilege asymmetry in 04)
- **no default timeout** (the calling harness supplies one)
- refuses to run if the command is itself `run-capped` (no nesting)

### 4.4 Pre-execution gate — extension `~/.pi/agent/extensions/guard/` (04 layer 1)

`tool_call` handler on `bash`:
- denies **bare invocation** of files under `tools/experiments/`, `*/scratch/`, `jobs/*/`
  (narrow patterns per 04) → returns the corrected command through `run-capped`
- denies `pkill`/`killall` and pattern-`kill` without an explicit recorded PID
  argument (11: never kill by pattern; 11: self-match bites)
- denies `git push` (01: publishing is a separate deliberate act) — requires the
  human to run it, or an explicit `/push-authorized` session flag
- on `read` of any file under `reports/` or `subagent-output/`: run `tools/secret-scan`
  first (phase 6.1) and redact hits in the returned content (08: scan before reading)
- hooks are fast, always exit 0, and say *why* + the corrected command (04)

### 4.5 OOM protector (04 layer 4) — `tools/oom-protect` + systemd user timer

- `tools/oom-protect.sh`: sets `oom_score_adj=-500` for the tmux server, all `pi`
  processes, and this shell's session leader.
- **Lowering** requires privilege: the sudoers line from phase 0
  (`/etc/sudoers.d/agent-oom`: `sid ALL=(root) NOPASSWD: /usr/local/lib/agent-tools/oom-protect-priv.sh`)
  plus a minimal root-owned 0755 helper that does the `echo -500 > /proc/PID/oom_score_adj`
  writes for PIDs resolved from the tmux/pi process tree only.
- Kept in its **own** timer (`oom-protect.timer`, 30s), deliberately not folded into
  any other timer (04: the folded timer was once deleted, silently removing protection).
- Swap already exists (64.8G) — 04's "add swap" is satisfied; record it.

### 4.6 Process hygiene (11)

- Long children launched via `tools/jail.sh` or `setsid` with **PIDFILE written at
  launch**; every stop operation takes that PID. Elapsed-time sanity check before any kill.
- Scratch: orchestrator assigns `<scratch>/<run-id>/<worker-id>/` per worker; every
  scratch path carries the worker identity (11 parallel-worker collisions).

---

## 5. Phase 3 — Parallel adversarial audit (`03`)

### 5.1 `tools/audit-run` — reviewer launcher (create)

```
audit-run --round N --base <ref> --scope <paths...> --findings-prev <file> \
          --state <loop-state-file> [--lanes R1..R7] [--families A:B]
```
- Spawns 4–6 reviewers **in parallel**, each a headless `pi --print` under
  `tools/jail.sh` with a **role prompt verbatim from 03** (R1–R7 + rotated lenses stored
  in `prompts/roles/*.md`), and per-reviewer inputs: scope **paths**, `git diff <base>..HEAD`,
  previous round's findings, resource-safety rules, "clean lane reports NO FINDINGS",
  and a **status trailer requirement** (`END-OF-REVIEW <lane> <hash-of-diff-reviewed>`).
- Family split: odd lanes → Family A (Qwen3.8-27B), even → Family B (Mistral-24B);
  `--families` overrides. A round where one family is unreachable runs the failure
  ladder (retry ×2 → alternate capture path `--mode json` → **stop the loop and
  notify**; no silent single-family proceeds).
- Capture validation: empty/truncated capture (missing trailer, or trailer hash ≠ diff
  hash) is **never a clean pass** — retry per ladder (12: capture reliability).
- Writes `findings/round-N/<lane>.md` + machine-readable `findings/round-N/summary.json`
  (lane, family, model-that-answered — 12: record the actual model — status, findings).

### 5.2 Adjudication artifacts (create templates)

- `loop-state/decisions.md` — every dismissal: one-line evidence (query/log/schema
  line) + for high-severity: the **cross-family countersign** (put the refutation to a
  reviewer from the other family; record its answer).
- `loop-state/overrides.md` — any adjudicator override of an established rule must
  **quote the rule's original rationale** (03 Chesterton's-fence check); unfindable
  rationale is itself a finding.
- `loop-state/state.json` — 02/13 state file: mandate verbatim, workstream/wave table,
  banked commits, round results, open owner decisions. **On disk, survives compaction.**

### 5.3 Loop protocol (encoded in `tools/audit-run --loop` + the state file)

audit → adjudicate → apply → commit → re-audit until clean → **oracle** (curated subset
run, `tools/oracle` wrapper around the project's real validation) → next round.
Termination per 03: clean pass **+** rotated-lens clean pass; five rounds since last
fix; owner done; non-transient second-family failure. Closing checklist (6 items, in
order, memory persisted **before** teardown) lives in `loop-state/closing-checklist.md`
and is run item-by-item with a checkbox tick per item.

---

## 6. Phase 4 — Supervision & cost (`07`, `09`)

### 6.1 `tools/beat` — the monitor's single self-contained command (07 durable fix)

```
beat --state <job-state-file> --wait 60 [--cadence <normal-output-gap>]
```
Waits, then prints the **whole** snapshot in one shot:
- output file age vs. observed cadence (quiet > 10× cadence ⇒ STALL flag)
- process liveness + CPU from recorded PID (not pattern)
- phase-appropriate progress counter (from the job-state file the long run writes)
- **disk free** (11: multi-day loops) + free-memory
- cumulative cost (09) if the run is metered
- self-blindness check: source timestamp not advancing ⇒ "SOURCE DEAD" not "quiet"

The monitor brief (template `prompts/monitor.md`) says: run exactly this command in the
foreground; if not terminal, **run the exact same command again**. No separate wait to
background (07: remove the decision point).

### 6.2 Monitor arming — extension `monitor/` + `tools/monitor-launch`

- Any launch expected > 10 min: arming happens **in the same action** — `monitor-launch`
  starts the long job *and* a monitor subagent (fresh `pi --print` loop on
  Qwen3.5-4B) from one script; both PIDs + the monitor's output path recorded in the
  job-state file (13: identifiers recorded at launch).
- Monitor brief carries (07): throughput band, cost/unit, expected completion,
  failure tolerance, concrete escalation thresholds, terminal success/failure
  signatures, credential **locations** not values, what it must NOT do (no kill/restart —
  observe and report only), and escalation-on-state-change-only.
- Death backstop: the subagent extension's exit notification re-checks and re-messages
  the monitor to resume (07).

### 6.3 Cost ceiling — `tools/cost-guard` (09 in-flight enforcement)

- Declared at launch in the job-state file: `ceiling=<n> unit=per-run|per-cycle`.
- `cost-guard --state <file> --interval 60` polls cumulative usage (pi session usage
  JSONL for model cost; API meter for metered work), and on breach **kills by recorded
  PID** and writes the breach into the state file. Platform caps are the backstop, not
  the plan.
- **Preflight rule (09):** no metered run launches without the expected call count
  **derived from a real count of the iteration domain**, quoted in the launch message.
  `tools/preflight-count` template enforces the shape: `count=<n> unit=<...> method=<query>`.
- Full-domain metered runs: explicit sign-off line in the state file before launch.

### 6.4 Notifications (14)

Adopt `notify` example extension (OSC 777/99 + `notify-send` fallback) and extend:
notify on **completion of a work unit** and on **blocking question** — not only failure.
Hook: deny the question action unless a notification was attempted in the last N
minutes (14: notify-then-ask ordering).

---

## 7. Phase 5 — Context lifecycle (`13`)

### 7.1 Pre-compaction capture — extension `compact-capture/`

`session_before_compact` handler (pattern: `custom-compaction` example): spawns a
**detached** process (survives the turn) that serializes `messagesToSummarize`, runs a
cheap local model (Qwen3.5-4B) with a fixed "extract durable findings" prompt, and
writes results to the memory store via `/ingest` (bulk path — bypasses context).
Safety net only; deliberate writing remains the primary path (13/06).

### 7.2 Deliberate compaction

`settings.json`: `reserveTokens` sized so auto-compact lands at ~¼ window; long loops
checkpoint state file at a chosen boundary and `/compact` there (13).

### 7.3 State-file convention (02/13)

`loop-state/state.json` (schema in 5.2) + `loop-state/summary-<date>.md` closing doc
with the mandatory **"what the loop caught that tests could not"** section.
Before declaring any long task done: re-read mandate + owner messages (checklist item in
the hot layer).

---

## 8. Phase 6 — Hygiene & verification tooling (`08`, `10`, `11`, `01`)

### 8.1 `tools/secret-scan` (08)

```
secret-scan --secrets-from <file> --paths <files/dirs...> [--redact-in-place <owned copies>]
```
- Reads credential **values** from the named location at run time (never stored in
  scripts), greps reports/task-outputs/process-listings for the literal, exits non-zero
  on hits, writes a residue ledger entry `loop-state/secret-residue.md` for anything in
  a live transcript (08: report residue, never edit a live transcript in place).
- Wired into the guard extension's `read` hook (4.4) and run before any report is
  attached to a message/ticket.
- **Proven before trusted:** ship a self-test mode that runs against a known-dirty
  fixture and must find it (10/SANITIZATION: a zero from an unverified detector is
  evidence of nothing).

### 8.2 Checker convention (10: "a checking tool must name its target")

`tools/checker-lib.sh` — every verification script sources it and:
- **requires** the target as an argument (no cwd-defaulted targets)
- prints resolved absolute path + file count examined before results
- stamps output with environment + date
Applies to: `secret-scan`, oracle, schema diff, idempotency double-dry-run, prompt
sweep verifier (12: sweep pattern proven against pre-edit text).

### 8.3 Verification harness pieces (10)

- `tools/test-falsify <test-id>`: runs a test with the guarded invariant **deliberately
  broken** (fixture swap); a guard test not observed red at least once is flagged in
  the loop summary.
- `tools/idem-check <transform> <input>`: dry-run → feed dry-run output through a second
  dry-run → must be a no-op; plus structural balance check + residue scan.
- `tools/oracle`: curated-subset validation runner; refuses full-domain metered runs
  without the sign-off line (09); prints the subset + expected cost/time and flags
  material overruns (09: a subset that costs more than projected is itself a finding).
- Prompt-sweep helper (12): given old-value pattern + prompt files + **runtime string
  sources**, verifies pattern matches pre-edit, zero matches post-edit, and counts
  tightenings vs loosenings in a revision.

### 8.4 Repo hygiene (01)

`.gitignore` (by rule, not discipline): `reports/`, `scratch/`, `jobs/*/`, `loop-state/findings/`,
`*.log`, exports/snapshots. `git-checkpoint` example extension adopted for
commit-between-iterations with no push.

### 8.5 Planning tooling (02)

`plan/` directory convention: one authoritative plan doc (version in header),
`plan/patches/` (one script per applied ruling), `plan/consistency-check` (checker-lib
script: version increments, cross-section references, decision-register entries),
`plan/decision-register.md` (process decisions made on the owner's behalf + tension
table + confirm-me flags), `plan/counterpart-claims.md` (asked / tested / silent-dependency
bins). Task-type line ("audit" vs "improvement") is the first line of every plan.

### 8.6 Issue tracking

No external tracker is configured here (no GITHUB_TOKEN). Tickets live as
`loop-state/tickets/*.md` with the 14 field discipline (problem / approach /
numbered checkable acceptance criteria; roles not people; transitions last). Revisit if
a tracker is adopted later.

---

## 9. Phase 7 — Adoption sweep & calibration

1. Write `~/.pi/agent/AGENTS.md` hot layer from the strict-promotion list (3.5).
2. Run memory calibration (3.3); publish numbers.
3. **Prove each control** (each item below is an acceptance test, not a hope):
   - sandbox: `! ls ~/.pi/agent/auth.json` inside a session → denied; write to a
     denyWrite path → denied; write to workdir → succeeds.
   - run-capped: an O(N²) fixture at safe sizes shows the growth ratio; at 2× cap the
     child dies with partial (unbuffered) output and the session survives
     (oom_score_adj order observed in `dmesg`/journal).
   - oom-protect: session's `oom_score_adj` reads −500; a sacrificial capped child is
     killed before the session in a controlled memory-pressure test.
   - guard: bare experiment script blocked with corrected command; pattern kill blocked;
     `git push` blocked.
   - audit-run: one round on a fixture with 3 planted defects — both families must run,
     trailer verified; an empty-capture fault-injection is NOT read as clean.
   - beat: kill the source mid-watch → "SOURCE DEAD" appears, not silence.
   - cost-guard: fake breach in test state → kill fires, breach logged.
   - secret-scan: known-dirty fixture → hits found; clean fixture → zero (both directions).
   - compact-capture: force `/compact` mid-task with a planted durable fact → fact
     appears in the store after the sweep.
   - palazzo: `/health` round-trips a real embedded query (capability, not handshake);
     store → find returns the point with a score; `palace_supersede` → default find
     returns only current, `include_superseded` returns both with reason;
     `palace_check_duplicate` catches a ≥0.95 near-verbatim and does NOT catch a ~0.85
     paraphrase (06's measured gap); `palace_delete` without `reason` → refused;
     `GET /export` line count equals `palace_status` total and the NDJSON round-trips
     through `POST /ingest` into a scratch collection; one store+find observed under
     `ss` touches only `127.0.0.1:6333` (no egress).
4. Record reviewer-family strengths per surface (03: "measure it on your own surface
   and record what you find") in the memory store as the loop's first durable learning.

---

## 10. Layout summary

```
~/.pi/agent/AGENTS.md                     # hot layer (tiny, strict promotion)
~/.pi/agent/extensions/
  sandbox/            # adopted example + .pi/sandbox.json (bwrap bash jail)
  memory/             # find-before-store enforcement, /mem-calibrate, /mem-backup
  guard/              # pre-exec gate, push block, read-time secret scan
  compact-capture/    # session_before_compact → detached store sweep (POST /ingest)
  monitor/            # launch + record monitor subagent, death backstop
  notify/             # adopted example + completion & question notifications
~/.config/systemd/user/
  palazzo-interactive.service  palazzo-loop.service  palazzo-audit.service
  mem-backup.timer  oom-protect.timer
~/.local/share/agentmem/
  wal-interactive.jsonl  wal-loop.jsonl  wal-audit.jsonl   # palazzo WALs
  backups/            # 30-day NDJSON exports (timer)
~/.local/share/agent-tools/ (or /home/sid/projects/pi/tools/)
  jail.sh  run-capped  beat  cost-guard  monitor-launch  preflight-count
  secret-scan  checker-lib.sh  oracle  test-falsify  idem-check
  oom-protect.sh  mem-backup.sh  sweep-prompt.sh
prompts/  (roles R1–R7 + rotated lenses, monitor brief, sweep brief, capture brief)
loop-state/ (state.json, decisions.md, overrides.md, closing-checklist.md,
             summary-*.md, tickets/, secret-residue.md)
plan/     (authoritative plan, patches/, consistency-check, decision-register.md,
           counterpart-claims.md)
docker:   qdrant (127.0.0.1:6333, volume qdrant-data)
etc:      /etc/sudoers.d/agent-oom · /usr/local/lib/agent-tools/oom-protect-priv.sh
```

**Install footprint:** `docker: qdrant` · `palazzo v0.14.2` (cargo build, fastembed
feature — no Ollama, no python, no postgres) · `npm: @anthropic-ai/sandbox-runtime`
(extensions/sandbox) · one sudoers line. Everything else is files we author.

---

## 11. Open questions (owner decisions)

1. **Network egress in the jail:** plan allows localhost + package registries only.
   Confirm the allowed-domain list; 04 permits low-blast-radius outbound (posting a
   message/issue) — none exists here yet; add domains when a channel is chosen.
2. **External family for countersigns:** anthropic (default) proposed; xai/openai as
   fallback ladder. Confirm metered-spend tolerance for the countersign path.
3. **Issue tracker:** local-file tickets assumed (no token configured). Adopt
   GitHub/GitLab later? (Changes 14's transition-ordering and mangle checks.)
4. **Which worktree is the first real loop target?** The plan is repo-agnostic; the
   first audit campaign needs a concrete `--base` and curated oracle subset.

**Resolved:** memory backend = palazzo + Qdrant (supersedes the postgres/SQLite
proposal — §3.1); embeddings = fastembed `nomic-embed-text-v1.5-Q` baked into palazzo
(the HF model `nomic-ai/nomic-embed-text-v1.5`, 768-dim / 8192 ctx — the right pick for
English, CPU, single-host memory work; `BAAI/bge-m3` would be the choice only if
multilingual recall becomes a requirement); sudoers line approved (phase 0).

## 12. Explicit non-goals (this pass)

- No escape-proof hardening (04: the jail stops runaway code, not a determined
  adversary — stated honestly in the hot layer).
- No external memory-sync/replication; single host, local disk, backups on the same host
  + one off-host copy when a remote exists.
- No changes to the llama.cpp server config; the 4-slot router as-is serves both
  families. If reviewer rounds contend for slots, the fix is queueing in `audit-run`,
  not server tuning.
- No model fine-tuning / distillation; reviewer reliability is tracked in the store and
  fed back via lane selection and weight (06), not retraining.
