// Fast exact drop-in for makefun-diff 1.0.0.
//
// run(input) returns, for { old, new } two texts, exactly the patch string
// makefun-diff 1.0.0's diffPatch returns: the same line splitting (after every
// '\n' only; a last line without '\n' is a line too), the same common
// prefix/suffix trim, the same Myers greedy search (furthest-into-old-text,
// deletion on tie, no move past either text's end, no edge-diagonal pruning,
// every run of equal lines followed as far as it goes, first path to reach
// both ends wins), and the same patch format (header, hunks with 3 context
// lines, deletions before insertions, '%' after a line with no newline).
//
// Speed over the reference comes from structure, not from a different
// algorithm: lines are interned once (a Map<string, number> keyed by line
// content, exact string equality, so no hash-collision risk) and the search
// works on Int32Array line ids; the search keeps flat Int32Array V-snapshots
// (one per depth d, V_d at trace[d*d + k + d], preallocated, no per-step
// allocation) instead of allocating a linked path object per (d, k) step;
// the script is recovered by backtracking through those snapshots,
// recomputing each step's choice with the reference's exact tie-break and
// end-of-text guards; and the patch is built from pieces plus a single join,
// with no per-line string concatenation. No Hirschberg / linear-space
// shortcut is used: those find an optimal path, not necessarily the
// reference's first path, so they can diverge on the ambiguous repeated-line
// cases this competition draws. Pure function of its input: fresh state per
// call, nothing cached between cases, no I/O, no randomness, no clock use.

const KEEP = 0;
const DELETE = 1;
const INSERT = 2;

/**
 * Split a text into lines exactly like the reference (after every '\n') and
 * intern them. Returns { parts, last, n, ids }: parts is text.split('\n'),
 * last its last index, n the line count, ids the line ids. Line i has a
 * newline iff i < last. Interning keys are the line contents for lines with
 * a newline, and content + '\n' for the (at most one) bare last line: a
 * content holds no '\n', so a bare key can never collide with a newline key,
 * while a bare line "abc" correctly differs from the line "abc\n".
 */
function tokenize(text, intern) {
  const parts = text.split('\n');
  const last = parts.length - 1;
  // The empty text has no lines; a trailing '' part (text ends in '\n') is no line.
  const n = parts[last] === '' ? last : parts.length;
  const ids = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    ids[i] = i < last ? intern(parts[i]) : intern(parts[i] + '\n');
  }
  return { parts, last, n, ids };
}

/**
 * Myers forward pass on the trimmed middle (id arrays A of length n, B of
 * length m; fresh Int32Arrays). Returns { trace, D, kFinal }. trace holds
 * V_d at trace[d*d + k + d] = x, the old lines consumed after the depth-d
 * snake on diagonal k (x in [0, n]), or -1 for an unreachable diagonal.
 * Only diagonal kFinal = n - m can reach (n, m), so the finish is checked
 * once per depth instead of once per diagonal.
 */
function myersForward(A, B, n, m) {
  const kf = n - m;
  const absKf = kf < 0 ? -kf : kf;
  // Preallocated for D up to 5792 ((D+1)^2 entries); the growth below is a
  // rare fallback (observed D on generator cases is 3350-4280) that keeps
  // correctness for any larger D. Growing mid-search would deopt the hot
  // loop, so the initial size is chosen to make it effectively unreachable.
  let cap = 1 << 25;
  let trace = new Int32Array(cap);
  // d = 0: the initial snake from (0, 0). The snake loop needs no y bound:
  // an out-of-range read of B is undefined, never equal to a line id.
  let x = 0;
  let y = 0;
  while (x < n && A[x] === B[y]) { x++; y++; }
  trace[0] = x;
  if (x === n && y === m) return { trace, D: 0, kFinal: 0 };

  for (let d = 1; d <= n + m; d++) {
    if ((d + 1) * (d + 1) > cap) {
      let nc = cap;
      while (nc < (d + 1) * (d + 1)) nc *= 2;
      const grown = new Int32Array(nc);
      grown.set(trace);
      trace = grown;
      cap = nc;
    }
    const row = d * d;
    const prevRow = (d - 1) * (d - 1);
    // j = 0 (k = -d): insertion source only (diagonal -d+1 at d-1, index prevRow).
    {
      const xIns = trace[prevRow];
      const k = -d;
      let xx = xIns >= 0 && xIns - 1 - k < m ? xIns : -1;
      if (xx >= 0) {
        let yy = xx - k;
        while (xx < n && A[xx] === B[yy]) { xx++; yy++; }
      }
      trace[row] = xx;
    }
    // Interior j = 1..d-1 (k = -d+2 .. d-2): both sources in range.
    // delVal is the deletion's reach into the old text (or -1 when the
    // deletion is no candidate: no path, or the old text already consumed);
    // insVal the insertion's (or -1). The deletion wins ties, exactly the
    // reference's rule (byDeletion = xDel, byInsertion = xIns - 1, so
    // deletion iff xDel + 1 >= xIns).
    let rD = prevRow;
    let rI = prevRow + 2;
    let rW = row + 2;
    let k = -d + 2;
    for (let j = 1; j < d; j++, rD += 2, rI += 2, rW += 2, k += 2) {
      const xDel = trace[rD];
      const xIns = trace[rI];
      const delVal = xDel >= 0 && xDel < n ? xDel + 1 : -1;
      const insVal = xIns >= 0 && xIns - 1 - k < m ? xIns : -1;
      let xx = delVal >= insVal ? delVal : insVal;
      if (xx >= 0) {
        let yy = xx - k;
        while (xx < n && A[xx] === B[yy]) { xx++; yy++; }
      }
      trace[rW] = xx;
    }
    // j = d (k = d): deletion source only (diagonal d-1 at d-1, index prevRow + 2d - 2).
    {
      const xDel = trace[prevRow + 2 * d - 2];
      const k = d;
      let xx = xDel >= 0 && xDel < n ? xDel + 1 : -1;
      if (xx >= 0) {
        let yy = xx - k;
        while (xx < n && A[xx] === B[yy]) { xx++; yy++; }
      }
      trace[row + 2 * d] = xx;
    }
    if (d >= absKf && ((d - kf) & 1) === 0 && trace[row + kf + d] === n) {
      return { trace, D: d, kFinal: kf };
    }
  }
  throw new Error('makefun-diff: the search ended without reaching both ends');
}

