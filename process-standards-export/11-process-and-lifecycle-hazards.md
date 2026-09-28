# Process and Lifecycle Hazards

Operational failures that cost real work. Every one recurred at least once before being
written down.

## The pattern self-match — bitten three times, three different ways

A process-matching pattern that appears in **your own command line** matches your own
command.

**Bite one:** a kill by pattern matched the invoking shell's own command line, because the
pattern string was in the command being run.

**Bite two:** the common bracket trick — writing one character of the pattern as a
single-character class so the literal no longer matches itself — **only protects the
pattern it is written in.** A command containing two patterns, one bracketed and one not,
still self-matches on the second.

**Bite three:** a command that both *writes a script containing the pattern* and then
*searches for the pattern* matches the text it just wrote. The heredoc body is part of the
command line.

**The rule:** before any pattern-based process operation, ask what else on this machine —
including this very command — matches. Prefer a recorded process id from your own launch
over any pattern.

## Never kill what you cannot prove is yours

A cleanup pattern intended for one review lane matched **another session's** lane and
killed a long-running job belonging to someone else's work.

Lineage means: a process id you recorded at launch, or a parent-process chain you can walk
back to your own process. **A matching command line is not lineage. An open connection is
not lineage.** Check elapsed time against the age of the work you believe you are killing —
a process far older than your run is not your run.

When in doubt, do not kill. Launch into a fresh output location instead and leave the
mystery process alone.

## Backgrounded launchers orphan their children

Wrapping a command in a subshell and backgrounding it detaches the child from the job
control you expect. When the launcher exits, you hold no handle on a process that is still
running and still spending.

Launch long children in a way that records a process id you can later prove and act on.

## Harness lifecycles can kill your background work

An agent harness may terminate background children when a turn ends or when a session is
interrupted. Work that must outlive the turn needs a launch method that survives it — and
more importantly, a **state file** so the next turn can discover what is running rather
than inferring it.

## A build that rewrites an artifact in place breaks a live process

A build tool that writes its output to the same path and inode a running process is
serving from will corrupt that process's view. Never build into a path something live is
reading. Build elsewhere and move, or stop the consumer first.

## Stopping a process is not stopping its children

Backgrounding a wrapper and killing the wrapper's job-control handle often leaves the real
worker — a runtime, a server, a child interpreter — alive and holding its port and its
memory. Verify the port is free and the process is gone, rather than assuming the kill
propagated.

## Disk exhaustion takes the whole session

A full disk killed session transcripts and running processes together. Long autonomous
loops generate artifacts continuously — reports, captures, logs, scratch databases.

Include free space in the monitored triad for any multi-day loop, and give scratch
artifacts a retention rule. The failure mode is silent until it is total.

## Shared scratch state and concurrent readers

If a validation harness rebuilds shared scratch state, it cannot run while reviewers are
reading that state. The collision goes both ways: a mid-read rebuild produces false
differences in the reviewer's report, and a reviewer's idle connection blocks the rebuild.

Establish an explicit order of operations per round — wait for readers to exit, then fold,
then run the shared-state validation — and confirm quiescence before starting, rather than
assuming it.

## Parallel workers collide on names nobody declared shared

The scratch-state hazard above assumes a *known* shared resource. The harder version has no
declared resource at all: several workers given the same working directory each independently
choose the same obvious filename — `chunk_01`, `output`, `tmp`, `results` — and silently
overwrite each other.

This is not hypothetical. Running six parallel agents over six disjoint input sets, each asked
to page through its input, produced exactly this: one agent's paging files were overwritten
mid-run by another agent paging a *different* input. The reading agent's content shifted from
its own material to a different set partway through a file.

Three things make it dangerous:

- **Nothing errors.** Both writes succeed. The reader gets well-formed content that is simply
  the wrong content.
- **It is invisible to the instructions.** Neither agent was told to share anything; the
  collision emerged from two independent reasonable choices about naming.
