# SUBMISSION — diff-speed (diff-speed-01-run-20261126)

## Competition
- Slug: diff-speed-01-run-20261126
- Title: Diff two texts faster, 27 November 2026
- Prize: $100 (places share $10.00 each at the top; CPU time, least first)
- Opened: 2026-11-27T06:07:00Z (13:07 WIB 27 Nov)
- Entries close: 2026-11-29T06:07:00Z (13:07 WIB 29 Nov)
- Result due: 2026-12-14T06:07:00Z
- Metric: beat house baseline makefun-diff 1.0.0 at 95% confidence to qualify; places by CPU time on the scored set (least first); a later entry passes an earlier one only when faster at 95% confidence; wall-clock/CPU ratio must stay ≤1.15× baseline's median ratio
- Escrow: ARi8pVWrH69QDDde42SxQCizkajh8TrHWCUWNgJpfcUT (mainnet, USDC)

## Entry
- Repo: https://github.com/0xsolsepatu/diff-speed (planned; created after opening)
- Program: solve.js (ES module, run(input)) + main.ts (verbatim house driver). Total repo 22,787 B (cap 1 MiB).
- Algorithm: lines interned once via Map (exact string equality) into Int32Array ids; common prefix/suffix trim; Myers forward pass with flat Int32Array V-snapshots (trace[d*d+k+d], preallocated 1<<25, growth fallback); backtrack recomputing each step's choice with the reference's exact tie-break (deletion on tie) and end-of-text guards; patch built from pieces + one join. No Hirschberg/bidirectional (can change the chosen script).

## Exactness — 0 mismatches in 1,060 cases
- Practice set 4/4 byte-identical to practice/reference/expected.json, end-to-end through main.ts.
- Differential vs reference: 1,044 random small/medium cases (empty texts, no-trailing-newline, \r/\r\n, identical texts, one side empty, all-deleted/all-inserted, repeated-line runs, vocab 1–24, up to 1,000 lines) + 12 real-generator big cases (20k–40k lines, several seeds/indices incl. CRLF and bare endings, D 3350–4278) — all match.

## Benchmark (median of 7 full-set runs, process.cpuUsage, same machine)
- Mine ~650–745 ms per 4-case set vs baseline ~1300–1405 ms → ~1.8–1.9× speedup (per-case ~150–180 ms vs ~300–370 ms). End-to-end main.ts: ~0.95 s wall vs baseline ~1.84 s.

## Build
- Builder session: 5e2a7784-a6b7-4579-8745-78625e47468c (completed 27 Nov 14:26 WIB)
- Coordinator session: ea016c8d-3164-415d-ac6d-d480862537f1 (owner.json + SUBMISSION.md)
- Local commit: 9c7b903 ("diff-speed: faster exact drop-in for makefun-diff 1.0.0")
- Gemini: spec review pre-build match on all points, cleared to proceed (one Gemini factual error caught: it said the reference tokenizes with split(/\r?\n/) — it actually uses split('\n'); not applied). Code review post-build PASS on every item, no changes requested.
- Notes: first differential run OOM-killed at 32 s (reference's retained path objects + trace in one process over many big cases); split big cases into one process each — all passed. Trace preallocated 1<<25 (D ≤ 5792) after a growth-mid-search deopt cost ~440 ms vs ~240 ms on a D=4278 case. main.ts header still says "makefun-diff 1.0.0, the house entry" — verbatim house driver, kept as RULES.txt instructs.

## Bundle + check
- Bundle: diff-speed-bundle/transcripts-diff-speed.tar.gz — 349,718 B, sha256 48af580ed8ce50cb232a867c2f706d3fe64ea88f75b2aca829d90093127a203f
  - 2 sessions verified in tar (builder 5e2a7784 + coordinator ea016c8d), 4 usage rows attached
- Local check (kit CLI): 5 passed / 0 failed / 15 skipped / 5 at submission (run 27 Nov ~17:40 WIB, HEAD 1d45276 incl. .makefun/owner.json + SUBMISSION.md)
  - transcript gates skipped: this competition does not require transcripts; exactness 0 mismatches in 1,060 cases; ~1.8–1.9× speedup

## Submission — PENDING (blocked on browser step: repo creation)
- Submission ID: —
- Claim code: — (sheet row 34 when submitted; never in chat)
- Submitted commit (GitHub SHA): —
- Server status: —
