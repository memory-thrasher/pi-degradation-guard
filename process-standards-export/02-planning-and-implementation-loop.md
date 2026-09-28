# Planning and Implementation Loop

Large changes go through two distinct loops: a **plan audit** that hardens a design
document before any code exists, then an **implementation loop** that builds it in
reviewed increments. Conflating them is the main failure mode — implementing against an
unaudited plan produces beautifully reviewed code that solves the wrong problem.

## Part 1 — The plan of record

### One document is authoritative
A single plan document is the record. Every accepted change increments its version.
Where the plan is mirrored (a wiki page, a repository copy), one copy is named as
authoritative and the others are explicitly labelled mirrors, with a stated republish
step. Mirrors drift; say which one wins.

### Versioning is per-ruling, not per-session
Applying a decision is: one version increment, plus one consistency sweep over the whole
document. The sweep is not optional — a ruling applied in the section where it was raised
leaves contradictions in the four other sections that referenced the old behaviour.

Keep a small patch-tooling directory alongside the plan (a script per applied ruling, a
checker that verifies the document is internally consistent at a given version). Ruling
application becomes repeatable rather than artisanal.

### A decision register, separate from the audit log
Maintain a register of decisions the process made *on the owner's behalf*, plus a
tension table where rulings interact, plus explicit confirm-me flags in the documents the
owner actually reads.

**Why:** an audit once inverted an owner's explicit ordering ruling on the strength of
measured evidence — correct engineering — but three places then presented the inversion
*as* the owner's ruling. Attribution discipline is a named review lens for this reason:
the audit's conclusions and the owner's rulings must stay visibly distinct.

## Part 2 — The implementation loop

### Workstreams and waves
Decompose the plan into **workstreams** (a coherent slice, typically one component or
repository) and group them into **waves** — sets that can proceed in parallel because
they do not depend on each other's output.

A wave closes only when every workstream in it is *banked*. A later wave opens on the
previous wave's outputs, not on its promises.

### Each workstream gets a written brief
Briefs are files, not chat messages, because agents are replaced and contexts are lost.
A brief carries:
- The mandate, verbatim from the plan.
- The exact file set in scope, and what is explicitly out of scope.
- The oracle: what must be true for this workstream to be considered done.
- The interfaces it may rely on, and which are not built yet.
- The banking criteria.

### Banking
A workstream is **banked** when its own review lanes come back clean and its oracle is
green — recorded as a named commit. Banking is the unit of progress; partial work is not
progress, because a half-finished workstream cannot be reasoned about by the next wave.

Record the banked commit identifier in the loop's state file. When a later round finds a
defect, you need to know exactly which commit the reviewers read.

### Oracles
Every loop needs a **validation oracle** — a repeatable check that answers "did this
break anything?" cheaply.

- A **curated subset** is the workhorse: a small, representative sample that exercises
  the real path end to end. Never validate a loop against the full universe — cost and
  correctness are both better served by curation.
- A **structural oracle** compares generated artifacts (schemas, SQL, serialized output)
  against a stored baseline, reporting only differences. This catches regressions no test
  asserts, because it compares *everything*.
- Oracles need quiet conditions. If an oracle rebuilds shared scratch state, it cannot run
  while review lanes are reading that state — a mid-read rebuild produces false
  differences in one direction and blocks the rebuild in the other. Establish an order of
  operations per round: wait for lanes to exit, fold, then run the shared-state oracle.

### Know when the oracle is the wrong instrument
Not every fix is exercised by the curated run. When a fix targets an edge case —
interrupt handling, resume semantics, a re-apply asymmetry — the curated run produces a
*false clean*. In those rounds, compilation plus diff review is the better oracle, and the
right validation is a new unit test.

Before re-running, ask: "what does this fix change in the path the curated run actually
exercises?" If the answer is nothing, do not spend the run.

## Part 3 — The fold, and its own failure mode

A **fold** is applying an accepted finding into the plan or the code.

**The dominant late-loop failure mode is fold-authored defects.** In one campaign, eight
confirmed instances occurred where text written *while folding an accepted finding* was
itself defective — and three of those were wrong in mechanism *direction*, not merely
wording: a recipe stated a relation backwards; a rule flagged the dominant legitimate
encoding as an error; a whole-file claim about transactional behaviour was false because
the file was actually many separate transactions.

Therefore:

1. **Every fold gets next-round verification as adversarial as the original review.** The
   fold is new, unreviewed authorship. Treat it that way.
2. **Adjudication recipes need falsification too.** A mechanism the orchestrator invents
   while adjudicating is not evidence — it is a hypothesis, and it needs the same attempt
   at refutation as a reviewer's claim.
3. **Re-check every register item against the folds before applying it.** An item written
   from an implementer's first report can be superseded by that same workstream's later
   review fold. Applying a stale register item re-introduces a fixed defect.
4. **Put sanity assertions before the write, or gate the next step on the result.** A fold
   script whose post-write assertion failed *after* it had already written — while a
   chained follow-up launched anyway — cost a manual recovery.

## Part 4 — Loop state survives the process

Loop state does not survive context compaction unless it lives on disk. A state file
records: the mandate verbatim, the workstream table, wave status, banked commits, open
owner decisions, and the round-by-round outcome.

Symptoms of ignoring this: a stale claim carried forward from a pre-compaction summary and
repeated for hours as though re-verified; a mandate that quietly evaporated mid-task.

Close every loop with a summary document that includes a section on **what the loop caught
that tests could not**. That section is the loop's value ledger — it is what justifies the
next one.

## Classify every design-time claim about a system you do not own

When a design depends on the behaviour of a counterpart system — another team's service, a
vendor API, an upstream pipeline — sort every claim your design makes about it into three
bins:

1. **Asked** — someone who owns it confirmed this.
2. **Tested** — we exercised it and observed this.
3. **Silent dependency** — we assumed it, and nobody has checked.

The third bin is where integration defects live, and it is almost always non-empty and almost
never written down. Making it an explicit artifact of the design turns "we didn't think of
that" into a list someone can work through.

## Decide the task's type before deciding how much you may change

A task framed as an **audit or measurement run** has a different change bar from one framed as
an improvement. On a measurement run, change only what is needed to make it execute —
crashes, misconfiguration, dead wiring — and **flag rather than act on** any quality
improvement you notice along the way. Improving the thing you are measuring, mid-measurement,
destroys the measurement.

The general point: **the type of the task governs the latitude, and the type should be settled
explicitly at the start**, because the default latitude of a capable worker is "fix what I
see", which is right for one framing and wrong for the other.

## Write termination conditions as durable rules, never as round numbers

A gate or stopping condition phrased against a specific iteration, round, or version number
("re-verify after round 12", "this applies until v2.18") rots the moment the sequence moves
on, and it rots *silently* — the condition still parses, still reads as satisfied, and no
longer means anything.

State the condition in terms of the property that must hold: "re-verify after any change to
the promotion path", "this applies while the compatibility shim exists". A condition written
this way survives renumbering and tells a later reader what it was actually protecting.
