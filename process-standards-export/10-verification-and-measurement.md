# Verification and Measurement

Most wrong conclusions in this system came from a measurement that looked authoritative and
was not. These are the specific shapes.

## Tests that cannot fail

A review lane found three always-green test shapes in a harness that had been green for
weeks:

- **A total that counts itself.** An assertion comparing a derived figure against a value
  computed by the same expression it is checking.
- **A filter that matches nothing.** A test that selects a subset with a predicate that
  never matches, then asserts every member of the empty set is valid.
- **A gate whose failure branch is unreachable.** A guard whose condition cannot be false
  given how it is called.

**How to find them:** deliberately break the thing each test claims to protect and confirm
the test goes red. A test that has never been observed failing has not been shown to work.
Make this a standing item for any test that guards an invariant you care about.

## A single snapshot is one sample, not a proof

An equivalence run comparing a rewrite against the original on one dataset snapshot
demonstrates agreement **on that snapshot**. It is not proof of equivalence.

Where the inputs vary, run the comparison across several snapshots — or state plainly in
the report that the evidence is one sample, so the reader can weigh it correctly.

## Subset extrapolation has limits — state them

Projecting a full run from a subset is legitimate *and* bounded. The subset's composition
usually differs from the remainder in ways that matter — earlier items are often cheaper,
better cached, or less pathological.

Say what the extrapolation assumes. When the assumption is visibly violated mid-run, the
projection is void — do not keep refining it.

## Re-derive, do not inherit

When a figure matters, re-derive it from the source rather than carrying it forward from a
previous document, a summary, or a prior session. Inherited figures accumulate silent
staleness, and a number that has been copied three times carries no evidence at all.

**A useful audit heuristic:** if a document publishes a count labelled *canonicalized*,
*normalized*, or *deduplicated*, and that count **equals the raw count**, then the
canonicalization did not happen — or did nothing. Equality between a "processed" figure
and its input is a red flag, not a reassurance.

## Claim-verification is not data-verification

A document asserting that a value set was "verified" may mean it was checked against a
declaration in code — an enumeration, a type, a constant — not against what the system
actually writes.

In one case the declared set and the live set disagreed substantially: values appeared in
production that the declaration did not contain, and one declared value was never written
at all.

**The discipline:** stamp every measured figure with its environment and date, expect
vocabularies to grow beyond their declarations, and make unknown-value handling part of the
contract rather than an error case.

## Timestamps lie in specific ways

- **Upsert paths:** date a write by its update timestamp. Creation timestamps date row
  birth and are untouched by re-application.
- **Time zones:** a table whose timestamps are stored in one zone and read in another
  produces real misattribution — an event lands on the wrong day, and a window query
  silently excludes it. Name the zone in any time-bounded query, and check which zone the
  writer used.
- **Uniform timestamps across a set** indicate a single bulk operation; a spread of
  creation times with later updates indicates incremental upserts. This distinction
  decides whether data was genuinely rebuilt.

## Status fields are not completion signals

Long-running jobs routinely leave a status column reading "in progress" permanently,
because nothing reliably clears it on the crash path. Read the **outputs** of the work and
the record of **which phases actually executed** — the latter is also the honest record of
what was *skipped*.

## Reports that join derived data must render after it is derived

A report that joins against data produced later in the same run renders **silently empty**
if it is generated at the wrong point. The output is a valid-looking report with no rows,
which reads as "nothing to report" rather than "ran too early".

An unexpectedly empty section in a generated report is a sequencing suspect before it is a
data conclusion.

## Direction and polarity need a stated convention

Any field encoding a direction, polarity, or sign needs its reference convention written
down — is the value stated relative to the surface form, or to the underlying meaning?
Without it, three consumers will pick differently and two will be wrong, silently.

## Verify a reviewer's "passes" as hard as its findings

When a reviewer reports that a document or surface **passes**, that is a claim needing the
same scrutiny as a finding. Re-run the check that produced the verdict, or confirm the
reviewer examined the artifact you think it examined. A clean verdict on the wrong version
is indistinguishable from a clean verdict on the right one, unless you look.

