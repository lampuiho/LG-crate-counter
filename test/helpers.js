// Shared bits for the tests: a seeded random source, so failures repeat, and fake logs.

export function rng(seed) {
  let s = seed >>> 0 || 1;
  const next = () => {
    // xorshift32
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0x100000000;
  };
  next.int = (n) => Math.floor(next() * n);
  return next;
}

// One cycle's 70 balls in a random order.
export function shuffledCycle(rand) {
  const a = ['g', 'p', 'p', 'p', ...Array(10).fill('t'), ...Array(56).fill('b')];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand.int(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// n real draws, starting `into` draws into a cycle. A turquoise or blue is logged as w with chance
// pw, and any draw as * with chance ps.
export function realLog(rand, n, into, pw = 0, ps = 0) {
  let balls = shuffledCycle(rand).slice(into);
  let out = '';
  while (out.length < n) {
    if (!balls.length) balls = shuffledCycle(rand);
    let ch = balls.shift();
    const r = rand();
    if ((ch === 't' || ch === 'b') && r < pw) ch = 'w';
    else if (r >= 1 - ps) ch = '*';
    out += ch;
  }
  return out;
}

// The log with an e (an extra draw from outside the pool) before each letter with chance pe.
export function withExtras(rand, seq, pe) {
  let out = '';
  for (const ch of seq) out += (rand() < pe ? 'e' : '') + ch;
  return out;
}

// Any letters at all, mostly blue, so cycles can be wrong in every way.
export function noiseLog(rand, n) {
  const pool = 'bbbbbbbbbbtttpgw*e';
  let out = '';
  for (let i = 0; i < n; i++) out += pool[rand.int(pool.length)];
  return out;
}

// A cycle in a fixed order: gold, purples, turquoise, then blue.
export const FULL_CYCLE = 'g' + 'ppp' + 't'.repeat(10) + 'b'.repeat(56);