- **It corrupts the middle.** The first N records are correct, so early self-checks pass.

**Preventions, in order of reliability:**

1. **Give each worker its own directory.** The orchestrator assigns it — do not rely on workers
   to namespace themselves, because the ones that would think to are not the ones that cause the
   problem.
2. **Make every scratch path carry the worker's identity**, so a collision is impossible rather
   than merely unlikely.
3. **Have each worker verify its output against its own input** — that identifiers it emits
   belong to the set it was given. This is the check that actually catches it, and it is cheap.

The third is worth adopting regardless, because it converts a silent corruption into a loud
one. In the incident above, one agent detected the overwrite exactly this way, verified the
extent, re-paged the remainder into a private directory, and **reported the collision as a
hazard to its siblings** — and a later audit of all six agents' output against their assigned
inputs confirmed no wrong-set identifier reached any result.

**The orchestrator's share of the blame is the lesson.** The instruction that fanned the work
out named one working directory for all six workers. Parallelism was introduced without
introducing isolation, and every worker behaved reasonably.

## Sanity checks belong before the write

A script whose post-write sanity assertion failed *after* it had already written its output
— while a chained follow-up launched anyway — cost a manual recovery.

Put validation before the destructive step, or gate the next step on the previous one's
exit status. A check that runs after the damage only tells you the damage happened.

## An infrastructure-layer restore silently bypasses application-layer audit

A system can implement reversibility and audit correctly at the application layer — an audit
trail, soft deletes, an undo path, a record of who changed what — and have all of it
invalidated by a restore performed *below* that layer: a database snapshot rollback or a
point-in-time recovery.

The application cannot see that it happened. Its audit trail is restored along with everything
else, internally consistent and describing a timeline that no longer matches reality. Records
believed deleted are back; records believed written are gone; the audit log says neither.

**Give the system an identity that lives outside the snapshot boundary** — an instance
identifier or epoch counter recorded externally and compared at startup — so a restore is
*detectable* even though it is not preventable. Then decide, deliberately, what the system
does when it notices: refuse to start, run degraded, or re-reconcile against the external
source of truth.

The general principle: **a guarantee implemented at one layer can be voided by an operation
at a lower one, and the higher layer will not know.** When you claim reversibility or
auditability, state which layer the claim holds at.

## Publish through an append-only ledger, and bind approval to exact bytes

When one system publishes into another — rules into an engine, configuration into a runtime,
content into an index — the durable model should be an **append-only ledger of publish
events**, with "current" expressed as a *view* over that ledger rather than as a mutable
record that gets overwritten.

Two properties follow that are hard to retrofit:

- **History is free and complete.** Every prior state is reconstructible because nothing was
  ever overwritten, and "what was live on that date" becomes a query rather than an
  archaeology project.
- **Rollback is an append, not a repair.** Reverting means appending the earlier version,
  which leaves the fact of the reversion in the record.

**Bind every review or approval to a hash of the exact bytes judged.** An approval that
references a version label or an identifier approves whatever that label currently points at,
which is not the same thing and is not what the reviewer looked at. A content hash makes the
approval a statement about specific content, and makes any later divergence detectable rather
than arguable.

## In a closed-world rule system, absence is not an answer

A rule that fires on the absence of a fact — no exemption recorded, no exception flagged, no
override present — is making a closed-world assumption: that the absence means the answer is
negative rather than that the question was never asked.

Those are different states and they routinely produce opposite correct actions. **A rule
predicated on absence must first verify the fact was actually captured**, which requires the
data model to distinguish "asked, answered no" from "never asked" in the first place. If it
cannot, the rule cannot be written safely, and the fix is in the model rather than in the
rule.

This is worth auditing directly: enumerate every rule whose condition is a negation, and for
each, confirm the captured-ness precondition exists. It is a small, finite list and it is
where quietly wrong behaviour concentrates.
