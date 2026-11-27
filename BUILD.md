# BUILD — diff-speed (make.fun diff-speed-01-run-20261126)

Entry: a faster exact drop-in for makefun-diff 1.0.0. `solve.js` (ES module,
`run(input)` → patch string) + `main.ts` (verbatim copy of the house baseline
driver: reads `/input/cases.json`, answers each case with `run`, writes
`/output/answers.json`, `--no-incremental-marking`). Node 22, no dependencies.

## Algorithm

Same algorithm as the reference, restructured for speed — no different
algorithm, no Hirschberg / bidirectional / linear-space shortcut (those find
*an* optimal path, not necessarily the reference's *first* path, so they can
diverge on the ambiguous repeated-line cases this competition draws).

1. **Tokenize + intern.** Split each text on `'\n'` exactly like the
   reference (a last line without `'\n'` is a line too; empty text has no
   lines). Lines are interned once in a single `Map<string, number>` keyed by
   line content (newline lines) or content + `'\n'` (the at most one bare last
   line — a content holds no `'\n'`, so a bare key can never collide with a
   newline key); the search then works on `Int32Array` line ids. Exact string
   equality throughout — no hashing shortcut, no collision risk.
2. **Common prefix/suffix trim** on ids, identical to the reference. Fast
   paths: identical texts (header only), empty middle, one side empty.
3. **Myers forward pass with flat V-snapshots.** `V_d` lives at
   `trace[d*d + k + d]` in one preallocated `Int32Array` (1<<25 entries, D up
   to 5792, with a growth fallback that preserves all rows) instead of a
   linked path object per `(d, k)` step. Edge-split loop (`j=0` insertion-only,
   `j=d` deletion-only, interior both sources); `delVal`/`insVal` selection
   reproduces the reference's rule exactly (deletion wins ties;
   `canRemove` ⟺ path defined and old text not consumed,
   `canAdd` ⟺ path defined and `xIns - 1 - k < m`); snake following with
   `while (xx < n && A[xx] === B[yy])` (out-of-range typed-array reads are
   `undefined`, never equal to an id, so no `y` bound check is needed);
   finish checked once per depth (only diagonal `kf = n - m` can reach
   `(n, m)`).
4. **Backtrack** through the snapshots, recomputing each step's choice with
   the reference's exact `canRemove`/`canAdd` + tie-break, snake length
   `x - xe`, runs merged in reverse then reversed.
5. **Patch** built exactly like the reference (change runs, hunks sharing runs
   ≤ 6 kept lines apart, 3 context lines, deletions before insertions, `%`
   after a line with no newline, header counts), assembled from pieces plus
   one `join` — no per-line string concatenation.

## Exactness test results — 0 mismatches in 1060 cases

- **Practice set: 4/4** byte-identical to `practice/reference/expected.json`
  (also verified end to end through `main.ts`).
- **Differential vs the reference** (`vendor/makefun-diff/index.js`,
  imported in the test harness only, never shipped): **1044 random
  small/medium cases, 0 mismatches** — two seeds × 522 cases: hand-picked
  edges (empty texts, `"\n"` only, no-trailing-newline on either/both sides,
  `\r` / `\r\n` mixes, identical texts, one side empty, all-deleted /
  all-inserted, repeated-line runs, swaps, block moves) plus shapes from 0–1000
  lines, edit counts 0–300, vocabulary sizes 1–24 (vocab 1–3 = extreme
  ambiguity), CRLF and bare endings in all combinations.
- **Generator-drawn big cases: 12/12, 0 mismatches** — the real
  `program/generator/subject/diff-pairs.mjs` generator with several seeds and
  indices 0–5 (covers CRLF pairs and old/new/both bare endings), 20k–40k
  lines, D (deleted + inserted) 3350–4278, hunks 887–1261.

## Benchmark (local, same machine, `process.cpuUsage`, median of 7 full-set runs)

| | mine | baseline (makefun-diff 1.0.0) |
|---|---|---|
| 4-case practice set, median CPU | ~650–745 ms | ~1300–1405 ms |
| per-case median CPU | ~150–180 ms | ~300–370 ms |
| **speedup** | | **~1.8–1.9×** |

(Three bench runs: 724.6 vs 1405.4 ms = 1.94×; 710.8 vs 1360.3 ms = 1.91×;
745.1 vs 1353.5 ms = 1.82×. Noisy shared VM; the gap is consistent.)
The baseline's own `main.ts` end-to-end run on the practice set took ~1.84 s
wall / ~1.72 s CPU; this entry's `main.ts` took ~0.95 s wall / ~0.79 s CPU
on the same machine.

Findings while tuning: growing the trace mid-search (initial cap 1<<24, a
D=4278 case) cost ~440 ms vs ~240 ms — the growth deopts the hot loop. Fixed
by preallocating 1<<25 (D ≤ 5792, observed D 3350–4280); growth remains only
as a correctness fallback. Micro-optimizations measured and kept: j-indexed
loop with running pointers, per-depth (not per-diagonal) finish check,
single-store formulation, fresh `Int32Array` copies of the middle (subarray
views measured slower), pieces + one join for the patch.

## Repo size

15,989 bytes before this file (solve.js 12,348; main.ts 1,579; package.json 23;
README.md 971; LICENSE 1,068) — plus this BUILD.md (~4 KB), far under the
1,048,576-byte cap.

## Gemini reviews (mandatory, standing rule)

- **Spec review (before building), gemini-3.5-flash-lite:** Match on all
  points — V-snapshot backtrack reproduces the reference's first-path script
  exactly; interning exact; patch replication exact; Hirschberg correctly
  avoided; cleared to proceed. One Gemini factual claim was WRONG and was
  verified against the source before use: it described the reference
  tokenization as `split(/\r?\n/)` — the reference (`index.js` `tokenize`)
  actually uses `text.split('\n')` only. My implementation uses `split('\n')`;
  the wrong claim was not applied.
- **Code review (after building), gemini-3.5-flash-lite:** Pass on every
  item — tokenize/intern key scheme, trim/fast paths, forward loop (edge
  indices, guards, tie-break, snake safety, finish check), backtrack,
  patch building, trace memory safety (128 MiB virtual, within the 1024 MB
  sandbox), growth fallback, skill checklist (in-window build, MIT LICENSE,
  size cap, `main.ts` at root, dependency-free ES module). No changes
  requested. Its line numbers and quoted fragments were spot-checked against
  `solve.js` and match.

## Notes for the coordinator (push/submit — NOT done by this builder)

- Workdir: `/home/hatch/workspace/makefun-diff-speed`; repo name `diff-speed`.
- Do NOT push/submit from this session — build + verify only, per the task.
- Files: `solve.js`, `main.ts`, `package.json` (`{"type": "module"}`),
  `README.md` (template-filled, no referral code — plain `https://make.fun/`
  footer link), `LICENSE` (MIT), `BUILD.md` (this file).
- The `main.ts` header comment still says "makefun-diff 1.0.0, the house
  entry" — it is the verbatim house driver, kept as RULES.txt instructs
  ("An entry keeps this driver and replaces solve.js").
