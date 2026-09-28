# Agent Delegation and Supervision

An audit of our incidents found that **every major one was a supervision failure, not a
review failure.** The code had been reviewed. Nobody was watching it run.

## Delegate monitoring to a cheap model

Long-running work — a pipeline, a batch generation job, a deploy, a queue drain — gets a
**dedicated monitoring subagent on a cheaper model tier.**

Why not the obvious alternatives:
- **Not a context-inheriting fork.** It inherits the whole conversation *and* runs the
  expensive primary model. Reserve forks for short runs whose health genuinely needs the
  primary's context.
- **Not a scheduled job that wakes the primary.** Heartbeats in the primary's own context
  consumed whole context windows and forced compactions.

The monitor keeps the primary's context clean and the cost low.

## Always give the monitor a performance expectation

**This is the crux.** Without a yardstick a monitor catches crashes and nothing else — and
crashes are the failure mode you least need help detecting.

Every monitor brief states:
- **Throughput band** — units per hour.
- **Cost per unit**, where the work costs money.
- **Expected completion time.**
- **Failure tolerance** — what error rate is normal.
- **Concrete escalation thresholds**, e.g. throughput below X across two consecutive
  checks; cost per unit above Y; failures above Z percent; stall (alive but output frozen
  past normal cadence); crash; completion.

## Division of labour

The monitor **handles routine reporting itself** — a periodic progress note to whatever
channel humans watch.

It **escalates to the primary only on state change**: stall, threshold breach, completion,
or the death of its own input source.

It has **no authority** to kill, restart, promote, or apply. It observes and reports; the
primary decides. This separation matters — a monitor with kill authority and a noisy
detector will kill healthy work.

## Check the triad every beat

Never rely on one signal:

1. **Output age against the job's own observed cadence.** A quiet log is a *stall until
   proven otherwise*. Quiet for ten times the normal gap means investigate now.
2. **Process liveness and CPU.**
3. **A phase-appropriate progress counter** — rows inserted for write phases; for
   read-heavy or single-transaction phases, query start advance, lock-based step
   identification, or non-transactional sequence rates.

Alive, high CPU, zero progress equals stalled. Three stack samples a few seconds apart
naming the same frame identifies the hot loop and names the culprit.

**A caution on transactional work:** if the job runs as one large transaction, row counts
are invisible to an outside observer until commit — they jump at the end. A monitor that
uses row counts as progress will report a stall for the entire run. Use the log,
liveness, and the database's own activity view instead. Note in the brief that a crash
mid-transaction rolls back cleanly.

## Monitors must detect their own blindness

A tailed log whose shipping has broken reads as "quiet", not "broken". If the source's
timestamp stops advancing, **alert — do not go silent.** Trust application counters over
shipped logs.

## Monitoring triggers action, not narration

At more than twice the stated projection: **diagnose now.** If the diagnosis is a fixable
performance defect, **kill, fix, relaunch.**

Heartbeats that re-issue optimistic estimates while a diagnosed problem burns hours are
failure, not diligence. The completion number for a code path you have already decided to
change is worth almost nothing — it measures code that will not exist.

## Arm the monitor in the same action that launches the run

The moment of highest confidence is exactly when monitoring lapses. Anything expected to
exceed roughly ten minutes gets its monitor armed in the same step that starts it. Shorter
work is covered by the harness's own completion notification.

## Loop mechanics for monitors

A subagent does **not** auto-resume on a timer. It must stay in one continuous turn,
looping inline: check, wait, check. Ending the turn between checks stops it permanently.

Two harness limits bite here: single tool calls are time-capped, and long leading sleeps
may be blocked outright. Use a bounded loop of short sleeps within the cap.

**The durable fix — remove the decision point.** Two separate monitors stalled by treating
the wait as a step they could defer or background, *despite explicit instructions not to*.
The fix was to **embed the wait inside the check command itself**: hand the monitor one
self-contained command that waits, then prints the whole status snapshot, and instruct it
to run that command in the foreground and, if the state is not terminal, **call the exact
same command again**. Each call is one beat. There is no separate wait left to background.

That framing held for a multi-hour watch after two failures with the instruction-based
version. Prefer removing the choice over telling an agent not to make it.

## Detector hygiene

Make failure patterns **specific**. A bare case-insensitive search for a generic error
phrase false-matched ordinary domain text in the output being monitored. Anchor on
structural markers — the exact error prefix with its punctuation, explicit build-failure
lines, severity-tagged lines — not on words that legitimately appear in data.

## Backstop against silent monitor death

A subagent exiting or being killed fires a notification to the primary. Treat that as the
signal to re-check and re-message the agent to resume — messaging it resumes it from its
own transcript with corrected instructions. Prefer this over a dead-man timer; add a timer
only where silent death would be expensive.

## Briefing a fresh subagent

A fresh subagent has **no context**. The brief must be self-contained:
- Where the output is and how to read it.
- How to identify the process, with a self-match-safe pattern.
- Where credentials live — never the credentials themselves.
- The terminal success and failure signatures.
- The performance expectation.
- The resource-safety rules for anything it runs.
- An explicit statement of what it must **not** do — which systems are read-only to it,
  and which actions are the orchestrator's alone.

## Delegation beyond monitoring

The same discipline applies to investigation subagents:

- **Give each a falsifiable hypothesis**, not an open-ended "look into this". "Determine
  whether X is a real constraint or an overridable default, and report the binding site"
  produces evidence; "investigate X" produces prose.
- **Demand evidence, not verdicts** — file and line, the query and its result, the log
  line. A verdict without evidence cannot be adjudicated.
- **Require conservatism**: an explicit "cannot determine" is more useful than a guess.
- **Re-verify every consequential claim yourself.** Two of our delegated investigations
  produced confident, specific, wrong numbers — one citing a query that could not run
  against the real schema, one asserting a cross-environment fact that was false. Both
  were caught only because the orchestrator re-ran the checks.
