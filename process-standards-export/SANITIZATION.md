# How this packet was checked before release

This document is published with the packet so a reader can judge the claim rather than take it
on trust.

## The goal

**An outside reader should finish these documents knowing nothing about who wrote them** — not
the organisation, its customers, its industry, its systems, its vendors, or its people. That is
a stricter bar than "contains no credentials". These files never contained a credential; the
real risk in a process document is *identification*, and most of it hides in ordinary prose
rather than in anything a blocklist recognises.

## What was done

**1. Generalised at the point of writing.** Every passage was written from an internal source
and abstracted as it was written, rather than drafted concretely and redacted afterwards.
Figures that would fingerprint a specific run are stated in non-identifying form ("four
figures", "tens of gigabytes").

**2. Automated identifier scan.** Roughly sixty literal terms — organisation, product,
repository, service, datastore, vendor, tool and platform names, plus domain vocabulary — and
nine pattern classes: issue-tracker keys, URLs, email addresses, IP addresses, absolute
filesystem paths, commit hashes, currency figures, and any number of four digits or more.
Result: **zero matches.**

**3. The scanner was proven to work before its zero was believed.** The same scanner was run
against a known-dirty internal corpus and returned **79 matches across every category**. A
clean result from an unverified detector is not evidence of anything.

**4. A vocabulary sweep — which is what actually found the one real problem.** Every
non-generic word in the packet was extracted (2,941 distinct), and the 2,126 appearing only
once or twice were reviewed by hand. This surfaced **one** noun specific to the authors'
industry, used in passing as an illustrative example of a general principle. It matched no
blocklist and read as perfectly natural English. It was replaced with a domain-neutral
equivalent.

**The lesson worth copying: a blocklist only catches the spellings someone thought of.** Domain
leakage hides in words nobody would think to forbid. Enumerate your own vocabulary and look at
the rare tail.

**5. Independent reads for inferential disclosure.** Eight reviewers, with **every one of the
sixteen files read by two of them independently** — 4,766 line-readings — briefed specifically
to hunt for passages that identify the authors *without using any forbidden word*: a
distinctive workflow, an anecdote with recognisable specifics, or a combination of individually
harmless facts that only one kind of organisation has all of. They found the same single issue
the vocabulary sweep did, and nothing else.

**6. Findings were adjudicated, not just collected.** Three high-confidence findings were
rejected after checking: a reviewer asserted that certain ordinary technical terms were unique
to one vendor's interface and therefore identifying. They are not, and the packet's own text
contradicts the premise. Reviewer confidence is not evidence.

## What was deliberately kept

The packet says in several places that some of the work involves **regulated data**, and gives
guidance for handling it. That narrows the authors to a broad class of industries and no
further. It was kept because it is load-bearing for the readers who most need this material,
and because it identifies no one.

## Scope of the claim

This describes the checks applied, not a guarantee. Everything above is repeatable: the
identifier scan, the control run, the vocabulary sweep, and the two-reader pass are all cheap,
and re-running them after any edit is the intended practice rather than an exceptional event.
