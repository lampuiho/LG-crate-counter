// Real-time model of drawing and announcing with cooldown slots: the rules in docs/game-model.md.
//
//   node sim/cooldowns.js                  headline results for the current rules (docs/strategy.md)
//   node sim/cooldowns.js search           try many thresholds; show the cheapest to reach --target
//                                          gold a day, and the most gold
//   node sim/cooldowns.js run --announce=74 --wait=60
//                                          one policy
//   node sim/cooldowns.js windows          gold a day against the length of the daily window
//
// Options: --rules=current|flat100|flat105, --days=20000, --seed=1, --target=1.5, --window=14,
//          --draw=1.5 (minutes per draw), --cooldown=1.6 (blue cooldown in hours; the others keep their multiples)
//
// What the model assumes (see docs/simulations.md):
// - The player knows where each cycle starts, so knows exactly which balls are still in the box.
// - Each draw takes the player `drawMinutes`. Waiting costs nothing and the player can stop and
//   come back at any moment.
// - Announcing, and in this model drawing too, only happens inside a daily window of `windowHours`.
//   Cooldowns keep running outside it, and the box carries over to the next day.
// - Only gold counts. Announcements are only made while the gold is still in the box.
import { pathToFileURL } from 'node:url';
import { CYCLE, BLUE, TURQUOISE, PURPLE, GOLD, COUNTS, rng, shuffledBox, options, fixed } from './common.js';

export const RULES = {
  // Each ball's cooldown depends on its colour (the current rules).
  current: { drawMinutes: 1.5, slots: 6, windowHours: 14, cooldownHours: [1.6, 3.2, 4.8, 9.6] },
  // Earlier versions: every announcement locked its slot for the same time.
  flat100: { drawMinutes: 1.5, slots: 6, windowHours: 14, cooldownHours: [100 / 60, 100 / 60, 100 / 60, 100 / 60] },
  flat105: { drawMinutes: 1.5, slots: 6, windowHours: 14, cooldownHours: [1.75, 1.75, 1.75, 1.75] },
};

// The current rules for one player. Draw time and cooldown differ from person to person:
// drawMinutes is the time one draw takes, cooldownHours the blue ball's cooldown. The other balls keep
// their multiples of it (turquoise 2×, purple 3×, gold 6× under the current rules).
export function playerRules({ drawMinutes = 1.5, cooldownHours = 1.6 } = {}, base = RULES.current) {
  const w = pointWeights(base);
  return { ...base, drawMinutes, cooldownHours: w.map((x) => x * cooldownHours) };
}

// Points: each ball's cooldown in units of the blue cooldown. Under the current rules blue 1,
// turquoise 2, purple 3, gold 6, and a full box is 91. With a flat cooldown, points = balls.
export function pointWeights(rules) {
  return rules.cooldownHours.map((h) => h / rules.cooldownHours[BLUE]);
}
export function fullBoxPoints(rules) {
  const w = pointWeights(rules);
  return COUNTS.reduce((sum, n, code) => sum + n * w[code], 0);
}

// A policy, all in points left in the box (gold counted):
// - announceAt: announce when the gold is still in, a slot is free and points left ≤ announceAt.
// - waitAt: when announceAt applies but every slot is busy, wait for a slot if points left ≤ waitAt
//   (stopping for the day if none frees before the window ends); otherwise draw without announcing.
// - maxTurquoise (optional): also skip announcing while more turquoise than this are left.
export function simulate(rules, policy, { days = 20000, seed = 1 } = {}) {
  const rand = rng(seed);
  const D = rules.drawMinutes, windowMin = rules.windowHours * 60;
  const cd = rules.cooldownHours.map((h) => h * 60);
  const w = pointWeights(rules);
  const full = fullBoxPoints(rules);
  const eps = 1e-9;
  const announceAt = policy.announceAt + eps, waitAt = policy.waitAt + eps;
  const maxT = policy.maxTurquoise ?? Infinity;

  const got = [0, 0, 0, 0];
  const goldDays = [0, 0, 0, 0, 0]; // days with 0, 1, 2, 3, 4+ gold
  let announced = 0, draws = 0, waited = 0;

  // The days are split into separate runs, each starting at a random point in a cycle. A day of
  // steady drawing is a whole number of cycles (560 draws = 8 × 70), so one long run would keep the
  // same cycle position at every day start and the result would depend on that position.
  const runs = Math.max(1, Math.min(days, policy.runs ?? 50));
  for (let run = 0; run < runs; run++) {
    const runDays = Math.floor(days / runs) + (run < days % runs ? 1 : 0);
    let box = shuffledBox(rand), pos = rand.int(CYCLE);
    let points = full, goldIn = 1, tLeft = 10;
    for (let i = 0; i < pos; i++) {
      points -= w[box[i]];
      if (box[i] === GOLD) goldIn = 0;
      if (box[i] === TURQUOISE) tLeft--;
    }
    const slots = new Float64Array(rules.slots).fill(-Infinity);

    for (let day = 0; day < runDays; day++) {
      const start = day * 1440, end = start + windowMin;
      const goldBefore = got[GOLD];
      let t = start;
      while (t < end) {
        if (pos === CYCLE) { box = shuffledBox(rand); pos = 0; points = full; goldIn = 1; tLeft = 10; }
        let k = 0;
        for (let i = 1; i < slots.length; i++) if (slots[i] < slots[k]) k = i;
        let announce = false;
        if (goldIn && points <= announceAt && tLeft <= maxT) {
          if (slots[k] <= t) announce = true;
          else if (points <= waitAt) {
            if (slots[k] >= end) break; // no slot before the window closes: stop for the day
            waited += slots[k] - t;
            t = slots[k];
            continue;
          }
        }
        const ball = box[pos++];
        draws++;
        points -= w[ball];
        if (ball === GOLD) goldIn = 0;
        else if (ball === TURQUOISE) tLeft--;
        if (announce) { slots[k] = t + cd[ball]; announced++; got[ball]++; }
        t += D;
      }
      goldDays[Math.min(4, got[GOLD] - goldBefore)]++;
    }
  }
  return {
    gold: got[GOLD] / days,
    turquoise: got[TURQUOISE] / days,
    purple: got[PURPLE] / days,
    blue: got[BLUE] / days,
    announcements: announced / days,
    draws: draws / days,
    drawingHours: (draws * D) / 60 / days,
    waitingHours: waited / 60 / days,
    goldDays: goldDays.map((n) => n / days), // share of days with 0, 1, 2, 3, 4+ gold
  };
}

