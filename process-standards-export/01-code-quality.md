# Code Quality Standards

Every rule here exists because its absence cost us something. The rationale matters more
than the rule — a rule whose reason is understood survives contact with a novel situation.

## 1. Repository hygiene

### Run artifacts never enter version control
Results, logs, generated summaries, exports, snapshots and scratch data stay out of
commits entirely — enforced by ignore rules, not by discipline.

**The trap that taught us:** a branch accumulated roughly a hundred megabytes of
compressed result files across several commits. A later "cleanup" commit deleted the
files — and reclaimed nothing, because the blobs remain in history. Deleting a
committed artifact does not remove it.

**Recovery, when it has already happened:** do not delete-and-commit. Move the artifacts
out of the repository, then *rebuild the branch from its shared base*, cherry-picking
only functional changes by explicit path. Never `git add -A` during that rebuild.

### Commit granularity is a debugging tool
Commit after each meaningful unit of work — a fix, a verification pass, a state change.
Granular history is what makes bisection possible when a fix introduces a regression.

Do not push automatically. Local commits are for the author's own history and rollback
granularity; publishing is a separate, deliberate act.

### Check the working tree before handing work to anyone
Before writing instructions that tell a person or machine to fetch and run a branch,
inspect the working tree for uncommitted changes on that branch.

**The trap:** handoff instructions were composed while the very last edits — which made
the artifacts portable — were still uncommitted. Had they been missed, the remote run
would have silently written output to the wrong place, breaking a downstream human
review step. The edits made *while composing the handoff* are the ones most likely to be
uncommitted.

## 2. Credentials

Never hard-code a credential in a script, test, fixture, document or report — **including
local development credentials**. Read them from the environment or a configuration file
at run time, and write a redaction placeholder in any text that quotes a command.

The local-development exception is the one people talk themselves into, and it is exactly
how a credential reaches a document that later gets shared.

Be aware that diagnostic tooling can print credentials incidentally — some CLI tools echo
full connection strings. Never pipe such output to a file or paste it verbatim.

## 3. Changes that alter a contract need a contract test

When a change alters an identity, uniqueness, or schema contract, add a test that reads
**the shipped schema definition** (or runs against a real instance) and asserts the schema
agrees with the code.

**Why a mock cannot do this job:** an in-memory model of a constraint is written by the
same author as the code, so it encodes the code's *belief* about the invariant. When the
belief is the thing that is wrong, only the real artifact can adjudicate.

**The concrete case:** a fix moved a table's identity to a different key while the shipped
schema still declared a uniqueness constraint on the old one. A mocked repository would
have modelled the constraint to match the new belief, gone green, and failed in
production.

Pair the contract test with a source guard asserting every call site passes the real
predicate — a behavioural test that calls a helper directly pins the callee's contract and
stays green when a *caller* hardcodes a safe-looking literal.

## 4. Derived keys must share the identity routine

If a durable cache is keyed on a computed identity, the key must be produced by the exact
same code path that computes the identity it pairs with — sharing the same data loads —
not by a parallel reimplementation, however faithful.

A "deliberately simplified" key survived one review and one integration before the
mismatch surfaced. The fix was delegation to a single canonical routine plus a divergence
tripwire in every path that writes the key.

## 5. Mutations of shared state go through the audited path

Every write a run performs against shared durable state should be ledgered, audited, and
revertible by a run-scoped command. Prefer the existing audited service over direct
access, even when direct access is shorter — the audited path typically brings the ledger,
the audit revision, a duplicate precheck, idempotence, and a revert step for free.

Wire the revert into the owning restore path so an operator gets whole-surface undo from
one flag rather than having to know which sub-steps to reverse.

## 6. Simplification constrains shape, never capability

A directive to "simplify" constrains tables, redundancy and copied keys. It does **not**
authorize removing a capability.

Turning a stored artifact into a recomputed one is a feature removal even when the data is
derivable, because it takes away inspection, seeding, and offline use.

**How to apply:** keep every capability of the original and find the *smallest carrier*
for it — a column beside its sibling rather than a table of its own. If a capability
genuinely seems removable, keep it and raise it explicitly. Never record such a drop as an
assistant-chosen default; that hides a decision the owner never made.

## 7. Fix unambiguous bugs without asking

When the correct behaviour is unambiguous, fix the bug — at any scope, from a one-line
edit to a schema migration. Pausing for permission on clear-cut fixes defeats the purpose
of an autonomous loop.

**"Unambiguous" has a test:** the bug has a single defensible fix, the scope is not itself
a judgment call, and no product or policy question is involved. If you find yourself
drafting a multiple-choice question about which of three reasonable fixes to apply, the
behaviour was not clear — that is when to ask.

**Always surface what you did *not* fix** because the correct behaviour was unclear, with
the options. Silent skips are worse than an explicit note.

## 8. Review the procedure as adversarially as the code

A structured review of an operator runbook found that the dangerous surface was
*procedure*, not algorithm. Findings included: a test fixture that began by dropping a
schema, with the target named only in a comment, runnable by an operator who already had a
default target exported; a confirmation prompt whose expected value was identical across
every environment, so it confirmed nothing about *which* environment; a phase advertised
as read-only that persisted thousands of rows with no undo; and a conditional whose syntax
tested whether a variable was *defined* rather than what its value was, so the "don't
commit" flag committed.

Runbooks, migration scripts, and operational tooling deserve the same adversarial review
as application code — arguably more, because they run with higher privilege and less
oversight.

## 9. Verification discipline

