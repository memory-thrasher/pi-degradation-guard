# Memory Operations — Maintenance and Access

The architecture in `05` is inert without these habits. This is the operational core.

## The access cycle

### 1. Search first — before investigating, before re-deriving
At the start of any non-trivial task — debugging, resuming work, touching an unfamiliar
subsystem, auditing anything — run **one to three searches before doing anything else**.
Filter by topic facet when you know the area.

This is the habit that fails most often, because searching feels like a detour when you
already have a hypothesis. It is not: the store frequently contains the answer, the prior
attempt, or the trap you are about to walk into.

A concrete payoff: an investigation into why background sessions lacked a capability was
shortened from hours to minutes because a prior session had recorded the exact
configuration mechanism and its non-obvious failure mode.

### 2. Write back in the same session
Durable learnings, root causes, run outcomes, and owner directions go into the store **as
they are learned**, not at some later tidy-up. Sessions end unexpectedly; the tidy-up
never happens.

**Any trap that bites twice in one session gets persisted immediately, mid-task** — not at
the end. Twice-bitten traps have gone unrecorded and bitten a third time.

### 3. Correct by superseding
When a stored memory is wrong or outdated, supersede it with a stated reason. Never store
a correction *alongside* the original — that leaves two contradictory points and a future
session with no way to tell which is current.

### 4. Persist before you tear down
Memory persistence is a **checklist item before deleting monitors, scheduled jobs, or
closing a loop**. Loops have ended with their biggest lessons unwritten because the
cleanup ran first.

## Find-before-store — the non-obvious discipline

**Automatic deduplication only catches near-verbatim text.** With a similarity threshold
around 0.95, a close paraphrase — measured at roughly 0.85 in our system — sails straight
through and creates a duplicate.

So deduplication **cannot** be your defence against redundancy. The defence is to
**search before you store**, every time. A duplicate-check helper will not save you either;
it uses the same threshold.

The cost of getting this wrong is insidious: duplicates do not announce themselves. They
surface later as two similar memories with different dates and subtly different claims, and
nobody can tell which is current.

## Score calibration — the trap that misleads newcomers

**There is no relevance floor.** An entirely off-topic query still returns the top N
results. The store will always hand you something.

Therefore: **judge the score, not the rank.** On our embedding model:

| Score | Meaning |
|---|---|
| ≥ 0.65 | A real match |
| 0.60 – 0.65 | Marginal; read it, do not rely on it |
| < 0.60 | Weak — treat as "nothing found" |

The top hit on a query about something the store has never heard of will still score
around 0.5 and will look superficially plausible. Acting on it produces confident wrong
answers with a citation, which is worse than no answer.

**Calibrate this yourself.** Run a query you know the store can answer and one you know it
cannot, and read the two score ranges. Publish the numbers in your agent's instructions.

## What to persist, and what not to

### Persist
- **Patterns** — repeated *shapes* of finding across rounds. An individual defect is
  ephemeral; "this class of scope mismatch recurs in this kind of code" is durable. Patterns
  are the main thing worth carrying across sessions.
- **Root causes with their mechanism**, especially where the symptom is misleading.
- **Owner directions and rulings**, with the reasoning and the date.
- **Reviewer reliability** — if a role reliably produces noise, record it and lower its
  weight next time.
- **Validation deltas** — non-obvious relationships future work can use to fast-flag a
  regression ("this cost should be linear in that count").
- **Operational traps**, especially ones whose symptom points at the wrong cause.
- **Environment capability facts** that were expensive to establish — what is reachable,
  what is not, and how you proved it.

### Do not persist
- Code structure, paths, file layout — read the code.
- Individual bug fixes — the commit message is authoritative.
- One-off counts and run statistics — the logs are authoritative.
- Anything sensitive: production records, personal data, credentials.
- Anything only meaningful inside the current conversation.

## Writing a good memory

A memory is read by a stranger — a future session with none of your context. Write for
that reader.

**A usable entry carries:**
1. **What is true**, stated flatly, with the date it was established.
2. **Why it matters** — the consequence of not knowing it.
3. **How to apply it** — the concrete action, command shape, or check.
4. **How it was verified** — the query, the file and line, the log evidence. This is what
   makes it trustworthy later.
5. **What would invalidate it** — the condition under which a future session should
   re-check rather than trust.
6. **Links to related memories**, so a single hit leads to its neighbours.

**Anti-patterns:**
- A conclusion with no evidence. Unverifiable six months later; effectively noise.
- A memory that assumes today's context ("the fix we discussed"). Name it.
- Burying the lede — lead with the fact, not the narrative of discovering it.
- Storing the symptom without the mechanism. The symptom will present differently next time.

### A template that works

```
<FACT>, established <date>, <how verified>.

MECHANISM: <why it happens — the part that generalizes>

HOW TO APPLY: <the concrete action or check>

CAVEAT / INVALIDATION: <what would make this stale; what to re-check>

Related: <links>
```

## Verify before you trust a recalled memory

A recalled memory reflects what was true **when it was written**. Before acting on one:

- If it names a file, a flag, a command, or a setting, **confirm that still exists.**
- If it asserts a capability, test the capability rather than the handshake.
- If it carries a measurement, check whether the underlying thing has moved.

Two real cases from our own use: a stored claim that a tool was unavailable became stale
within hours of someone installing it, and a stored environment fact was invalidated by a
machine migration that changed the very paths it cited. Both were caught by re-checking;
neither would have been caught by trusting the store.

## Verify claims before you *write* them, too

Memory written from an unverified claim is worse than no memory — it launders a guess into
a citable fact.

We now re-verify any consequential number before storing it, because two separate
delegated investigations produced confidently-stated figures that did not survive checking:
one reported a query that could not run against the real schema, and one asserted a
cross-environment state that was simply false. Both conclusions had been reported with
full confidence and specific numbers.

**The rule:** if a claim is load-bearing enough to store, it is load-bearing enough to
re-run yourself before storing. Record *how* you verified it in the memory.

## Automatic capture at context compaction

Context compaction is exactly when knowledge is lost — and exactly when nobody is
watching. A pre-compaction hook spawns a detached process that sweeps the
about-to-be-discarded span and writes durable findings into the store.

This catches what the agent would have persisted if it had known the context was about to
end. It does not replace deliberate writing; it is the safety net under it.

## Mirror load-bearing state to files

The semantic store is the record for *knowledge*. **Operational state for an in-flight
loop belongs in a file** as well — the store is not the right instrument for "which
workstream is banked, which round is next."

Anything a future session needs to resume work goes to the file system, not only the
store. Loop state does not survive compaction otherwise.

## Maintenance routines

### Periodic
- **Drift sweep on the taxonomy.** List facet values in use; collapse single-use rooms
  into their nearest neighbour.
- **Contradiction sweep.** Search broad topics and read the top hits together. Where two
  current points disagree, supersede the loser. Do not leave both.
- **Staleness sweep after any environment change.** A migration, a version upgrade, or a
  tooling change invalidates a predictable class of memories. Search that class
  deliberately and correct it *in one pass*.

### After a major environment change
Search the store for the facts that change shape — paths, versions, hostnames,
capabilities — and supersede each with the verified new value. We did this after a machine
migration and found a dozen memories whose stated environment facts were quietly wrong;
each would otherwise have sent a future session down a dead end.

### Backups
The export endpoint streams the whole collection, one record per line, with optional
filters. Back it up on the same cadence as any other production datastore. It is not
reproducible from anywhere else.
