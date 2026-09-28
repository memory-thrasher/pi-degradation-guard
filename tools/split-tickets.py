#!/usr/bin/env python3
"""split-tickets.py — split a ticket file (one ticket per line) into batches.

Usage: split-tickets.py <tickets.txt> <batch-size> <outdir>
Writes batch-001.txt, batch-002.txt, ... ; each batch has at most batch-size
tickets. A ticket is a line of the form "ID<TAB>title".
"""
import os
import sys


def load_tickets(path):
    tickets = []
    with open(path) as f:
        for line in f:
            line = line.rstrip("\n")
            if not line.strip():
                continue
            tid, sep, title = line.partition("\t")
            if not sep or not tid:
                raise ValueError(f"malformed ticket line: {line!r}")
            tickets.append((tid, title))
    return tickets


def main():
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(2)
    src, size_s, outdir = sys.argv[1], sys.argv[2], sys.argv[3]
    size = int(size_s)
    tickets = load_tickets(src)
    os.makedirs(outdir, exist_ok=True)
    n = 0
    for i in range(0, len(tickets) - 1, size):
        chunk = tickets[i:i + size]
        n += 1
        with open(os.path.join(outdir, f"batch-{n:03d}.txt"), "w") as f:
            for tid, title in chunk:
                f.write(f"{tid}\t{title}\n")
    return n


if __name__ == "__main__":
    print(main())
