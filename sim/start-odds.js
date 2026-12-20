// How likely each cycle start is, given the log. js/tracker.js only says which of the 70 starts
// still fit; this weighs the ones that do, using how likely the logged colours are under each.
// Pure functions in the same terms as js/tracker.js, so it could move into js/ if the page should
// show odds. Not used by the page yet. See docs/finding-the-cycle.md.
//
// The log uses the page's letters: b, t, p, g, w (turquoise or blue, unsure), * (not seen) and e (an
// extra draw from outside the pool). e's take no ball from the box, so they are left out, as in
// js/tracker.js, and starts are numbered by pool draw. `first` is the draw number just before the
// log's first letter, as in js/draws.js.
//
// Why it works: the balls come out of each refill in a uniformly random order, so any draws we
// didn't see (before the log, or logged as *) are just a random handful of the box. Given the
// colours seen so far in a cycle, the next ball is colour c with chance
//   (c's count in a full box − c's seen this cycle) / (70 − draws seen this cycle).
// The chance of the whole log under one start is the product of these, cycle by cycle. A w adds a
// little bookkeeping: it is kept as a spread over how many of the cycle's w's were turquoise.
import { CYCLE, mod } from '../js/draws.js';

const FULL = { g: 1, p: 3, t: 10, b: 56 };

// One cycle's running state under one start.
function freshCycle() {
  return { g: 0, p: 0, t: 0, b: 0, w: 0, seen: 0, spread: [1] }; // spread[x]: chance x of the w's were turquoise
}

// Applies one draw. Returns the chance of that draw, or 0 if it can't happen.
function step(c, ch) {
  if (ch === '*') return 1;
  const room = CYCLE - c.seen;
  let chance;
  if (ch === 'g' || ch === 'p') {
    chance = Math.max(0, FULL[ch] - c[ch]) / room;
    c[ch]++;
  } else {
    const turqLeft = (x) => Math.max(0, FULL.t - c.t - x);
    const blueLeft = (x) => Math.max(0, FULL.b - c.b - (c.w - x));
    const next = new Array(c.w + (ch === 'w' ? 2 : 1)).fill(0);
    c.spread.forEach((p, x) => {
      if (!p) return;
      if (ch === 't') next[x] += p * turqLeft(x);
      else if (ch === 'b') next[x] += p * blueLeft(x);
      else { next[x + 1] += p * turqLeft(x); next[x] += p * blueLeft(x); }
    });
    const total = next.reduce((a, b) => a + b, 0);
    chance = total / room;
    c.spread = total > 0 ? next.map((p) => p / total) : next;
    c[ch]++;
  }
  c.seen++;
  return chance;
}

// Log-likelihood of the log under a cycle starting at seq[o] (and every 70 draws either side),
// plus the state of the cycle the next draw comes from. o is 0–69, as in js/tracker.js.
function scoreAt(seq, o) {
  let c = freshCycle(), logL = 0;
  for (let i = 0; i < seq.length; i++) {
    if (i >= o && (i - o) % CYCLE === 0) c = freshCycle();
    const chance = step(c, seq[i]);
    if (!(chance > 0)) return { logL: -Infinity, c };
    logL += Math.log(chance);
  }
  if (seq.length >= o && (seq.length - o) % CYCLE === 0) c = freshCycle();
  return { logL, c };
}

// Chance of each start. odds[i] is for a cycle starting at draw i + 1 (and every 70th draw from
// it), like `possible` in js/tracker.js; the starts with chance > 0 are exactly the ones track()
// says fit. prior(i) optionally weights the starts before the log (default: all equal).
export function startOdds(seq, first = 0, prior = () => 1) {
  seq = poolOnly(seq);
  const logPost = new Array(CYCLE).fill(-Infinity);
  for (let o = 0; o < CYCLE; o++) {
    const i = mod(first + o, CYCLE);
    const w = prior(i);
    if (w > 0) logPost[i] = scoreAt(seq, o).logL + Math.log(w);
  }
  const top = Math.max(...logPost);
  if (top === -Infinity) return new Array(CYCLE).fill(0);
  const weights = logPost.map((l) => Math.exp(l - top));
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((x) => x / total);
}

// The log without its e's.
const poolOnly = (seq) => seq.replaceAll('e', '');

// Balls left in the box before the next refill, if the cycle starts at pool draw i + 1, after
// poolLength pool draws.
export function ballsLeft(i, poolLength, first = 0) {
  const lastPool = first + poolLength;
  return CYCLE - mod(lastPool - i, CYCLE);
}

// Chance the box refills within the next n draws.
export function refillWithin(n, seq, first = 0, odds = startOdds(seq, first)) {
  let sum = 0;
  const length = poolOnly(seq).length;
  odds.forEach((p, i) => { if (p && ballsLeft(i, length, first) <= n) sum += p; });
  return sum;
}

// Chance of each colour on the next draw, averaged over the starts.
export function nextDrawOdds(seq, first = 0, odds = startOdds(seq, first)) {
  seq = poolOnly(seq);
  const out = { b: 0, t: 0, p: 0, g: 0 };
  for (let o = 0; o < CYCLE; o++) {
    const p = odds[mod(first + o, CYCLE)];
    if (!p) continue;
    const { c } = scoreAt(seq, o);
    const room = CYCLE - c.seen;
    out.g += (p * Math.max(0, 1 - c.g)) / room;
    out.p += (p * Math.max(0, 3 - c.p)) / room;
    c.spread.forEach((q, x) => {
      out.t += (p * q * Math.max(0, 10 - c.t - x)) / room;
      out.b += (p * q * Math.max(0, 56 - c.b - (c.w - x))) / room;
    });
  }
  return out;
}
