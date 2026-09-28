# LLM Prompt Engineering and Generated-Data Discipline

Rules for systems where a model is a component of the pipeline, not just the author of the
code.

## Structure prompts so the provider can cache them

Put **static content first, dynamic content last**, with a single explicit cache-break
marker between them. Providers cache on a stable prefix; anything that varies early
invalidates the whole prefix and you pay full price on every call.

**The trap:** a banner or comment that *names the cache-break marker literally* — for
example a header explaining the convention, containing the marker text — introduces a
second occurrence. Caching then silently stops working, with no error and no warning. The
only symptom is the cache-hit figure going to zero, which nobody watches unless they know
to.

Treat the marker as a reserved token that appears exactly once, and monitor cache-hit rate
as a first-class metric.

## One item per call, when the output is classified

Where a model classifies or generates per item, prefer one item per call over batching many
items into one prompt. Batched items contaminate each other: the model becomes consistent
*within* a batch rather than correct per item, and a single malformed item can void the
whole response.

The cost difference is usually smaller than it looks once caching is working, because the
static prefix dominates.

## Never hand-patch model-classified data

**Never repair a model-classified field with a direct data update.** Regenerate it through
the phase that owns it.

A direct patch produces a row that looks identical to a generated one but was never
subject to the pipeline's validation, provenance, or scoring. It is undetectable later and
it poisons every downstream measurement that assumes the field's provenance.

The same principle applies to any derived field: fix the deriver, re-derive the data.

## Recalibrating a prompt is a full-prompt sweep

When a threshold, bar, or definition changes, the old value **hides in more places than the
obvious one**. In one recalibration the superseded bar was found in:

- the role framing ("you are an expert who considers X significant"),
- the verdict definitions,
- the failure-mode heuristics,
- example outputs,
- and — the one nearly missed — **strings rendered at runtime by the surrounding
  application code**, not in the prompt file at all.

Sweep all of them. A recalibration that updates the threshold but leaves the role framing
intact produces a model that has been told two different things and will average them.

## Verify a prompt sweep against pre-edit text

**A search pattern for the old value must be tested against text that still contains it.**

A typo'd pattern matches nothing and returns a clean result — which is indistinguishable
from a successful sweep. Confirm the pattern finds the occurrences *before* the edit, then
confirm it finds none *after*. Checking only afterwards proves nothing.

This generalizes beyond prompts: any "confirm the old thing is gone" check must first be
shown capable of finding the old thing.

## Include runtime-rendered strings in every audit of prompt content

Prompt text is not confined to prompt files. Anything the application concatenates,
templates, or renders into the model's input at runtime is part of the prompt and must be
audited with it. Grepping only the prompt directory gives false confidence.

## Model availability is not stable

Model identifiers available to an account change without notice — one that worked for weeks
begins returning errors, and the tool may silently fall back to a different model than you
asked for.

Therefore: **probe before a batch of launches** with a trivial call, pass the model
explicitly rather than relying on defaults, and record which model actually answered in the
run's own output. A silent fallback changes your results and, if unrecorded, makes them
irreproducible.

## Capture reliability

Output capture from model CLIs fails occasionally — empty files, truncated responses,
garbled encoding. Build for it:

- **Require a status trailer** in every prompt, so a truncated capture is *detectable*
  rather than being read as a short clean answer.
- **Retry the same invocation** a bounded number of times before classifying a failure.
- **Never treat an empty capture as a clean pass.** This is the most dangerous failure
  mode in the whole system: silence reads as approval.

## Designing a generate-validate-reprompt loop

When a model's output is checked by a validator and the model is asked to correct it, four
details decide whether the loop converges or thrashes:

- **Resend the full context on each corrective call.** A correction prompt that carries only
  the violation and not the original material invites the model to fix the complaint while
  losing the substance.
- **Track violations per type, not as a scalar count.** "Three problems remain" cannot tell
  you that you are trading one violation class for another. A per-type vector makes
  oscillation visible immediately.
- **Handle the pinned terminal case explicitly.** Some violations cannot be fixed without
  breaking a harder constraint. Decide in advance whether those terminate the loop as
  accepted or as failed — an undecided terminal state loops forever.
- **Require an explicit consent marker. Unchanged output is not consent.** If the model
  returns the same text, that may mean "I considered your objection and stand by this" or it
  may mean the correction never registered. Those demand opposite responses, so make the
  model say which.

## A guardrail is only as good as its coverage of producers

An exclusion added to one prompt to stop it emitting something bad is **cosmetic** if another
prompt or code path writes the same downstream record unguarded. Before declaring a guardrail
done, enumerate every producer of that output and confirm each is covered.

Two related failures:

- **A guardrail anchored to an example's surface shape will not generalise.** If the rule was
  written by looking at three bad outputs and describing what they had in common, it catches
  that shape and nothing else. State the underlying test explicitly, in terms of the property
  that makes the output wrong.
- **A downstream confidence or score gate is not a substitute for fixing a wrong upstream
  classification.** Filtering the symptom leaves the bad record in the system, correctly
  labelled as low-confidence and still wrong.

## Guardrail revisions drift restrictive — count the direction of each change

Rounds of prompt-rule revision are **asymmetric by construction**. A tightening is easy: add
another exclusion. A loosening requires noticing that the rule now excludes something valid
and writing a carve-out for it. The natural result is a net-more-restrictive rule that quietly
deletes output which used to be correct.

Two countermeasures, both cheap:

- **Count tightenings against loosenings before shipping a revision.** A round with five
  tightenings and no loosenings is a claim that the previous rule was too permissive in five
  independent ways, which is possible but should be stated rather than assumed.
- **Scope every exclusion by mechanism, never by a word that merely co-occurs with the
  excluded examples.** And treat "this case is inherently valid" carve-outs with suspicion:
  they are self-certifying unless defined by an independently testable property.

## A changed prompt can silently disagree with its consumer

When a prompt revision causes the model to emit a new output shape — an empty list where a
list always had members, a partial object, a null field — you have created a defect class
invisible to compilation and to a green test suite: the prompt and the consumer's acceptance
logic now disagree about what is valid.

- **Grep the consumer's acceptance predicate before shipping a prompt change** that can alter
  output shape.
- When prompt and code disagree, **resolve on the safety axis, not the convenience axis** —
  whichever interpretation fails closed.
- Treat a newly-failing pre-existing test as *evidence about your change*, not as an obstacle
  between you and shipping.

## One call cannot be exhaustive over a large space

A single completion asked to enumerate "all" of something saturates at its comfortable output
length, filled with the most salient members. More prompt pressure — "be exhaustive", "list
every one" — reshuffles the selection rather than extending it. Genuine coverage requires
**iterative passes that exclude what has already been found**, with the loop terminating on a
pass that yields nothing new.

This matters most when the output length looks plausible. A list of forty items reads like a
thorough answer whether the true count is forty or four hundred.

## Measure what the simple form already does before adding a stage

Before adding a decomposition, rewriting, or expansion step ahead of a retrieval or matching
stage, **measure what the plain query already returns.** Tokenisation frequently handles what
looks like it needs special-casing.

This is not only wasted effort if you skip the measurement — it can be negative. Extra
candidates are not free: **diluting a shortlist measurably degrades the accuracy of whatever
selects from it.** Validate any retrieval change by direct measurement, never by plausible
theory about what should help.
