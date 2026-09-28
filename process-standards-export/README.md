# Agent-Assisted Development Standards

A portable description of how we run LLM-assisted development: how code quality is
defended, how plans become implementations, how parallel adversarial review works,
how agent execution is sandboxed, and — in the most detail — how durable memory is
maintained and accessed.

These documents describe **process**, not product. They were extracted from a working
system and deliberately stripped of every business, client, infrastructure and domain
identifier. Nothing here names a company, customer, repository, host, credential,
dataset, ticket, or person.

## The documents

| File | Covers |
|---|---|
| `01-code-quality.md` | Standards the agent is held to, the traps that produced them, and the data-layer and framework defect classes that pass review |
| `02-planning-and-implementation-loop.md` | Plan-of-record discipline, waves, briefs, oracles, banking, and classifying assumptions about systems you do not own |
| `03-parallel-audit-roles-and-prompts.md` | Multi-family reviewer roles, verbatim prompts, adjudication, termination |
| `04-sandbox-and-execution-safety.md` | Jail model, resource caps, enforcement hooks, blast-radius control, empirically-derived least privilege |
| `05-memory-architecture.md` | The two-layer memory model and why it is shaped that way |
| `06-memory-operations.md` | Day-to-day memory maintenance and access — the operational core |
| `07-agent-supervision.md` | Delegating long runs, monitor briefs, escalation contracts |
| `08-secret-hygiene-in-multi-agent-systems.md` | How credentials propagate through agent reports, and how to stop it |
| `09-cost-control.md` | Preflight budgets, in-flight ceilings, reasoning-budget economics, when to kill a run |
| `10-verification-and-measurement.md` | Vacuous tests, false measurements, sampling bias, and verifying what a review surface actually shows |
| `11-process-and-lifecycle-hazards.md` | Process-matching traps, orphaned children, shared-state collisions, and guarantees voided by a lower layer |
| `12-llm-prompt-engineering.md` | Prompt caching, recalibration sweeps, correction-loop design, guardrail drift, generated-data discipline |
| `13-context-lifecycle.md` | Compaction, resume, and continuity across truncated context |
| `14-communication-and-reporting.md` | Reporting discipline, notifications, issue-tracker hygiene |
| `CHECKLIST.md` | A condensed adoption checklist |
| `SANITIZATION.md` | How this packet was checked before release, and what was found |

## The five ideas that carry most of the value

If you adopt nothing else, adopt these.

1. **Two model families review every change.** Single-model adversarial review converges
   on that model's blind spots. A second family reviewing the same surface through
   divergent role prompts finds a strict superset. This is the single highest-yield
   practice we have measured.

2. **Reviewer output is testimony, not verdict.** An orchestrator adjudicates every
   finding — and every *clean* pass — case by case. Severity labels from reviewers are
   advisory. Dismissing a high-severity finding requires evidence plus a countersign
   from the other model family.

3. **First clean pass is not done.** Termination requires a clean pass *followed by*
   another clean pass with rotated or reframed lenses. Fresh eyes on an apparently
   clean surface have repeatedly found real defects.

4. **Memory is a journal, not a cache.** Durable knowledge is stored once, searched
   before anything is re-derived, and *superseded* rather than overwritten — so current
   truth stays clean while history stays queryable.

5. **Supervision failures outnumber review failures.** Most incidents traced to nobody
   watching a running job, not to nobody reviewing the code. Monitoring is armed in the
   same action that launches the work.

## What is deliberately excluded

- Any business, client, product, or domain specifics.
- Infrastructure identifiers: hostnames, addresses, database names, credentials,
  deployment targets, cloud accounts.
- Repository names, branch names, ticket identifiers, document links.
- People, accounts, and organizational structure.
- Measured figures whose magnitude would disclose operational scale. Where a number
  carried a lesson, it is expressed as a ratio, a shape, or an order of magnitude.

## How to read this

The standards assume an agent with: a shell, file editing, the ability to spawn
subagents, and access to a durable memory store. They do not assume any particular
vendor. Where a capability is named generically ("the memory store", "the issue
tracker"), substitute your own.

Adopt incrementally. The audit loop (03) delivers value immediately on any codebase.
The memory practice (05, 06) compounds — it is worth the most after several months.
