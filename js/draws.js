// Counting logic for the draw log. Pure functions, no DOM or framework.
//
// A cycle is 70 draws: 1 gold, 3 purple, 10 turquoise and 56 blue. The log is a string with one
// letter per draw: b, t, p, g, w (turquoise or blue, unsure) or * (not seen).

export const CYCLE = 70;
export const KINDS = 'btpgw*';
const FIELD = { b: 'b', t: 't', p: 'p', g: 'g', w: 'w', '*': 's' };

export const mod = (a, m) => ((a % m) + m) % m;

export function clean(text) {
  let s = '';
  for (const ch of String(text).toLowerCase()) if (KINDS.includes(ch)) s += ch;
  return s;
}

export function format(seq) {
  const out = [];
  for (let i = 0; i < seq.length; i += 10) out.push(seq.slice(i, i + 10));
  return out.join('\n');
}

export function lettersBefore(raw, caret) {
  let n = 0;
  for (const ch of raw.slice(0, caret).toLowerCase()) if (KINDS.includes(ch)) n++;
  return n;
}

// Position in the formatted text just after the n-th letter.
export function caretFor(n) { return n <= 0 ? 0 : n + Math.floor((n - 1) / 10); }

function emptyCycle(cs) { return { cs, ce: cs + CYCLE - 1, b: 0, t: 0, p: 0, g: 0, w: 0, s: 0 }; }

// Check one cycle's counts and work out what its w's can be (x = how many of them are turquoise).
// s counts unknown draws: every * plus any draws of this cycle made before the log starts.
function finish(c, firstDraw, lastDraw) {
  c.s += Math.max(0, firstDraw - c.cs);
  c.complete = c.ce <= lastDraw;
  c.errors = [];
  const over = (k, n, max, name) => { if (n > max) c.errors.push({ kinds: k, text: `${n} ${name}, but a cycle has only ${max}` }); };
  over('g', c.g, 1, 'gold');
  over('p', c.p, 3, 'purple');
  over('t', c.t, 10, 'turquoise');
  over('b', c.b, 56, 'blue');
  const needG = Math.max(0, 1 - c.g), needP = Math.max(0, 3 - c.p);
  const free = c.s - needG - needP; // unknown draws that must be turquoise or blue
  if (c.complete && free < 0 && !c.errors.length) {
    const parts = [];
    if (needG) parts.push(`${needG} gold`);
    if (needP) parts.push(`${needP} purple`);
    c.errors.push({ kinds: '', text: `missing ${parts.join(' and ')}` + (c.s ? `, with only ${c.s} unknown draw${c.s === 1 ? '' : 's'}` : '') });
  }
  let lo = Math.max(0, c.w - (56 - c.b));
  let hi = Math.min(c.w, 10 - c.t);
  if (c.complete && free >= 0) { lo = Math.max(lo, 10 - c.t - free); hi = Math.min(hi, c.w - (56 - c.b) + free); }
  c.lo = lo;
  c.hi = hi;
  if (!c.errors.length && lo > hi) {
    let text = 'the turquoise and blue counts don’t fit 10 turquoise and 56 blue';
    if (c.complete && !c.s && c.t + c.w < 10) text = `at most ${c.t + c.w} turquoise, but every cycle has 10`;
    else if (c.complete && !c.s && c.b + c.w < 56) text = `at most ${c.b + c.w} blue, but every cycle has 56`;
    c.errors.push({ kinds: '', text });
  }
  c.res = null;
  if (!c.errors.length && c.w && lo === hi) c.res = lo === c.w ? 't' : lo === 0 ? 'b' : null;
  return c;
}

// first = the draw number just before the log's first letter (a multiple of 10).
export function analyze(seq, S, first) {
  const N = seq.length, firstDraw = first + 1, lastDraw = first + N;
  const startOf = (k) => k - mod(k - S, CYCLE);
  const cycles = new Map();
  for (let i = 0; i < N; i++) {
    const cs = startOf(firstDraw + i);
    let c = cycles.get(cs);
    if (!c) { c = emptyCycle(cs); cycles.set(cs, c); }
    c[FIELD[seq[i]]]++;
  }
  for (const c of cycles.values()) finish(c, firstDraw, lastDraw);
  const curStart = startOf(lastDraw + 1);
  const cur = cycles.get(curStart) || finish(emptyCycle(curStart), firstDraw, lastDraw);
  return { N, S, first, cycles, startOf, current: remaining(cur, lastDraw) };
}

// What is left in the box for the cycle that the next draw comes from. Every way the unknown
// draws (* and w) could have gone is tried, so each count is an exact range.
function remaining(c, lastDraw) {
  const left = CYCLE - (lastDraw + 1 - c.cs);
  const need = { g: Math.max(0, 1 - c.g), p: Math.max(0, 3 - c.p), t: Math.max(0, 10 - c.t), b: Math.max(0, 56 - c.b) };
  const R = { g: [Infinity, -Infinity], p: [Infinity, -Infinity], t: [Infinity, -Infinity], b: [Infinity, -Infinity], points: [Infinity, -Infinity] };
  const widen = (r, v) => { if (v < r[0]) r[0] = v; if (v > r[1]) r[1] = v; };
  const s = c.s, w = c.w;
  let found = false;
  for (let sg = 0; sg <= Math.min(need.g, s); sg++) {
    for (let sp = 0; sp <= Math.min(need.p, s - sg); sp++) {
      for (let st = 0; st <= Math.min(need.t, s - sg - sp); st++) {
        const sb = s - sg - sp - st;
        if (sb > need.b) continue;
        for (let x = 0; x <= w; x++) {
          const tL = need.t - st - x, bL = need.b - sb - (w - x);
          if (tL < 0 || bL < 0) continue;
          const gL = need.g - sg, pL = need.p - sp;
          found = true;
          widen(R.g, gL); widen(R.p, pL); widen(R.t, tL); widen(R.b, bL);
          widen(R.points, bL + 2 * tL + 3 * pL + 6 * gL);
        }
      }
    }
  }
  if (!found) { // the counts don't add up; show the simple numbers and let the error note explain
    const tL = Math.min(need.t, left), pL = Math.min(need.p, left), gL = Math.min(need.g, left);
    const bL = Math.max(0, left - tL - pL - gL);
    R.g = [gL, gL]; R.p = [pL, pL]; R.t = [tL, tL]; R.b = [bL, bL];
    R.points = [bL + 2 * tL + 3 * pL + 6 * gL, bL + 2 * tL + 3 * pL + 6 * gL];
  }
  const goldState = c.g >= 1 ? 'out' : s ? 'maybe' : 'in';
  return {
    cs: c.cs, ce: c.ce, left, errors: c.errors, unknown: s,
    goldState,
    goldChance: goldState === 'out' ? 0 : left / (left + s), // chance the gold is still in the box
    goldOdds: left + s,                                       // next draw is gold: 1 in this
    g: R.g, p: R.p, t: R.t, b: R.b, points: R.points,
  };
}