## Measure the thing; do not improve the thing

When the deliverable is a *measurement* of quality, the standing instruction to everyone
involved is: **do not seek to improve the number — seek to measure it accurately.** An
evaluation run whose operators are also tuning the system under evaluation produces a
number that describes neither the old system nor the new one.

## Test an idempotent transform by feeding it its own output

The cheapest strong test of a patch, codemod, or migration that claims to be idempotent:
**run it in dry-run mode, then feed that dry-run's output through a second dry-run pass.** A
transform that is genuinely idempotent produces no changes on the second pass. One that is
not reveals itself immediately, before touching anything real.

Pair it with two checks that catch different failures:

- **A structural balance check** — braces, tags, parentheses, indentation levels — which
  catches a transform that produced syntactically broken output the diff made look plausible.
- **A residue scan** for the pattern the transform was supposed to eliminate, which catches
  partial application.

## A validation gate's latency is part of its correctness

A gate that runs on a live path and validates correctly but too slowly is not a working
gate — it is an outage with good intentions. **Measure a live-path gate at realistic scale
before calling it done**, and treat its latency budget as an acceptance criterion alongside
its verdicts. A gate tested only on small inputs has been tested for correctness and not for
fitness.

## A review surface is only as trustworthy as what it renders

If a reviewer approves a record through an interface that does not display one of its fields,
that field was approved blind. The same applies to content the surface renders *lossily*:
characters that are invisible, that normalise on display, or that look identical to different
characters will pass a visual review that a byte comparison would fail.

**Audit what the review surface actually shows against what the record actually contains.**
An approval is a claim about what the approver saw, and it is worth exactly as much as the
fidelity of the view they saw it through.

## Verify a primitive's operation granularity before designing on it

Designs routinely assume an underlying primitive operates at the granularity the design
needs — "we can restore that one record", "we can retry that single item", "we can lock that
row". Frequently the primitive only operates on a whole batch, file, or partition.

**Check the actual granularity against the documentation and, better, against a live trial
before the design depends on it.** This is cheap to verify early and expensive to discover
after the surrounding architecture assumes it.

## Sampling a partial run

When a long evaluation is incomplete and you need a number from it, **how you sample decides
whether the number means anything.** Taking whatever finished first, or a contiguous prefix,
is systematically biased toward the easy and fast cases — measured here at roughly 1.5–2×
overstatement of a quality metric.

Stratified sampling across the full range tracks the eventual complete-run figure closely even
at low completion. If you cannot stratify, **report the figure as a floor and say why**, never
as an estimate.

The same bias applies to schedule projection: **a subset result is a floor, not an ETA**,
whenever the subset was selected for being tractable.

## A checking tool must name its target explicitly

A verification script that resolves its target from the working directory verifies **whatever
directory you happen to be in**, and it will do so silently and confidently.

This bit during a release check: a scanner that globbed `*.md` in the current directory was
invoked after the shell's working directory had changed, so it scanned a completely different
tree and reported alarming matches from files that were never in scope. The output looked
exactly like a serious finding. The opposite failure is worse and just as easy: run it one
directory too high or too low and it reports a clean pass for something it never opened.

Two rules follow, and they cost nothing:

- **Require the target as an argument.** A checking tool with a defaultable target is a tool
  that can quietly check nothing.
- **Make it print what it examined** — the resolved absolute path and the file count — so the
  output carries its own scope. A result you cannot attribute to a specific set of files is not
  a result.

The general form: **any tool whose answer depends on ambient state will eventually answer a
question you did not ask.** Verification tools are the worst place for that, because their
whole purpose is to be believed.

## Infer progress from the system when the job does not report it

A long batch job with no progress instrumentation is not opaque — the system underneath it
usually knows. Two techniques that need no code change:

- **Infer the active step from which tables currently hold row locks.** The lock set is a
  live statement of what the job is doing right now.
- **Get a throughput estimate by sampling a monotonic sequence counter twice.** Sequence
  counters advance outside transactions, so they are readable mid-run and the delta over a
  known interval gives a rate — and from that, an ETA.
