// Works out where the 70-draw cycles start when nobody has said. Pure functions, no DOM or framework,
// so it runs in Node too.
//
// Cycles repeat every 70 pool draws, so there are only 70 possible starts. Each one splits the log
// into cycles, and it fits when every one of those cycles could be real: w counts as turquoise or
// blue, and * (like any draw made before the log starts) as anything. e's come from outside the pool
// and are left out (see draws.js). A start is named by the first pool draw it puts a cycle at, 1–70
// in pool numbers; pool draws 71, 141 and so on start a cycle too. Without e's, pool numbers and draw
// numbers are the same.
//
// This gives the same answers as the error checks in draws.js, which the tests confirm, but needs
// only the colours seen. A cycle's 1 + 3 + 10 + 56 balls make exactly 70, so when no colour is over,
// its unseen draws are exactly as many as the balls still missing and can always be those.
import { CYCLE, mod, numbering } from './draws.js';

// Possible starts are offered once fewer than this many are left, side by side.
export const SHOW_BELOW = 6;

// * isn't counted: unseen draws never rule a cycle out.
const KIND = { g: 0, p: 1, t: 2, b: 3, w: 4 };

// Running totals: how many of kind k are in seq[i, j) is P[5j + k] - P[5i + k].
function totals(seq) {
  const P = new Int32Array((seq.length + 1) * 5);
  for (let i = 0; i < seq.length; i++) {
    const a = 5 * i;
    for (let k = 0; k < 5; k++) P[a + 5 + k] = P[a + k];
    const k = KIND[seq[i]];
    if (k !== undefined) P[a + 5 + k]++;
  }
  return P;
}

// Whether the draws seen in one cycle could be real: no colour over, and room to split the w's
// between turquoise and blue (10 + 56 = 66 places for t, b and w together).
export function cycleFits(g, p, t, b, w) {
  return g <= 1 && p <= 3 && t <= 10 && b <= 56 && t + b + w <= 66;
}

// Whether cycles starting at pool[o] (0 ≤ o < 70), and every 70 draws either side, fit the log.
// P is totals(pool), where pool is the log without its e's.
function fitsAt(P, N, o) {
  const fits = (i, j) => { // pool[i, j) is all or part of one cycle
    const x = 5 * i, y = 5 * j;
    return cycleFits(P[y] - P[x], P[y + 1] - P[x + 1], P[y + 2] - P[x + 2], P[y + 3] - P[x + 3], P[y + 4] - P[x + 4]);
  };
  if (o > 0 && !fits(0, Math.min(o, N))) return false;
  for (let i = o; i < N; i += CYCLE) if (!fits(i, Math.min(i + CYCLE, N))) return false;
  return true;
}

// Checks one start against the log, for a start someone typed in: a draw number, which for an e
// means the pool draw after it.
// first = the draw number just before the log's first letter, as in draws.js.
export function startFits(seq, start, first) {
  const { pool, poolOf } = numbering(seq, first);
  return fitsAt(totals(pool), pool.length, mod(poolOf(start) - first - 1, CYCLE));
}

// Tries all 70 starts. possible[i] says whether pool draw i + 1 (and every 70th pool draw from it)
// can start a cycle; count is how many can. picks is set once fewer than SHOW_BELOW are left and
// they are side by side: their draw numbers, at the latest place in the log they could be.
// poolOf converts a draw number to a pool number, to look a draw up in possible.
export function track(seq, first) {
  const { pool, lastPool, poolOf, drawOf } = numbering(seq, first);
  const N = pool.length, P = totals(pool);
  const possible = new Array(CYCLE).fill(false);
  let count = 0;
  for (let o = 0; o < CYCLE; o++) {
    if (fitsAt(P, N, o)) {
      possible[mod(first + o, CYCLE)] = true;
      count++;
    }
  }
  const picks = picksFor(possible, count, lastPool);
  return { count, possible, picks: picks && picks.map(drawOf), poolOf };
}

// In pool numbers.
function picksFor(possible, count, lastDraw) {
  if (count === 0 || count >= SHOW_BELOW) return null;
  // Side by side (69 and 0 count as neighbours) means exactly one possible start has an impossible
  // one just before it.
  let head = -1;
  for (let i = 0; i < CYCLE; i++) {
    if (possible[i] && !possible[mod(i - 1, CYCLE)]) {
      if (head >= 0) return null;
      head = i;
    }
  }
  // The latest draw up to the last one logged that the run could begin at.
  let d = lastDraw - mod(lastDraw - head - 1, CYCLE);
  if (d < 1) d += CYCLE;
  return Array.from({ length: count }, (_, k) => d + k);
}
