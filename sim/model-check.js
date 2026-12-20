// Checks js/model.js against the simulation over a grid of draw times, cooldowns and waiting levels.
//
//   node sim/model-check.js
//   node sim/model-check.js --draws=0.75,1.5,3 --cooldowns=1.5,2 --waits=24,62 --days=20000
//
// Prints one row per case (gold a day and draws a day, simulated and modelled, and the differences)
// and the largest differences overall. See docs/model.md.
import { model } from '../js/model.js';
import { simulate, playerRules } from './cooldowns.js';
import { options, fixed } from './common.js';

const list = (v, d) => (v === undefined ? d : String(v).split(',').map(Number));
const opt = options();
const draws = list(opt.draws, [0.75, 1, 1.5, 2, 3]);
const cooldowns = list(opt.cooldowns, [1.5, 1.75, 2]);
const waits = list(opt.waits, [16, 24, 32, 40, 48, 56, 62, 70, 80, 91]);
const days = opt.days ?? 20000, seed = opt.seed ?? 3;

const pct = (a, b) => ((a - b) / b) * 100;
const sign = (x) => `${x >= 0 ? '+' : ''}${fixed(x, 1)}%`;
let worstGold = { e: 0 }, worstDraws = { e: 0 };
console.log('| Draw (min) | Cooldown (h) | W | Gold, sim | Gold, model | Diff | Draws, sim | Draws, model | Diff |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const drawMinutes of draws) for (const cooldownHours of cooldowns) for (const W of waits) {
  const s = simulate(playerRules({ drawMinutes, cooldownHours }), { announceAt: 91, waitAt: W }, { days, seed });
  const m = model({ drawMinutes, cooldownHours, W });
  const eg = pct(m.gold, s.gold), ed = pct(m.draws, s.draws);
  if (Math.abs(eg) > Math.abs(worstGold.e)) worstGold = { e: eg, drawMinutes, cooldownHours, W };
  if (Math.abs(ed) > Math.abs(worstDraws.e)) worstDraws = { e: ed, drawMinutes, cooldownHours, W };
  console.log(`| ${drawMinutes} | ${cooldownHours} | ${W} | ${fixed(s.gold)} | ${fixed(m.gold)} | ${sign(eg)} | ${s.draws.toFixed(0)} | ${m.draws.toFixed(0)} | ${sign(ed)} |`);
}
const where = (w) => `draw ${w.drawMinutes} min, cooldown ${w.cooldownHours} h, W ${w.W}`;
console.log(`\nLargest gold difference: ${sign(worstGold.e)} (${where(worstGold)})`);
console.log(`Largest draws difference: ${sign(worstDraws.e)} (${where(worstDraws)})`);
