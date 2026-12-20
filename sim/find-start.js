// How fast the log pins down where the cycles start, when nobody knows (docs/finding-the-cycle.md).
//
//   node sim/find-start.js
//
// Options: --runs=400, --seed=1, --w=0 (chance a turquoise or blue is logged as w),
//          --star=0 (chance any draw is logged as *)
//
// For each run it hides a random start, logs real draws, and at each checkpoint reports:
// - fit: how many of the 70 starts still fit (js/tracker.js, what the page shows)
// - 90% set: how many of the likeliest starts it takes to cover 90% of the chance (sim/start-odds.js)
// - near: the chance put on starts within 3 draws of the true one
// - top: how often the true start is the likeliest
import { CYCLE, mod } from '../js/draws.js';
import { track } from '../js/tracker.js';
import { startOdds } from './start-odds.js';
import { rng, shuffledBox, LETTER, mean, quantile, options, fixed } from './common.js';

const CHECKPOINTS = [35, 70, 105, 140, 210, 280, 420, 700];

function log(rand, n, into, pw, ps) {
  let box = shuffledBox(rand), pos = into, out = '';
  while (out.length < n) {
    if (pos === CYCLE) { box = shuffledBox(rand); pos = 0; }
    let ch = LETTER[box[pos++]];
    const r = rand();
    if ((ch === 't' || ch === 'b') && r < pw) ch = 'w';
    else if (r >= 1 - ps) ch = '*';
    out += ch;
  }
  return out;
}

function main() {
  const opt = options();
  const runs = opt.runs ?? 400, rand = rng(opt.seed ?? 1), pw = opt.w ?? 0, ps = opt.star ?? 0;
  const stats = CHECKPOINTS.map(() => ({ fit: [], set90: [], near: [], top: 0 }));
  const toOne = [];

  for (let run = 0; run < runs; run++) {
    const into = rand.int(CYCLE);
    const truth = mod(CYCLE - into, CYCLE); // index (draw − 1, mod 70) of the true start
    const seq = log(rand, 1400, into, pw, ps);
    CHECKPOINTS.forEach((n, k) => {
      const part = seq.slice(0, n);
      const odds = startOdds(part, 0);
      const sorted = [...odds].sort((a, b) => b - a);
      let covered = 0, size = 0;
      while (covered < 0.9 && size < CYCLE) covered += sorted[size++];
      let near = 0;
      for (let d = -3; d <= 3; d++) near += odds[mod(truth + d, CYCLE)];
      const s = stats[k];
      s.fit.push(track(part, 0).count);
      s.set90.push(size);
      s.near.push(near);
      if (odds[truth] === sorted[0]) s.top++;
    });
    // Draws until only the true start fits (checked every 10 draws, up to 1400).
    let n = 10;
    while (n <= 1400 && track(seq.slice(0, n), 0).count > 1) n += 10;
    toOne.push(n);
  }

  console.log(`${runs} runs${pw ? `, ${pw * 100}% of turquoise/blue logged as w` : ''}${ps ? `, ${ps * 100}% of draws as *` : ''}\n`);
  console.log('draws  fit (median)  90% set (median)  near ±3  true start likeliest');
  CHECKPOINTS.forEach((n, k) => {
    const s = stats[k];
    console.log(`${String(n).padStart(5)}  ${String(quantile(s.fit, 0.5)).padStart(12)}  ${String(quantile(s.set90, 0.5)).padStart(16)}  ` +
      `${(fixed(mean(s.near) * 100, 0) + '%').padStart(7)}  ${(fixed((s.top / runs) * 100, 0) + '%').padStart(20)}`);
  });
  const over = toOne.filter((n) => n > 1400).length;
  console.log(`\nDraws until only one start fits: median ${quantile(toOne, 0.5)}, 90th percentile ${quantile(toOne, 0.9)}` +
    (over ? ` (${over} runs still had more than one after 1400)` : ''));
}

main();
