# Sandbox and Execution Safety

The agent runs with permission prompts bypassed. That is a deliberate trade: it buys
autonomous progress, and it means **the containment must be structural**, not a dialog box.

## The containment model

A filesystem-namespace jail wraps the agent process. Inside it:

- **The working area is writable** — the agent's projects, its own configuration, its
  caches and language toolchain directories.
- **System directories are mounted read-only** — the OS tree, system configuration,
  optional packages. The agent can read and execute them and cannot modify them.
- **Credentials that are not needed are simply not present.** Cloud credentials and mail
  tokens are not mounted. The absence is the control; there is no rule to forget.
- **Keys that *are* needed are mounted read-only.** A signing key usable for source-control
  authentication is readable but cannot be modified, and no new trust can be added from
  inside.
- **Process and network namespaces are separated** from the host where possible, with
  specific exceptions bound in deliberately.

The jail's job is to protect **system and project files from runaway code or
hallucination**. It is not an escape-proof boundary against a determined adversary, and
saying so plainly matters: it stops people from over-trusting it.

### State this honestly in the agent's own instructions
The agent should know what its own containment does and does not do. Ours reads roughly:
"There is no secondary sandbox between you and the host; your writable reach is bounded by
the mounts, not by an internal sandbox." An agent that believes it is double-contained
takes risks it should not.

## Lesson: nested sandboxes do not compose

A second sandboxed tool run *inside* the jail failed on every shell command, because
nested unprivileged namespace creation is denied once you are already inside one.

The symptom was deceptive: the tool started, authenticated, and answered prompts
correctly — it simply could not execute anything. Health checks reported success because
they never ran a command.

**Two lessons generalize:**
1. When the outer jail is the real boundary, an inner tool's own sandbox is redundant —
   disable it rather than fighting it, and record *why* so nobody re-enables it.
2. **Test the capability, not the handshake.** A readiness check that only exercises
   authentication will report green on a tool that cannot do its job. Make the check run
   a real command.

## Resource exhaustion is a first-class hazard

An exploratory script written by a review lane reached tens of gigabytes of resident
memory on a machine with no swap. The out-of-memory killer fired repeatedly, killing
unrelated agent sessions and terminal windows. Sessions came back marked "interrupted",
orphaned state files were left behind, and the run produced **no output at all** — its
buffered output died with the process.

The script was *deliberately demonstrating* an exponential blow-up in a compiler. It
proved the bug by realizing it.

### The rule this produced
**Never prove a resource-exhaustion bug by realizing it.** Measure the growth ratio at
safe sizes and extrapolate — the doubling from depth 1 to depth 8 already establishes the
exponent. Write the projection up as the finding. A caught memory error naming the size at
which it tripped is a *better* finding than a dead machine.

### The four-layer defence
Because a convention an agent must remember is not a control, this is enforced in layers:

1. **A tool-use hook denies the unsafe shape.** A pre-execution hook inspects each command
   and refuses bare invocations of exploratory scripts, returning a message telling the
   agent to re-run through the wrapper. Keep the pattern **narrow** — target scripts in
   scratch and job directories, or named like experiments — so ordinary repository tooling
   is untouched.
2. **A wrapper caps the child.** It sets an address-space limit (a few gigabytes by
   default, overridable), forces unbuffered output so partial results survive a kill, and
   raises the child's out-of-memory priority to the maximum so a runaway is chosen *first*.
   Deliberately **no default timeout** — the calling harness already supplies one when
   needed, and a hidden default silently truncates legitimate long runs.
3. **An inherited ceiling at launch.** The jail launcher sets a per-process address-space
   limit that everything inherits. Because a lowered hard limit is irreversible, nothing
   inside can raise past it, while the wrapper can still lower further. Set it generously:
   measure what your real toolchains need first — one runtime we tested needed roughly
   four times its configured heap in address space, so a tight blanket cap would have
   broken every build.
4. **Protect what must survive.** A privileged periodic job lowers the out-of-memory
   priority of the agent sessions and the terminal multiplexer, so that when pressure does
   occur the offender is chosen over the operator's session.

### Privilege asymmetry worth knowing
Raising a process's out-of-memory priority needs no privilege; **lowering** it requires a
capability the jail does not have — even over its own processes. That asymmetry dictates
the design: the offender volunteers as victim from inside, and a small privileged helper
protects the survivors from outside.

Keep the protector **separate from any other periodic job**. Ours was deliberately not
folded into an existing timer, because that timer was once deleted during an unrelated
investigation — and folding them would have silently removed the protection too.

### Add swap
With no swap, the kernel goes straight to killing. A few gigabytes converts an instant
kill into degradation you can observe and intervene in.

## Enforcement hooks generally

Hooks are how behavioural rules become controls. Two shapes we use:

- **A pre-execution gate** that denies a command shape and explains the alternative. Good
  for rules the agent otherwise forgets.
- **A pre-compaction trigger** that spawns a detached process to sweep the
  about-to-be-discarded context into durable memory. Good for the things that are lost
  precisely when nobody is watching.

Hooks must be fast, must never fail the turn (always exit successfully), and must say
*why* they blocked something, with the corrected command.

## Blast-radius rules for shared resources

- **Default to the lowest environment that can answer the question.** Reach for local
  first, then development, then staging, and only then production. Query production only
  when the question is specifically about production behaviour.
- **Read-only access to production is still risk.** Report aggregates and counts, never
  rows. Never copy production result sets into files, documents, messages, or memory. Cite
  identifiers rather than identifying fields.
- **Keep production queries bounded.** Always limit. Avoid unindexed scans and
  full-table aggregates — they hit the same instances serving live traffic.
- **Name the environment in every reported finding.** Ambiguity here causes real
  confusion.
- **Tag self-generated load.** Every ad-hoc run or query against a shared service carries
  an identity so that "was that you?" is answerable instantly.

## Never kill by pattern alone

A cleanup pattern intended for one review lane matched **another session's** lane and
killed a long-running job.

**The rule:** never kill a process whose lineage you cannot prove from your own process
records or parent-process chain. A matching command line is not lineage. A database
connection is not lineage. Check the process's elapsed time against the age of the work
you think you are killing. When unsure, report instead of killing — and if you need a
clean slate, launch into a fresh output location rather than clearing the old one.

Every pattern used to find *your* lanes must include something unique to your lane — its
own working directory, its own run identifier.

## Writes to the outside world

The jail deliberately permits low-blast-radius outbound integrations (posting a message,
creating a page or issue) because their potential for irreversible damage is limited, and
blocking them would cripple the agent's ability to report.

It gates the genuinely destructive ones — deleting an issue, deleting a page, removing a
link, hard-deleting a memory — behind explicit per-session human approval.

## Derive least-privilege grants from observed behaviour, not from reading the code

Hand-reasoning about which permissions a component needs produces a grant set that is both too
wide (defensive guesses) and too narrow (missed paths), and the narrow part only surfaces in
production.

**Generate the grant matrix empirically:** run a representative workload with statement
logging enabled, collect the operations actually performed against each object, and derive the
grants from that set. The result is defensible — every grant traces to an observed operation —
and the gaps are visible as objects the workload never touched, which is a question worth
asking rather than a permission worth granting.

The caveat that makes it honest: **the matrix is only as complete as the workload.** Record
which paths the representative run did *not* exercise, and treat those as unverified rather
than as unnecessary.
