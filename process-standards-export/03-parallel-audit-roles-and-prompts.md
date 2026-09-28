# Parallel Adversarial Audit — Roles, Prompts, Adjudication

The highest-yield practice in this system. Multiple reviewer agents, drawn from **at
least two model families**, review the same change through deliberately divergent role
prompts. An orchestrator adjudicates their output.

## Why this shape

Single-model adversarial review converges on that model's blind spots. Two families
reviewing the same surface in role-divergent ways surface a strict superset of issues —
and they fail differently, which is the point. In practice one family reliably finds
state-flow and resumability regressions the other misses, while the other is stronger on
logic correctness. Neither ordering is universal; measure it on your own surface and
record what you find.

Curated-subset validation closes the loop fast enough that iteration stays cheap.

## Reviewer briefing

Pick **4–6 reviewers per round**. Every reviewer receives:

- A tight role prompt — the lens, and nothing else.
- The file set in scope, as **paths**, not package names.
- The **diff against the branch base**, so they review the change rather than the whole
  codebase.
- The **previous round's findings**, so they do not repeat themselves.
- The resource-safety rules for any code they run (see `04-sandbox-and-execution-safety.md`).
- An explicit statement that **a clean lane reports "NO FINDINGS"** and that only
  defects at or above a stated severity are wanted.

That last instruction matters more than it looks. Without it, reviewers manufacture
low-severity findings to appear productive. With it, genuinely clean lanes start
appearing — which is information.

## The standing role prompts

These are the prompts, generalized. Rotate or drop roles based on what the surface needs;
add one-off lenses (a caching reviewer, an audit-trail reviewer) when relevant.

### R1 — Adversarial data integrity
> You are an adversarial reviewer. Find race conditions, lost updates, dropped rows,
> partial-commit hazards, and idempotency holes in the staging → apply → rollback
> pipeline. Focus: transaction boundaries, foreign-key ordering, conflict-ignoring
> inserts that hide silent drops, partial failures leaving orphans, and resumability
> after a crash mid-phase.

### R2 — Operations and resumability
> You are an on-call engineer reviewing for operational pain. What happens if this is
> killed mid-phase and resumed with a resume flag? Are state transitions idempotent? Are
> skip flags safe when a prior phase's output is still staged? Does the rollback path
> know what to delete versus preserve? Identify everything an operator could plausibly
> get wrong that the system silently accepts.

### R3 — Security, secrets, injection
> You are a security reviewer. Look for injection (especially dynamically built query
> fragments and interpolated ordering clauses), unbounded resource use (memory, result
> sets), credential leakage in logs, command injection in shell-outs, and mishandling of
> sensitive records. Assume the data is regulated.

### R4 — Code correctness
> You are a careful reviewer. Find logic bugs, null and empty handling errors, off-by-one
> issues, wrong-operator typos, incorrect error propagation, and places where a
> normal-looking call returns a sentinel that is never checked. Quote file and line and
> explain the bug — do not paraphrase the code back to me.

