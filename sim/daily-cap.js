// The first version of the rules, kept for reference (docs/earlier-rules.md): no cooldowns, just a
// daily budget. Up to 300 draws a day, of which up to 30 can be announced. The cycle start is known.
//
//   node sim/daily-cap.js        exact best policy (dynamic programming) next to the simple rules
//
// Options: --days=20000, --seed=1, --iterations=40
//
// Score per day = gold - penalty × turquoise announced. "Stop early" lets the player end the day
// before the 300 draws, keeping the box as it is for tomorrow.
import { pathToFileURL } from 'node:url';
import { CYCLE, TURQUOISE, GOLD, rng, shuffledBox, options, fixed } from './common.js';

const DAY_DRAWS = 300, BUDGET = 30, T0 = 10;
const B1 = BUDGET + 1;

// Box states: r balls left (1–70), gold left g (0/1), turquoise left t (0–10).
const S = (CYCLE + 1) * 2 * (T0 + 1);
const idx = (r, g, t) => (r * 2 + g) * (T0 + 1) + t;
const valid = (r, g, t) => r >= 1 && g + t <= r && r - g - t <= 59; // 59 = blue + purple
const FULL = idx(CYCLE, 1, T0);
const after = (r, g, t) => (r - 1 === 0 ? FULL : idx(r - 1, g, t)); // the box refills after its last ball

const STATES = [];
const STATE_OK = new Uint8Array(S);
for (let r = 1; r <= CYCLE; r++) for (let g = 0; g <= 1; g++) for (let t = 0; t <= T0; t++) {
  if (!valid(r, g, t)) continue;
  const pg = g / r, pt = t / r, po = 1 - pg - pt;
  STATE_OK[idx(r, g, t)] = 1;
  STATES.push({ s: idx(r, g, t), pg, pt, po, sg: g ? after(r, 0, t) : 0, st: t ? after(r, g, t - 1) : 0, so: po > 1e-12 ? after(r, g, t) : 0 });
}

// Relative value iteration over days. Returns the best average score per day and the policy:
// policy[(D * S + s) * B1 + b] is 0 draw, 1 announce, 2 stop for the day, with D draws left today,
// box state s and b announcements left.
export function solve(penalty, canStop, iterations = 40) {
  let h = new Float64Array(S); // value of starting a day in each box state, relative to a full box
  let gain = 0, spread = Infinity;
  const policy = new Uint8Array((DAY_DRAWS + 1) * S * B1);
  let prev = new Float64Array(S * B1), cur = new Float64Array(S * B1);
  for (let it = 0; it < iterations; it++) {
    for (let s = 0; s < S; s++) for (let b = 0; b <= BUDGET; b++) prev[s * B1 + b] = h[s];
    for (let D = 1; D <= DAY_DRAWS; D++) {
      for (const x of STATES) {
        const { s, pg, pt, po } = x;
        const og = x.sg * B1, ot = x.st * B1, oo = x.so * B1, base = (D * S + s) * B1;
        for (let b = 0; b <= BUDGET; b++) {
          let best = pg * prev[og + b] + pt * prev[ot + b] + po * prev[oo + b], act = 0;
          if (b > 0) {
            const ann = pg * (1 + prev[og + b - 1]) + pt * (prev[ot + b - 1] - penalty) + po * prev[oo + b - 1];
            if (ann > best + 1e-12) { best = ann; act = 1; }
          }
          if (canStop && h[s] > best + 1e-12) { best = h[s]; act = 2; }
          cur[s * B1 + b] = best;
          policy[base + b] = act;
        }
      }
      [prev, cur] = [cur, prev];
    }
    // A day is 300 draws, about 4.3 cycles, so the box state at the start of each day cycles
    // round and plain iteration swings back and forth. Moving only half way to the new values each
    // time (the usual fix for this) makes it settle; the best score per day is then the change
    // in value over one day, the same in every state.
    const next = new Float64Array(S);
    let lo = Infinity, hi = -Infinity;
    for (let s = 0; s < S; s++) {
      const v = prev[s * B1 + BUDGET];
      if (STATE_OK[s]) { lo = Math.min(lo, v - h[s]); hi = Math.max(hi, v - h[s]); }
      next[s] = h[s] + 0.5 * (v - h[s]);
    }
    gain = (lo + hi) / 2;
    spread = hi - lo;
    const ref = next[FULL];
    for (let s = 0; s < S; s++) next[s] -= ref;
    h = next;
  }
  return { gain, spread, policy };
}

