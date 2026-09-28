# Secret Hygiene in Multi-Agent Systems

"Never print credentials" is only as strong as the weakest subagent — **and a report is a
print.** Multi-agent systems create secret-propagation paths that single-agent rules do
not anticipate.

## The propagation incident

An implementer subagent's **final report** quoted a local database password verbatim while
correctly describing an out-of-scope finding: that a pre-existing tracked script hard-coded
that password in a connection string.

The subagent did nothing malicious. It found a real problem and described it accurately.
But the quoted value then propagated into **four places at once**:

1. The report file the subagent wrote to shared storage.
2. The harness's own task-output file for that subagent.
3. The orchestrator's conversation transcript, the moment it read the report.
4. A second task-output file — a process listing captured for unrelated diagnostics —
   which carried a service's connection string because the service is launched with the
   credential on its command line.

One accurate sentence became four durable copies across three trust boundaries.

## The rules this produced

### Brief every subagent explicitly
Every reviewer and implementer brief carries: **never quote a credential value; write a
redaction placeholder instead.** Name any known offending file as out of lane so it is not
re-discovered and re-quoted every round.

Subagents do not inherit your instincts. A rule that lives only in the orchestrator's head
is not a rule for the fleet.

### Scan before you read a report into context
The orchestrator reads the credential from its configuration **inline**, then greps every
report and task-output file for that literal value *before* reading any of them into its
own context, redacting hits in the copies it owns.

This inverts the usual order — normally you read, then react. Here you must scan first,
because reading is the irreversible step: once a secret is in the transcript it cannot be
removed.

### Process listings are a credential surface
Anything launched with a credential on its command line exposes it to every process
listing. Diagnostic captures — the ones you take precisely when something is wrong — are
the most likely to be shared, attached to a ticket, or read into a context.

Treat any captured process listing as sensitive until scanned.

### Do not edit a live transcript in place
An in-place edit of a file the harness is actively appending to will orphan its open file
descriptor. When a secret has reached a live transcript, **record the residue in the
ledger** for a human to handle rather than attempting an in-flight scrub.

Know which of your artifacts you own (reports, your own output files) and which you do not
(a live transcript). Redact the former; report the latter.

## Design implications

- **Prefer credential delivery that never touches a command line** — environment variables
  read at start, or a secrets file with restrictive permissions.
- **Give agents the *location* of a credential, never the value.** Briefs say "read it
  from this file at run time"; they never carry the secret itself. This also means a
  leaked brief is harmless.
- **Assume every artifact an agent produces may be read by another agent**, attached to a
  ticket, or pasted into a chat. Design the artifact format on that assumption.
- **A scan is cheap; a leak is permanent.** The grep costs milliseconds. The transcript
  is forever.
