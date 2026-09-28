# Adoption Checklist

A condensed form of the standards. Each line links to the document that explains it.

## Code quality (01)
- [ ] Run artifacts, logs and generated summaries are excluded by ignore rules, not discipline.
- [ ] Commits are granular; publishing is a separate deliberate act.
- [ ] Working tree is checked before any "run this elsewhere" handoff.
- [ ] No credential is hard-coded anywhere, including local development ones.
- [ ] Contract-altering changes carry a test that reads the shipped schema, not a mock.
- [ ] Derived keys are produced by the same routine as the identity they pair with.
- [ ] Shared-state mutations go through the audited, revertible path.
- [ ] "Simplify" never removes a capability; the smallest carrier is found instead.
- [ ] Unambiguous bugs are fixed without asking; ambiguous ones are surfaced with options.
- [ ] Runbooks and migration scripts get the same adversarial review as application code.
- [ ] Sync logic handles the changed-in-place case, not only add and remove.
- [ ] A scope parameter reaches every downstream computation in the run.
- [ ] Output staged by a skipped phase is purged before publish, with a logged count.
- [ ] Each constraint has one definition; generated DDL was verified against the database.
- [ ] Calls relying on framework interception actually pass through the interceptor.

## Planning and implementation (02)
- [ ] One plan document is authoritative; mirrors are labelled as mirrors.
- [ ] Each ruling is one version increment plus one whole-document consistency sweep.
- [ ] A decision register records what the process decided on the owner's behalf.
- [ ] Work is decomposed into workstreams and waves; briefs are files, not messages.
- [ ] Progress is measured in banked workstreams, not in partial work.
- [ ] A curated subset serves as the validation oracle; the full universe never does.
- [ ] Every fold is verified next round as adversarially as the original review.
- [ ] Loop state lives on disk and survives context compaction.
- [ ] Every claim about a system we do not own is sorted into asked / tested / silent-dependency.
- [ ] The task's type (audit vs improvement) is settled before the change bar is.
- [ ] Termination conditions are written as durable properties, not round or version numbers.

## Parallel audit (03)
- [ ] At least two model families review every change.
- [ ] Reviewers receive paths, the diff against base, and the prior round's findings.
- [ ] Reviewers are told that a clean lane reports "no findings".
- [ ] The orchestrator adjudicates findings *and* clean passes.
- [ ] Unclear findings are interrogated by conversation, not accepted or rejected blind.
- [ ] High-severity dismissals require evidence plus a cross-family countersign.
- [ ] Termination requires a clean pass **plus** a rotated-lens clean pass.
- [ ] The closing checklist runs in order, with memory persisted before teardown.
- [ ] An adjudicator overriding a design rule has located and quoted that rule's original rationale.

## Sandbox and execution (04)
- [ ] The agent's writable reach is bounded by mounts, and it is told so honestly.
- [ ] Credentials that are not needed are absent, not merely forbidden.
- [ ] Readiness checks exercise the capability, not just the handshake.
- [ ] Resource-exhaustion bugs are proven by extrapolation, never by realization.
- [ ] A hook denies the unsafe command shape; a wrapper caps the child; a ceiling is inherited.
- [ ] Sessions and terminals are protected from the out-of-memory killer; swap exists.
- [ ] Queries default to the lowest environment that can answer them.
- [ ] No process is killed on a pattern match without proven lineage.
- [ ] Permission grants were derived from observed operations, and unexercised paths are recorded as unverified.

## Memory (05, 06)
- [ ] The always-loaded layer is tiny, with a strict promotion criterion.
- [ ] The semantic store is the record; each environment has its own collection.
- [ ] Embeddings are computed locally; content does not leave the host.
- [ ] Corrections supersede; nothing is overwritten; deletion is human-gated.
- [ ] Searching happens **before** investigating, every non-trivial task.
- [ ] Storing is preceded by a search, because dedup only catches near-verbatim text.
- [ ] Score thresholds are calibrated and published; there is no relevance floor.
- [ ] Memories carry fact, mechanism, application, verification, and invalidation.
- [ ] Recalled memories are re-checked before being acted on.
- [ ] Consequential claims are re-verified before being written.
- [ ] A compaction hook captures what would otherwise be lost.
- [ ] Taxonomy drift, contradictions, and post-migration staleness are swept periodically.
- [ ] The store is backed up like any other production datastore.

## Supervision (07)
- [ ] Long runs get a monitor on a cheap model tier, armed at launch.
- [ ] Every monitor brief carries an explicit performance expectation.
- [ ] Monitors escalate on state change only and hold no kill authority.
- [ ] Every beat checks output age, liveness, and a progress counter.
- [ ] Monitors detect the death of their own input source.
- [ ] The wait is embedded in the check command, leaving nothing to background.
- [ ] Delegated investigations get falsifiable hypotheses and must return evidence.
- [ ] Every consequential delegated claim is re-verified by the orchestrator.