### R5 — Architecture and coupling
> You are an architecture reviewer. Look for tight coupling (components reaching across
> phase boundaries), hidden state (statics, thread-locals, singleton mutation),
> abstractions that leak (a phase step that knows another phase's storage), and
> code-smell signals that predict future bug clusters.

### R6 — Test and coverage gap
> You are a test reviewer. Assess what behaviours the changed files leave uncovered. Which
> fixes from prior rounds have no regression test? Where are the seams that would make
> testing feasible if added? Propose the *smallest* test that would catch the next
> regression.

### R7 — Idempotency and re-run safety
> You are a re-run reviewer. If this runs twice — same run id, new run id, resumed
> mid-phase — what duplicates, double-counts, or destructive re-applies occur? Verify
> idempotency keys survive copies and applies.

## Rotated lenses — what to do after convergence

Standing lanes converge. Once they are producing only a handful of findings per round,
**a rotation earns a full round** by finding classes the standing lanes structurally
cannot see. Rotated lenses that paid for themselves:

- **Cold-read implementer** — "build this from the document alone; report everything
  ambiguous, missing, or contradictory." Consistently our highest-yield single lens. It
  finds unpinned vocabularies, undefined seed-data contracts, and assumptions the authors
  no longer notice.
- **Adversarial data author** — "write inputs that are representable but invalid, and
  show what the system does with them."
- **Deploy-operator walkthrough** — "you are deploying this for the first time; narrate
  every step and every decision you must make." Finds missing failure trees.
- **Domain-practitioner walkthrough** — an expert encoding *real* cases through the
  system. Finds self-contradicting machinery that only appears under genuine inputs.
- **Owner's advocate** — "where has this process made a decision the owner did not
  authorize, or presented its own conclusion as the owner's ruling?"
- **Fold verifier** — reviews only the text and code written while applying the previous
  round's findings.

### The executed fresh lens
The strongest variant: do not just *read* the contract — **code a consumer from it and
run it against synthetic outputs.** This finds arbitration and attribution defects that no
amount of reading finds. In one case it revealed that an aggregation was concealing
information the consumer needed, and that an aggregate record was speaking under the wrong
attribution.

## Adjudication — the orchestrator judges the reviewers

**Reviewer output is testimony, not verdict.** The orchestrator audits every reviewer
result — findings *and* clean passes — for legitimacy and impact, then decides case by
case.

- **Severity labels are advisory.** Reviewers flag known gaps, deliberate scope cuts and
  minor flaws as no-ship dealbreakers. A "critical" against something the plan explicitly
  defers is a note for the report, not a fix order. Conversely, a "low" that implies
  silent data corruption gets promoted.

- **Interrogate; do not merely accept or reject.** When a finding is unclear, surprising,
  or smells wrong, have a *live conversation* with the reviewer that produced it. Send it
  your counter-evidence: "the uniqueness constraint at X covers this; show me the concrete
  write path that bypasses it." Let it defend or retract. One round-trip routinely
  converts a vague dealbreaker into either a precise bug or a documented non-issue.
  Record the conclusion.

- **Dismissals need evidence; high-severity dismissals need a countersign.** Every
  dismissal gets a one-line documented reason — a log query, a data query, a schema
  declaration. Dismissing a high-severity finding additionally requires a **cross-family
  countersign**: put your refutation to a reviewer from the *other* family and have it
  agree before the finding dies. Self-certifying "not a real issue" minutes after a
  three-high report is how regressions ship.

- **Audit the clean passes too.** A reviewer returning "no findings" on a large diff in an
  area where the other family found three is a capture failure or a lazy pass. Re-run it;
  do not bank it.

- **When a reviewer discloses that its own probing left residue**, re-verify the state
  yourself and rely on your rebuild — never on the reviewer's cleanup report.

## The second family is mandatory

Review by the second model family is **required**, not optional, on every pass. The
multi-family signal is the entire value of the loop. If the second family cannot run, the
loop stops and the humans are told — it does not silently proceed single-family.

Use a failure ladder rather than a flat stop rule:

1. **Transient** (a single service error, a network blip, one timeout, an empty or
   garbled capture): retry the same invocation up to twice. For capture loss, demand a
   verbatim re-emit before counting it as a failure.
2. **Tooling flakiness that retries do not clear**: switch capture mechanism or invocation
   path once, then escalate.
3. **Non-transient** (authentication failure, missing binary, a persistent service error,
   a rate limit that will not clear): exit the loop and notify.

Require a status trailer in every reviewer prompt so truncated or empty captures are
*detectable* rather than being silently read as a clean pass.

## Loop protocol

A **round** is: audit → adjudicate → apply → re-audit until clean → oracle run.

1. **Audit** — spawn the lanes in parallel.
2. **If findings** — short-circuit: adjudicate, apply, commit, and go back to step 1.
   Do **not** run the expensive oracle yet.
3. **If clean** — now run the oracle.
4. **If the oracle surfaces a regression** — that is a new finding; start a new round.
5. **The loop ends** when audit *and* oracle are both clean in one pass.

The iteration counter advances only when a full cycle completes cleanly. "One audit plus
some fixes" is a *step*, not an iteration.

Commit between iterations. Do not push.

## Termination

Stop when **any** of these holds:

- A full round produces zero high-severity findings, **followed by one extra pass with
  rotated or reframed lenses** that also comes back clean. **First clean pass is not
  done.**
- The owner signals done.
- Five rounds have run since the last applied fix.
- A reviewer flags a regression-level concern about the last fix.
- The second model family fails non-transiently.

### Closing checklist, in order
1. Runtime oracle green, with quoted row-level evidence.
2. **Scope attestation** — a status sweep of every touched repository, including
   verifying that reviewer subagents left no stray writes. State it plainly: "only X and
   Y changed; everything else clean."
3. **Deferred-item audit** — each remaining item is either externally blocked with a named
   blocker, or dispatched. Zero items in "actionable but queued".
4. **Memory persisted** — before any monitors or scheduled jobs are deleted.
5. **Loop summary written**, including "what the loop caught that tests could not".
6. **Original-ask drop audit** — re-read the mandate and the owner's messages since;
   confirm nothing they asked for was lost across context compactions.

## Convergence — what to expect

Measured across several campaigns:

- Finding counts decay roughly geometrically per round, with a long tail. A representative
  trajectory across twelve rounds ran from dozens of findings down to a single
  bookkeeping nit.
- **Later rounds are dominated by your own fix regressions**, not by newly discovered
  original defects. This is expected and is the argument for fold verification.
- After two consecutive clean passes from the correctness lens, that surface is converged.
- **When several medium findings all point at the same deferred architectural issue, stop
  fixing point by point** — that is a redesign signal, and the right response is to queue
  the refactor.
- Long not-clean streaks are normal on a surface still under active authorship. A streak
  is only alarming if the findings stop changing *class*.

## An adjudicator overriding an established rule must first quote its rationale

Adjudication grants the power to overrule a reviewer, and that power extends — usually without
anyone noticing — to overruling the project's own established design rules. A finding gets
dismissed because the adjudicator judges the rule it invokes to be over-strict.

**Require the adjudicator to locate and quote the original rationale for any rule it is about
to override**, in the same way a reviewer must justify a finding. This is a Chesterton's Fence
check applied to the adjudicator rather than to the code, and it exists because the
adjudicator is the one role in the loop with no reviewer of its own.

If the rationale cannot be found, that is itself the finding: an unexplained rule is either
load-bearing for a reason nobody recorded, or it is dead. Both are worth knowing, and neither
is "safe to ignore".
