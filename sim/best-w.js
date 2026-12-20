// The best waiting level W for a player, from the model in js/model.js (docs/model.md).
//
//   node sim/best-w.js --draw=2 --cooldown=1.8          one player
//   node sim/best-w.js --draw=0.75,1.5,3 --cooldown=1.5,2 --target=1.5
//                                                         a table, one row per pair
//
// --draw is minutes per draw, --cooldown the blue cooldown in hours, --target the gold a day to reach
// with the fewest draws (default 1.5).
import { bestW } from '../js/model.js';
import { options, fixed } from './common.js';

const opt = options();
const list = (v, d) => (v === undefined ? d : String(v).split(',').map(Number));
const draws = list(opt.draw, [0.75, 1, 1.5, 2, 3]);
const cooldowns = list(opt.cooldown, [1.5, 1.75, 2]);
const target = opt.target ?? 1.5;

console.log(`| Draw (min) | Cooldown (h) | Most gold: W | Gold a day | Drawing time | ${target} gold a day: W | Drawing time |`);
console.log('| --- | --- | --- | --- | --- | --- | --- |');
for (const drawMinutes of draws) for (const cooldownHours of cooldowns) {
  const best = bestW({ drawMinutes, cooldownHours }, { target });
  const t = best.target;
  console.log(`| ${drawMinutes} | ${cooldownHours} | ${best.most.W} | ${fixed(best.most.gold)} | ${fixed(best.most.drawingHours, 1)} h | ` +
    (t ? `${t.W} | ${fixed(t.drawingHours, 1)} h |` : 'out of reach | |'));
}