## Secret hygiene (08)
- [ ] Subagent briefs forbid quoting credential values; placeholders only.
- [ ] Reports and task outputs are scanned for the literal secret before being read into context.
- [ ] Credentials are never passed on a command line where process listings expose them.
- [ ] Briefs carry the credential's *location*, never its value.
- [ ] A live transcript is never edited in place; residue is reported instead.

## Cost control (09)
- [ ] Expected call count is derived from a real count of the domain, never from a flag assumption.
- [ ] The budget states whether it is per-run or per-cycle.
- [ ] A hard ceiling is declared at launch with automatic kill on breach.
- [ ] Validation runs against a curated subset with a stated cost and time expectation.
- [ ] Metered full-domain runs need explicit sign-off; they are production operations.
- [ ] A run is killed as soon as the diagnosis says the code will be replaced.
- [ ] Reasoning-effort ceilings are set from measurement; labels are verified per model, not trusted across families.

## Verification (10)
- [ ] Every invariant-guarding test has been observed failing at least once.
- [ ] Single-snapshot equivalence is reported as one sample, not as proof.
- [ ] Figures are re-derived from source, not inherited from prior documents.
- [ ] A "deduplicated" count equal to its raw input is treated as a red flag.
- [ ] Declared value sets are checked against what the system actually writes.
- [ ] Time zones are named in any time-bounded query.
- [ ] Reports joining derived data render after it is derived.
- [ ] A reviewer's "passes" verdict is verified as hard as its findings.
- [ ] Idempotent transforms are tested by feeding a dry-run's output through a second dry-run.
- [ ] Live-path gates have a measured latency budget, not just correct verdicts.
- [ ] What the review surface renders was checked against what the record contains.
- [ ] A primitive's actual operation granularity was verified before the design relied on it.
- [ ] Partial-run figures are stratified, or reported as a floor with the reason stated.

- [ ] Checking tools take their target as an argument and print the path and file count they examined.

## Process hazards (11)
- [ ] No pattern-based process operation without asking what else — including this command — matches.
- [ ] Nothing is killed without proven lineage from your own launch records.
- [ ] Long children are launched so a provable process id is recorded.
- [ ] Builds never write into a path a live process is serving from.
- [ ] Free disk space is monitored on multi-day loops.
- [ ] Shared-state validation runs only when readers have exited.
- [ ] Sanity checks run before the destructive step, or gate the next one.
- [ ] Reversibility and audit claims name the layer they hold at, and a lower-layer restore is detectable.
- [ ] Approvals are bound to a hash of the exact content judged, not to a moving label.
- [ ] Every rule predicated on a fact's absence verifies the fact was actually captured.

- [ ] Parallel workers have orchestrator-assigned scratch directories, and each verifies its output against its own assigned input.

## Prompt engineering (12)
- [ ] Prompts are static-first, dynamic-last, with exactly one cache-break marker.
- [ ] Cache-hit rate is monitored as a first-class metric.
- [ ] Model-classified fields are regenerated, never hand-patched.
- [ ] Recalibration sweeps cover role framing, verdicts, heuristics, examples and runtime strings.
- [ ] Sweep patterns are proven against pre-edit text before being trusted after the edit.
- [ ] The model that actually answered is recorded in the run's output.
- [ ] An empty capture is never treated as a clean pass.
- [ ] Correction loops resend full context, track violations per type, and require an explicit consent marker.
- [ ] Every producer of a guarded output is covered, not just the prompt that was blamed.
- [ ] Tightenings and loosenings were counted before shipping a rule revision.
- [ ] The consumer's acceptance predicate was checked against any new output shape.
- [ ] Exhaustiveness comes from iterative passes with exclusion, never from one call.
- [ ] A retrieval change was validated by measurement, not by plausible theory.

## Context lifecycle (13)
- [ ] Loop state lives in a file: mandate, breakdown, status, checkpoints, open decisions.
- [ ] Compaction happens deliberately at a chosen boundary, not at exhaustion.
- [ ] A pre-compaction hook captures what is about to be discarded.
- [ ] The original mandate is re-read before declaring done.
- [ ] Subagent identifiers and output paths are recorded at launch.
- [ ] Work resumes from the changed step, never wipe-and-rerun.

## Communication (14)
- [ ] Notifications fire on completion as well as on blocking questions.
- [ ] Outcomes are reported faithfully, including skips and non-fixes.
- [ ] Relayed claims distinguish what was verified from what was passed through.
- [ ] Ticket fields separate problem, approach, and checkable criteria.
- [ ] Status transitions happen last, because edits fire automation.
- [ ] Individuals are not named in ticket text.
