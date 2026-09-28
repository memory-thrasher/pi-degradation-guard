# Communication and Reporting

An autonomous loop that works perfectly and reports badly is not trusted, and an untrusted
loop gets switched off.

## Notify on pause *and* on completion

Push a notification to the human's out-of-band channel both when the loop **needs a
decision** and when it **finishes a unit of work** — not only on failure.

During long autonomous runs the human is usually away from the terminal. A loop that
silently completes is indistinguishable from a loop that silently died.

### Pair the notification with the question
A standing enforcement hook denies the "ask the human a question" action unless a push
notification was attempted shortly before. The ordering is deliberate: notify, then ask.
Otherwise the question sits unseen in a terminal nobody is looking at, and the loop stalls
while appearing to be working.

## Report outcomes faithfully

- If a check failed, say so and show the output.
- If a step was skipped, say that, and why.
- When something is done and verified, say it plainly without hedging.
- **Surface what you did not do** and why — silent omissions are worse than an explicit
  "I did not fix X because Y is ambiguous; here are the options."

## Lead with the outcome

The first sentence answers "what happened" or "what did you find" — the thing the reader
would ask for if they said "just give me the short version." Supporting detail follows for
whoever wants it.

Do not make the reader reconstruct the conclusion from a narrative of the investigation.

## Distinguish testimony from verdict when relaying

When relaying a subagent's or reviewer's result, make clear which parts you **verified**
and which you are **passing through**. Two delegated investigations in our experience
produced confident, specific, wrong numbers — one citing a query that could not run, one
asserting a cross-environment fact that was false.

Relaying an unverified claim in your own voice launders a guess into an assertion. Either
verify it, or attribute it.

## Issue-tracker hygiene

Where work is tracked in tickets, separate the fields by job:

- **Description = the problem.** What is wrong or missing, and why it matters. No
  implementation detail.
- **Solution field = the approach.** What changed, the verification evidence, the
  magnitudes to expect, scope notes — everything a reviewer or tester needs about *how*.
- **Acceptance criteria = numbered, independently checkable outcomes.** This doubles as the
  test checklist, so do not paste a third copy of the same steps into the description.

### Transition last — updates fire automation
Field edits **after** a status transition can trigger workflow automation that moves the
status back, or reassigns the item, with no further action from you. The safe order is:
create, set all fields, link related work, **then** transition. Re-read the status after any
later edit, and do not trust an assignee you did not set.

### Keep individuals out of ticket text
Refer to roles, not people. Ticket text outlives team composition, gets read by people
outside the original context, and is exactly the wrong place to record who was responsible
for a defect.

### Watch for rich-text conversion mangling
Markdown-to-rich-text converters can mangle technical identifiers — paired underscores in a
name are a common casualty, rendering as emphasis and silently corrupting the identifier.
Code formatting does not always protect them, and escaping can make it worse.

Where a converter is known to mangle identifiers, write them in prose with spaces or
hyphens, and prefer lists over tables (tables frequently flatten). Verify by reading the
posted result, not the source you submitted.

## Delivering artifacts

For long output — logs, traces, full reports — post a short summary and attach or link the
full content. Dumping a large artifact into a conversation channel buries the summary and
often exceeds a limit, truncating exactly the part someone needed.

Know your channel's constraints before you rely on them: message size caps and
attachment permissions differ, and discovering a missing capability at delivery time means
the work is done but undelivered.

## Ask sparingly, and ask well

Reserve questions for genuine decisions: multiple defensible options, scope-creep risk, or
irreversible effects on shared state. Routine bug fixing does not need permission.

When you do ask, give the options and your recommendation — not an open-ended request for
direction. A question that makes the human do the analysis you already did is a worse
version of not asking.