// Plays days with a rule (r, g, t, drawsLeft, budgetLeft) → 'draw' | 'announce' | 'stop'.
export function play(rule, { days = 20000, seed = 1 } = {}) {
  const rand = rng(seed);
  let box = shuffledBox(rand), pos = rand.int(CYCLE), g = 1, t = T0;
  for (let i = 0; i < pos; i++) { if (box[i] === GOLD) g = 0; if (box[i] === TURQUOISE) t--; }
  let gold = 0, turq = 0, announced = 0, draws = 0;
  for (let day = 0; day < days; day++) {
    let budget = BUDGET;
    for (let D = DAY_DRAWS; D >= 1; D--) {
      if (pos === CYCLE) { box = shuffledBox(rand); pos = 0; g = 1; t = T0; }
      const a = rule(CYCLE - pos, g, t, D, budget);
      if (a === 'stop') break;
      const ball = box[pos++];
      draws++;
      if (ball === GOLD) g = 0; else if (ball === TURQUOISE) t--;
      if (a === 'announce') { budget--; announced++; if (ball === GOLD) gold++; if (ball === TURQUOISE) turq++; }
    }
  }
  return { gold: gold / days, turquoise: turq / days, announcements: announced / days, draws: draws / days };
}

// A policy from solve() as a rule for play().
export const fromPolicy = (policy) => (r, g, t, D, b) => ['draw', 'announce', 'stop'][policy[(D * S + idx(r, g, t)) * B1 + b]];

// The simple rules in docs/earlier-rules.md.
export const RULE = {
  random: (rand) => (r, g, t, D, b) => (b > 0 && rand() < b / D ? 'announce' : 'draw'),
  goldOnly: (limit = 30) => (r, g, t, D, b) => (b > 0 && g && (r <= Math.min(b, limit) || b >= D) ? 'announce' : 'draw'),
  goldOnlyStop: (limit = 28) => (r, g, t, D, b) => {
    if (g && r <= limit) return b > 0 ? 'announce' : 'stop';
    return b > 0 && g && b >= D ? 'announce' : 'draw';
  },
  // One gold worth four turquoise: never with 4 or more turquoise left, 20 balls with 3 left.
  turquoise: (canStop) => {
    const limit = (t) => (t <= 2 ? 30 : t === 3 ? 20 : 0);
    return (r, g, t, D, b) => {
      const hot = g && t <= 3 && r <= limit(t);
      if (canStop && hot) return b > 0 ? 'announce' : 'stop';
      return b > 0 && g && t <= 3 && (r <= Math.min(b, limit(t)) || b >= D) ? 'announce' : 'draw';
    };
  },
};

function main() {
  const opt = options();
  const days = opt.days ?? 20000, seed = opt.seed ?? 1, iterations = opt.iterations ?? 40;
  const line = (label, r, penalty, best) => console.log(
    `${label.padEnd(54)} gold ${fixed(r.gold)}  turquoise ${fixed(r.turquoise)}  announcements ${r.announcements.toFixed(1).padStart(4)}  ` +
    `draws ${r.draws.toFixed(0)}  score ${fixed(r.gold - penalty * r.turquoise)}` + (best === undefined ? '' : `  (best possible ${fixed(best)})`));

  line('Announce 30 at random', play(RULE.random(rng(seed + 99)), { days, seed }), 0);
  for (const [penalty, canStop] of [[0, false], [0, true], [0.25, false], [0.25, true]]) {
    const { gain, policy } = solve(penalty, canStop, iterations);
    const label = `${penalty ? 'one gold = four turquoise' : 'gold only'}${canStop ? ', can stop early' : ''}`;
    const simple = penalty ? RULE.turquoise(canStop) : canStop ? RULE.goldOnlyStop() : RULE.goldOnly();
    line(`Simple rule, ${label}`, play(simple, { days, seed }), penalty);
    line(`Best policy, ${label}`, play(fromPolicy(policy), { days, seed }), penalty, gain);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
