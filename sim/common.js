// Shared pieces for the simulations: the box, a seeded random source, small statistics helpers and
// command-line options. Nothing here touches the page.

export const CYCLE = 70;

// Ball codes used in the simulations' boxes (Uint8Array, one code per ball).
export const BLUE = 0;
export const TURQUOISE = 1;
export const PURPLE = 2;
export const GOLD = 3;
export const COUNTS = [56, 10, 3, 1]; // by code
export const LETTER = 'btpg';         // by code

// Seeded random source (xorshift32), so every run with the same seed gives the same numbers.
// Same generator as test/helpers.js.
export function rng(seed) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0x100000000;
  };
  next.int = (n) => Math.floor(next() * n);
  return next;
}

// One full box in draw order.
export function shuffledBox(rand) {
  const box = new Uint8Array(CYCLE);
  let i = 0;
  for (let code = 0; code < 4; code++) for (let n = 0; n < COUNTS[code]; n++) box[i++] = code;
  for (let j = CYCLE - 1; j > 0; j--) {
    const k = rand.int(j + 1);
    const x = box[j]; box[j] = box[k]; box[k] = x;
  }
  return box;
}

// A log of n real draws as letters (b, t, p, g), starting `into` draws into a cycle.
export function letterLog(rand, n, into) {
  let box = shuffledBox(rand), pos = into, out = '';
  while (out.length < n) {
    if (pos === CYCLE) { box = shuffledBox(rand); pos = 0; }
    out += LETTER[box[pos++]];
  }
  return out;
}

export const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

// q-th quantile (0–1) by nearest rank.
export function quantile(a, q) {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
}

// --name=value options after the first argument. Numbers come back as numbers.
export function options(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (const arg of argv) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(arg);
    if (!m) { out._.push(arg); continue; }
    const v = m[2] === undefined ? true : m[2];
    out[m[1]] = typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : v;
  }
  return out;
}

export const fixed = (x, d = 2) => x.toFixed(d);