function rulesFrom(opt) {
  const base = RULES[opt.rules ?? 'current'];
  if (!base) throw new Error(`Unknown --rules=${opt.rules}. Use current, flat100 or flat105.`);
  let rules = opt.window ? { ...base, windowHours: opt.window } : base;
  if (opt.draw || opt.cooldown) {
    rules = playerRules({ drawMinutes: opt.draw ?? rules.drawMinutes, cooldownHours: opt.cooldown ?? rules.cooldownHours[BLUE] }, rules);
  }
  return rules;
}

function row(label, r) {
  return `${label.padEnd(44)} gold ${fixed(r.gold)}  draws ${r.draws.toFixed(0).padStart(3)} (${fixed(r.drawingHours)} h)  ` +
    `waiting ${fixed(r.waitingHours)} h  announcements ${r.announcements.toFixed(1)}  turquoise ${fixed(r.turquoise)}  purple ${fixed(r.purple)}`;
}

// Every announce/wait pair on a grid of points.
function grid(rules, run) {
  const full = fullBoxPoints(rules);
  const step = full > 80 ? 4 : 3;
  const results = [];
  for (let a = Math.round(full); a >= 20; a -= step) {
    for (let wt = Math.min(a, Math.round(full)); wt >= 10; wt -= step) {
      results.push({ announceAt: a, waitAt: wt, ...run({ announceAt: a, waitAt: wt }) });
    }
  }
  return results;
}

function main() {
  const opt = options();
  const mode = opt._[0] ?? 'headline';
  const rules = rulesFrom(opt);
  const days = opt.days ?? 20000, seed = opt.seed ?? 1, target = opt.target ?? 1.5;
  const run = (policy, r = rules) => simulate(r, policy, { days, seed });
  const full = fullBoxPoints(rules);

  if (mode === 'run') {
    const policy = { announceAt: opt.announce ?? full, waitAt: opt.wait ?? 0, maxTurquoise: opt.turquoise };
    const r = run(policy);
    console.log(row(`announce ≤${policy.announceAt}, wait ≤${policy.waitAt}`, r));
    console.log(`Days with 0, 1, 2, 3, 4+ gold: ${r.goldDays.map((x) => fixed(x * 100, 0) + '%').join(', ')}`);
  } else if (mode === 'search') {
    const results = grid(rules, run);
    const cheapest = results.filter((r) => r.gold >= target).sort((x, y) => x.draws - y.draws).slice(0, 8);
    console.log(`Fewest draws for at least ${target} gold a day:`);
    for (const r of cheapest) console.log(row(`announce ≤${r.announceAt}, wait ≤${r.waitAt}`, r));
    console.log('\nMost gold a day:');
    for (const r of [...results].sort((x, y) => y.gold - x.gold).slice(0, 8)) console.log(row(`announce ≤${r.announceAt}, wait ≤${r.waitAt}`, r));
  } else if (mode === 'windows') {
    // Staying at the box the whole window: the window length is the time spent.
    for (const h of [4, 6, 8, 9, 9.25, 9.5, 10, 12, 14]) {
      const r = { ...rules, windowHours: h };
      let best = null;
      for (const wt of [18, 21, 24, 27, 30, 36]) {
        const res = simulate(r, { announceAt: full, waitAt: wt }, { days, seed });
        if (!best || res.gold > best.gold) best = { wt, ...res };
      }
      console.log(row(`${h} h window, best wait ≤${best.wt}`, best));
    }
  } else if (mode === 'headline') {
    if ((opt.rules ?? 'current') === 'current') {
      // The rule in docs/strategy.md: announce whenever a slot is free, wait for one at W points or fewer.
      console.log(row('1.5 gold for the least time: W = 62', run({ announceAt: full, waitAt: 62 })));
      console.log(row('Most gold: W = 32', run({ announceAt: full, waitAt: 32 })));
      console.log(row('Nearly as much, less time: W = 36', run({ announceAt: full, waitAt: 36 })));
      console.log(row('Always wait for a slot', run({ announceAt: full, waitAt: full })));
      // Holding slots back (announcing only below a points level) never beat the rule above.
      console.log(row('Holding back: announce ≤74, wait ≤60', run({ announceAt: 74, waitAt: 60 })));
      console.log(row('Never wait for a slot', run({ announceAt: full, waitAt: 0 })));
    } else {
      console.log(row('Announce last 6, never wait', run({ announceAt: 6, waitAt: 0 })));
      console.log(row('Announce last 30, never wait', run({ announceAt: 30, waitAt: 0 })));
      console.log(row('Announce any time, wait ≤24', run({ announceAt: full, waitAt: 24 })));
      console.log(row('Announce any time, wait ≤58', run({ announceAt: full, waitAt: 58 })));
      console.log(row('Announce any time, wait ≤64', run({ announceAt: full, waitAt: 64 })));
    }
  } else {
    throw new Error(`Unknown mode "${mode}". Use headline, run, search or windows.`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