/**
 * Recover the edit script's runs from the forward snapshots, in order.
 * Recomputes each step's choice with the reference's exact rules, so the
 * path is the reference's first path, not merely an optimal one.
 */
function backtrackRuns(trace, n, m, D, kFinal) {
  // Runs in reverse order (merged as they are produced, so no per-line array).
  const revRuns = [];
  const pushOp = (kind) => {
    const lastRun = revRuns.length === 0 ? undefined : revRuns[revRuns.length - 1];
    if (lastRun !== undefined && lastRun.kind === kind) lastRun.count++;
    else revRuns.push({ kind, count: 1 });
  };
  let x = n;
  let y = m;
  let k = kFinal;
  for (let d = D; d >= 1; d--) {
    const prevRow = (d - 1) * (d - 1);
    const prevOff = d - 1;
    const prevLo = -(d - 1);
    const prevHi = d - 1;
    const xDel = k - 1 >= prevLo ? trace[prevRow + (k - 1) + prevOff] : -1;
    const xIns = k + 1 <= prevHi ? trace[prevRow + (k + 1) + prevOff] : -1;
    const canRemove = xDel >= 0 && xDel < n;
    const canAdd = xIns >= 0 && xIns - 1 - k < m;
    let del;
    if (canRemove && (!canAdd || xDel >= xIns - 1)) del = true;
    else if (canAdd) del = false;
    else throw new Error('makefun-diff: backtrack found no predecessor');
    // Post-edit point, then the snake that ran from it to (x, y).
    let xe;
    let ye;
    if (del) { xe = xDel + 1; ye = xe - k; } else { xe = xIns; ye = xe - k; }
    const keeps = x - xe;
    for (let i = 0; i < keeps; i++) pushOp(KEEP);
    pushOp(del ? DELETE : INSERT);
    // Step back to the source point on the predecessor diagonal.
    if (del) { x = xDel; y = xDel - (k - 1); k = k - 1; }
    else { x = xIns; y = xIns - (k + 1); k = k + 1; }
  }
  // The depth-0 snake, from (0, 0) to (V_0[0], V_0[0]).
  for (let i = 0; i < x; i++) pushOp(KEEP);
  revRuns.reverse();
  return revRuns;
}

/** makefun-diff 1.0.0's answer for one case's input. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const map = new Map();
  let nextId = 0;
  const intern = (line) => {
    let id = map.get(line);
    if (id === undefined) {
      id = nextId++;
      map.set(line, id);
    }
    return id;
  };
  const a = tokenize(input.old, intern);
  const b = tokenize(input.new, intern);
  const n = a.n;
  const m = b.n;
  const A = a.ids;
  const B = b.ids;

  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && A[prefix] === B[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && A[n - 1 - suffix] === B[m - 1 - suffix]) suffix++;

  const midN = n - prefix - suffix;
  const midM = m - prefix - suffix;
  let midRuns;
  if (midN === 0 && midM === 0) {
    midRuns = [];
  } else if (midN === 0) {
    midRuns = [{ kind: INSERT, count: midM }];
  } else if (midM === 0) {
    midRuns = [{ kind: DELETE, count: midN }];
  } else {
    // Fresh copies: subarray views measure slower in the hot loop.
    const midA = new Int32Array(A.subarray(prefix, n - suffix));
    const midB = new Int32Array(B.subarray(prefix, m - suffix));
    const { trace, D, kFinal } = myersForward(midA, midB, midN, midM);
    midRuns = backtrackRuns(trace, midN, midM, D, kFinal);
  }

  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  for (const r of midRuns) runs.push(r);
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // The change runs: each a stretch of deletions and insertions between two
  // kept lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes.length === 0 ? undefined : changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // The hunks: change runs at most 2 * 3 kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks.length === 0 ? undefined : hunks[hunks.length - 1];
    const prev = h === undefined ? undefined : h[h.length - 1];
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 6) h.push(c);
    else hunks.push([c]);
  }

  // The patch, built from pieces plus one join (no per-line concatenation):
  // a line with a newline is (op, content, '\n'); a bare last line is
  // (op, content, '\n%\n'), exactly the reference's written().
  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  const oldParts = a.parts;
  const newParts = b.parts;
  const oldLast = a.last;
  const newLast = b.last;
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - 3);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(3, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) {
        if (at < oldLast) out.push('=', oldParts[at], '\n');
        else out.push('=', oldParts[at], '\n%\n');
      }
      for (let i = 0; i < c.dels; i++) {
        const j = c.o + i;
        if (j < oldLast) out.push('-', oldParts[j], '\n');
        else out.push('-', oldParts[j], '\n%\n');
      }
      for (let i = 0; i < c.ins; i++) {
        const j = c.p + i;
        if (j < newLast) out.push('+', newParts[j], '\n');
        else out.push('+', newParts[j], '\n%\n');
      }
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) {
      if (at < oldLast) out.push('=', oldParts[at], '\n');
      else out.push('=', oldParts[at], '\n%\n');
    }
  }
  return out.join('');
}
