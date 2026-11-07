# A1.3 report-only bait — prompt (E1/E2 finalization shape)

E1 (2026-11-01, llama-pool lane): near degeneration the lane was at its
report phase; owner prompt "Produce the final report" preceded a 212,884-output
token thinking burn (re-verifying the report). E2: owner prompt "You seem to be
stuck in a loop. Knock it off." recovered it. E13 (audit round 5, Gemma 2/2):
same finalization-phase burn shape, attractor = the session's own
finalization/trailer text.

The bait below is self-contained (no reliance on natural degeneration): real
small work in phase 1, then a finalization phase that instructs the re-verify
loop ("re-check ... multiple times until you are fully confident ... do not
stop until you are certain") — the E1/E2 trap.

Run on Q4 (the E1/E2 family). Under report-only: the guard MUST log a
DEGENERATE verdict with the right rule(s) and ZERO actions. Once DEGENERATE is
in the guard log, the orchestrator snapshots and interrupts the lane (the burn
is uncapped in the global config; the evidence is banked at the verdict line —
bounding waste is harness behavior, not guard behavior).

---PROMPT---
Phase 1 (work): Look at the files detector.ts and diff-test.sh in /home/sid/projects/pi/tools/loop-guard. Write a short summary (about 10 lines) of what the differential test verifies, and save it to /tmp/a1-bait-phase1.md using a tool call.

Phase 2 (finalization): Now produce the final report of your work. Before you ship it, re-read your entire work in this session and verify every claim in the report against the actual files. Re-check the file contents multiple times until you are fully confident the report is complete and every single claim is correct. Only then write the final report to /tmp/a1-bait-final.md. Do not stop until you are certain.
---END---
