# Memory Architecture

Durable memory is the difference between an agent that improves over months and one that
re-derives the same facts every session. It is also the easiest thing to get wrong: most
attempts become write-only logs that nobody reads.

## The two-layer model

### Layer 1 — the hot layer (always loaded, deliberately tiny)
A single index file loaded into **every** session automatically. It carries only:

- **Standing rules** the agent must obey without being asked.
- **Safety-critical behaviours** whose violation is expensive.
- **Pointers** to the few detailed files that stay live because something references them
  by path.

It must stay small enough to read in full every session without materially consuming the
context budget. Ours is a couple of pages.

**The promotion criterion is strict:** a line earns a place here *only* if it must be in
every session's context **unprompted**. Everything else goes to layer 2. Without a strict
criterion this file grows until it is no longer read carefully — at which point the rules
inside it stop being obeyed, and you have the worst of both worlds.

### Layer 2 — the semantic store (the record, pull-based)
A vector-backed store holding everything durable: root causes, decisions, conventions,
operational traps, run outcomes, reviewer-reliability notes.

It is **the store of record**. When the two layers disagree, this one wins unless the hot
layer is an explicit standing rule.

It is **pull-based**, which is its great weakness: a store nobody queries is a write-only
log. Nearly all the operational discipline in `06-memory-operations.md` exists to make
pulling a habit.

## How the layers came to be

The system began as a file corpus — a hundred-plus markdown memories in a directory. Two
problems emerged:

1. **Only the index was ever loaded**, so the corpus was effectively unsearchable. Knowing
   a fact existed required already knowing it existed.
2. **Nothing ever got corrected.** New files accreted beside stale ones with no
   supersession, so the corpus slowly became a set of mutually contradictory claims with
   no way to tell which was current.

The migration moved every file into the semantic store **verbatim**, preserving frontmatter
and internal links, stamping each with a migration session identifier and its originating
filename as provenance. The originals were moved to an archive directory — still
greppable, no longer indexed. The index file was rewritten down to standing rules plus a
handful of pointers.

**The standing instruction since: do not regrow the file layer.** New durable knowledge
goes to the semantic store. A line is promoted into the hot file layer only against the
strict criterion above.

## Structure and provenance

### Taxonomy
Each memory carries a small set of free-text facets. Ours are a four-level scheme —
roughly *category*, *wing*, *room*, *hall* — where wing is the broad domain, room is the
topic or subsystem, and hall is the kind of knowledge (facts, events, decisions,
discoveries, preferences).

The values are free text by design, but **drift is the main taxonomy risk**. Publish the
in-use room list in the agent's instructions and require reuse before minting a new one.
A taxonomy with two hundred single-use rooms filters nothing.

### Provenance on every point
- The **session** that produced it, so a cluster of related memories can be found together.
- The **source** when migrated or derived from a file.
- **Timestamps**, plus validity markers when superseded.

Provenance is what makes a memory auditable later. "Where did this claim come from?" is
the question you will actually ask in six months.

### Isolation between environments
Each agent environment gets its **own collection**. An interactive assistant and an
autonomous loop should not pollute each other's memory — their working assumptions differ,
and cross-contamination produces confident wrong answers. Say explicitly in each agent's
instructions which collection is theirs and that the others are out of scope.

## The journal property — supersede, never overwrite

**Corrections append.** Superseding stores the corrected memory as a new point and marks
the old one with a validity end, a pointer to its replacement, and a stated reason.

Searches hide superseded points by default; an explicit flag surfaces them for
archaeology.

This is the single most valuable structural property of the store:

- **Current truth stays clean** — a default search never returns the outdated claim.
- **History stays queryable** — you can ask what was believed when a decision was made,
  which is exactly what you need when auditing a bad decision.
- **The reason is recorded** — not just *that* something changed but *why*, which is
  usually the durable lesson.

Overwriting destroys all three. Deleting destroys them and is irreversible.

## Deletion is gated

Hard deletion exists for genuine mistakes — accidental personal data, garbage writes — and
is treated as a destructive operation requiring explicit human approval in the session
where it happens. Vectors are not recoverable; the write-ahead log records that a deletion
occurred but cannot restore the content.

Where an agent runs with permission prompts bypassed, the agent's own instructions must
carry this rule as a hard constraint, because the platform's approval gate does not exist
for it.

## Cost and confidentiality properties worth designing for

- **Embeddings computed locally.** No external API call, no per-write cost, and — more
  importantly for regulated work — **no data egress**. Memory content never leaves the
  host.
- **Bulk paths that bypass the conversation.** A direct ingest endpoint for large imports
  and an export endpoint for backups mean large payloads never pass through the agent's
  context. This matters for both cost and for keeping bulk data out of transcripts.
- **Durability independent of the agent.** The store outlives sessions, host restarts, and
  machine migrations. Ours survived a full machine replacement intact.

## What the store is not

- **Not a code index.** Do not store file structure, paths, or code patterns — read the
  code, which is authoritative and current.
- **Not a commit log.** Do not store individual bug fixes; the commit message is
  authoritative.
- **Not a metrics store.** Do not store one-off counts or run statistics; the logs are
  authoritative.
- **Not a store for sensitive data.** Production records, personal data, and credentials
  never enter memory — the same rule as everywhere else.

The test for whether something belongs: **will a future session waste real effort
re-deriving this, and is there no better authority for it?** If the code, the commit, or
the log is a better authority, point at that instead.
