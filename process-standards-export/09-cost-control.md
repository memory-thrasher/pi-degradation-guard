# Cost Control and Resource Budgets

Autonomous loops spend money without asking. These are the guardrails.

## Preflight: derive the number, never assume it

**Before any run that consumes metered resources, state the expected call count** — split
into new versus skipped work — **derived from an actual count of the iteration domain.
Never from an assumption about what a flag means.**

**The incident:** an assumed flag semantic turned what was believed to be a tiny test into
an overnight run costing four figures. The flag did not scope the work the way its name
suggested. Nobody checked, because the run was "obviously small".

The preflight is a query or a dry run that counts the real domain, quoted in the launch
message. If you cannot produce that number, you are not ready to launch.

### State the budget's unit
"Per run" and "per cycle" get confused, and the confusion is always expensive in the same
direction. Say which one the stated budget is.

### Delta by default
Never regenerate work that already has a result unless the change demands it. The default
scope of any re-run is the delta.

## In-flight: a ceiling with automatic enforcement

- The monitor polls cumulative cost on a short cycle during metered phases.
- A **hard ceiling is declared at launch**, with **automatic kill** on breach.
- The platform's own spend caps are the backstop, not the plan. A cap that stops you at
  the provider's limit has already let the run cost the limit.

## Sizing: the curated subset

Validation runs against a **curated subset**, never the full domain. This is both a cost
control and a correctness control — a smaller, well-chosen set exercises the real path and
gives a signal you can read.

Pair it with a stated expectation: "this subset should cost approximately X and take
approximately Y." A subset run that costs materially more than its projection is itself a
finding — something is fanning out.

## Full-domain runs are a different category

The prohibition is specifically on **metered full-domain runs launched from an interactive
session**. Those are production operations: they get explicit sign-off and run under
supervision.

Deterministic full-scale operations — applies, copies, migrations that call nothing
metered — are legitimate validation vehicles from a session, under the same supervision
rules as any long run.

## Scope every reviewer to the diff

Cap each reviewer's scope to the change under review. A reviewer invited to walk the whole
codebase will, and the marginal finding rate collapses while the cost does not.

## When to stop paying for a run

**Kill a slow run as soon as the diagnosis says the code will be replaced.** The completion
number for a code path you have already decided to change measures code that will not
exist.

The failure mode to avoid: a step exceeds its projection, the diagnosis is unambiguous and
fixable, and the run is allowed to continue for hours anyway while progressively lower
estimates are re-issued. Everything after the diagnosis is waste.

A step exceeding roughly twice its projection is a trigger to *diagnose*; the diagnosis
then decides — fixable cause means kill now, genuinely irreducible work means let it run.

## Do not quote estimates from a discredited method

Once a projection method has been proven wrong, stop issuing revised numbers from it. A
sequence of successively lower estimates from a model that has already failed is not
information; it is noise that delays the decision to stop.

## Reasoning budgets: the ceiling you set is the cost you pay

Models with configurable reasoning effort can consume nearly their entire token ceiling on
internal reasoning regardless of how hard the task actually is. Three consequences follow, and
all three are counter-intuitive enough to be worth stating:

- **Cost scales with the ceiling, not with the difficulty.** Raising a limit "for headroom"
  raises the average cost of every call that did not need it, not just the ones that did.
- **Failures clustered near the ceiling often mean the effort is too high, not too low.** The
  instinct is to raise the limit; frequently lowering the effort fixes both the cost and the
  reliability, because the work was never the expensive part.
- **Named effort levels are not portable.** The same label can map to very different internal
  budgets across model families, and a fallback chain silently crosses families mid-run.
  Verify the behaviour per model that actually serves the request, not per label.

A measured corollary from sweeping many model-and-effort combinations: **bounded output is not
bounded thinking.** Capable models at the highest effort setting frequently exceeded time
limits at scale while smaller models at the same nominal setting completed cleanly. Do not
assume the strongest model at the strongest setting is a safe default — measure feasibility,
then pick the cheapest configuration that is clean, which is very often not the strongest one.
