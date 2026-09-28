# Context Lifecycle — Compaction, Resume, and Continuity

An agent's working context is finite and will be truncated mid-task. Everything here
exists because something important was lost when that happened.

## State lives on disk, not in context

Loop state does not survive compaction unless it is written down. The observed failures:

- A claim carried forward from a pre-compaction summary was repeated for hours as though it
  had been re-verified. It had not; the underlying job had died.
- A task mandate silently evaporated mid-task, and work continued on a drifted goal.

**The state file** carries: the mandate verbatim, the work breakdown, current status per
unit, completed checkpoints with their commit identifiers, open decisions awaiting a human,
and the round-by-round outcome.

Anything a successor session needs in order to resume goes to the file system. The durable
memory store is for *knowledge*; the state file is for *position*.

## Compact deliberately, before you are forced to

**Do not run a context window down to its last few thousand tokens and stall.** In a long
autonomous loop, checkpoint state at a clean boundary and compact at roughly a quarter of
the window remaining.

Compacting at a boundary you chose preserves the things you know matter. Compacting because
you ran out preserves whatever happened to be recent.

## Capture what compaction is about to discard

A pre-compaction hook spawns a detached process that sweeps the span about to be dropped and
writes durable findings into the memory store.

This is a safety net, not a substitute for deliberate persistence — but it is the only
mechanism that operates at exactly the moment knowledge is lost and nobody is watching.

## Re-read the mandate before declaring done

Before closing any long task, re-read the original mandate and every human message since,
and confirm nothing asked for was lost across compactions. Make it a checklist item, not an
intention.

Drift is not a failure of will; it is the predictable result of a summarized context where
the most recent instruction always looks like the whole instruction.

## Recovering a subagent's output after compaction

A background agent's report may outlive the orchestrator's memory of having launched it.
Know where your harness writes subagent output, and record the identifier and output path
in the state file at launch.

This turns "I think something was running" into a file you can read.

## Resume from the changed step, never from the beginning

After a fix late in a multi-step process, resume from the step that changed. Do not
wipe and re-run from the start.

Re-running everything is expensive, and it re-exercises steps whose output was already
validated — which is how a good result gets replaced by a worse one from a flakier run.
End-to-end validation is the *final* test, not the debugging loop.

## Long-lived sessions distort attribution

When measuring effort or activity from session records, sessions that began before the work
started and merely *mention* it later will inflate every window they touch. Exclude them, or
count them only from their first genuine involvement — and cross-check the total against an
independent source such as commit history. Two independent measures that agree are worth far
more than one precise-looking number.