- **Date a write by its update timestamp, not its creation timestamp,** when the write
  path is an upsert. A creation timestamp only dates row birth; re-running an upsert
  leaves it untouched and the write looks older than it is.
- **A status column is not a completion signal** unless something reliably clears it.
  Long-running jobs routinely leave a status field reading "running" forever. Read the
  *output* of the work, and the record of which phases actually executed.
- **A shared timestamp across every row** is strong evidence of a wipe-and-regenerate; a
  spread of creation times with later update times means upsert-in-place. This
  distinction decides whether data was truly rebuilt under new logic.
- **Confirm the claim, then confirm the data.** A declaration that a value set was
  "verified" may mean it was checked against a code-level enumeration, not against what
  the system actually writes. Stamp every measured figure with its environment and date,
  expect vocabularies to grow, and make unknown-value handling part of the contract.

## 10. Data-layer defect classes that pass review

Each of these compiles, passes tests, and looks correct. They are grouped because they share
a failure signature: **the code does what it says and the system still ends up wrong.**

### A synchronization pass has three cases, and everyone forgets the third
A process that periodically reconciles records against an upstream source almost always
handles additions and removals. The case that gets missed is the record whose identifier is
unchanged but whose label or attributes changed upstream. Insert/deactivate logic silently
preserves a stale value forever. **Every sync needs an explicit compare-and-update pass**,
and its count belongs in the run log so a zero is visible as a claim rather than an absence.

### A scope parameter must reach every computation in the run
When one stage accepts a parameter narrowing it to a subset — a row cap, an identifier list,
a date window — every downstream computation over related entities must be filtered to that
same subset. Otherwise a deliberately partial run silently computes against the full
universe, and a later publish step overwrites complete data with the output of an incomplete
one. **Trace the scope parameter to every consumer, not just to the stage that declares it.**

### Skipping a phase does not remove what that phase already staged
In a pipeline that supports resuming from a phase and skipping specific phases, skipping a
phase on resume can leave its previously-staged output sitting in place — and the publish
step then ships it as freshly computed. **Purge staged output tagged to a skipped phase
before downstream phases run, and log the purge count** so the deletion is observable.

### One constraint, one definition
If the same constraint is defined in two migration scripts, and the framework's boot-time
validator compares constraints **by name rather than by content**, the two definitions drift
silently — whichever ran last wins, undetected until a run meets the narrower one. Keep one
source of truth per constraint, or diff the *actual* definitions in the target environment
against a known-good reference before trusting a migration path.

### A uniqueness collision can roll back work that was fine
Inside a per-parent transaction, one row colliding with a unique constraint can roll back
everything else that parent legitimately produced in the same transaction. Do not rely on
the database to skip a duplicate gracefully — **de-duplicate with an in-memory seen-set
before the insert loop.**

### An O(N²) intermediate blows up well before N looks large
A job that computes an all-pairs matrix and holds the whole result in memory before
persisting will exhaust memory at a surprisingly small N. Persist per source item
incrementally and discard large intermediate payloads as soon as the needed fields are
extracted.

### Shared reference records should not be forced unique
When a supporting record can legitimately be linked from several places for different
reasons, forcing uniqueness on its natural key destroys information: each link carries its
own justification, and collapsing them discards the rationale. Non-uniqueness here is a
design decision, not a missing constraint — **record it as such**, or a future reader will
"fix" it.

## 11. Framework behaviour you must verify rather than assume

### Interception-based frameworks do nothing when you bypass the interceptor
When a framework adds cross-cutting behaviour — transactions, caching, retries, metrics — by
wrapping your object in a proxy, a call made from *inside* that object to another of its own
methods does not pass through the wrapper, so the behaviour silently does not apply. The
code compiles, reads correctly, and is wrong. Route the call through the proxy (an injected
self-reference, extraction to a separate component, or the programmatic API), and when
debugging a "the annotation isn't working" report, check the call path before the
configuration.

### An ORM creates objects you did not ask for
Declaring a text column as a key can cause the ORM to create a *second*, pattern-matching
index with no option to suppress it. Worse, attempting to drop that index in the same
migration that creates the table can silently fail, because index creation for a migration
is deferred until that migration's schema step completes — so a same-migration drop runs
*before* the creation it targets. Drop it in a later migration, or express the creation as
raw statements.

**The general rule behind both:** an ORM option controls the ORM's *intent*, not necessarily
the emitted schema. **Verify generated DDL against the database rather than assuming the
option did what its name says.** Constraints that deparse identically to hand-written
statements are the exception, not the guarantee.

### Bulk insert with pre-assigned keys needs three things aligned
It is not enough to set the identifiers. The entity layer must still treat a pre-keyed record
as *new* rather than routing it to an update path; the identifier-generation strategy must
accept externally-assigned values; and any raw statements interleaved with batched writes must
be gated on "are writes still queued" rather than forcing an eager flush.

### Two parsers, one metacharacter
When a string passes through two layers that each reserve the same character, the inner
meaning is lost and there is usually no escape mechanism — the outer layer consumed it first.
The fix is never cleverer escaping; it is an alternate syntax that avoids the collision
(a function form instead of an operator, a different delimiter, a different quoting style).
Recognise the class: it appears in query text through parameter binders, patterns through
configuration files, and format strings through templating.

### A tool's "run my program" command chooses its own working directory
Build tools commonly run your program with the working directory set to the module's
directory — not the repository root, and not the shell you invoked from. Any relative path
the program reads at startup resolves against a directory you did not pick, which presents
as an unrelated bug. Pass such paths absolute, or resolve them explicitly.
