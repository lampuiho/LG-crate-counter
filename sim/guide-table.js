// Works out the tables the strategy guide on the page reads its predictions from, one for each number of
// slots (js/model-tables/slots-6.js and so on): the model in js/model.js for every W from 0 to 91, over a
// grid of draw times and cooldowns. The page loads the one for the player's slots and interpolates
// between the grid's draw times (js/guide.js), so it answers at once instead of running the model, which
// takes up to a second or so a run.
//
//   node sim/guide-table.js          # 4 to 8 slots
//   node sim/guide-table.js 5 7      # only these
//
// About 28,500 model runs a slot count, spread over the machine's cores: about 25 minutes for 6 slots on
// 20 cores, less with fewer slots and more with more. Each table is written as soon as it's done. Re-run
// it when the model or the game's rules (window, cooldown multiples) change.
//
// Every whole minute of cooldown is in the grid, rather than a few to interpolate between, because gold
// a day steps down sharply where a whole number of blue cooldowns fills the window: by up to 8% from
// one minute to the next near 1 h 33 min, 1 h 45 min and 2 h (9, 8 and 7 cooldowns in 14 hours). The
// simulation shows the same steps.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { model, DEFAULTS, FULL_POINTS } from '../js/model.js';

// The slot counts players have, and the ranges docs/model.md checks the model over: 45 seconds to 3
// minutes a draw, and a blue cooldown of 1 h 30 min to 2 h. The page's inputs (INPUTS in js/guide.js)
// follow these.
const SLOTS = [4, 5, 6, 7, 8];
const DRAW_SECONDS = [45, 60, 75, 90, 105, 120, 135, 150, 165, 180];
const COOLDOWN_MINUTES = Array.from({ length: 31 }, (_, k) => 90 + k);
// Stored as whole numbers, each field times its scale, and along W as the change from the W before,
// which keeps each file to about a third of the size.
const FIELDS = ['gold', 'draws'];
const SCALE = [1000, 1];

const run = ({ slots, i, j, W }) => {
  const m = model({ slots, drawMinutes: DRAW_SECONDS[i] / 60, cooldownHours: COOLDOWN_MINUTES[j] / 60, W });
  return FIELDS.map((f, k) => Math.round(m[f] * SCALE[k]));
};

// One table's file, from `data` as the runs left it (for each row, each W, each field): one line per
// draw time and cooldown, each field's values for W = 0, 1, … as changes, one field after the other.
export function tableFile(slots, data) {
  const nW = FULL_POINTS + 1, F = FIELDS.length;
  const rows = [];
  for (let r = 0; r < DRAW_SECONDS.length * COOLDOWN_MINUTES.length; r++) {
    const line = [];
    for (let k = 0; k < F; k++) {
      let prev = 0;
      for (let W = 0; W < nW; W++) { const v = data[(r * nW + W) * F + k]; line.push(v - prev); prev = v; }
    }
    rows.push(`    [${line.join(',')}],`);
  }
  return `// Made by \`node sim/guide-table.js\`: don't edit, re-run the script. The strategy guide's predictions
// for ${slots} slots: the model in js/model.js (a ${DEFAULTS.windowHours}-hour window) for each draw time and cooldown below
// and every W from 0 to maxW. js/guide.js reads it.
export const TABLE = {
  slots: ${slots},
  windowHours: ${DEFAULTS.windowHours},
  drawSeconds: [${DRAW_SECONDS.join(', ')}],
  cooldownMinutes: [${COOLDOWN_MINUTES.join(', ')}],
  maxW: ${FULL_POINTS},
  fields: [${FIELDS.map((f) => `'${f}'`).join(', ')}],
  scale: [${SCALE.join(', ')}],
  // One row for each draw time, then each cooldown. In a row, for each field in turn, its value a day
  // times its scale for each W from 0 to maxW, each given as the change from the one before (the
  // first from 0).
  data: [
${rows.join('\n')}
  ],
};
`;
}

if (!isMainThread) {
  parentPort.on('message', (job) => parentPort.postMessage({ job, values: run(job) }));
} else if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2).map(Number);
  const bad = args.filter((k) => !SLOTS.includes(k));
  if (bad.length) {
    console.error(`Slot counts go from ${SLOTS[0]} to ${SLOTS[SLOTS.length - 1]}: not ${bad.join(', ')}.`);
    process.exit(1);
  }
  const slotsToDo = args.length ? [...new Set(args)] : SLOTS;
  const nW = FULL_POINTS + 1, F = FIELDS.length, nRows = DRAW_SECONDS.length * COOLDOWN_MINUTES.length;
  const jobs = [];
  for (const slots of slotsToDo) for (let i = 0; i < DRAW_SECONDS.length; i++) {
    for (let j = 0; j < COOLDOWN_MINUTES.length; j++) for (let W = 0; W <= FULL_POINTS; W++) jobs.push({ slots, i, j, W });
  }
  // Slowest first (more slots mean more states, fast draws more steps), so no worker is left with a long
  // run at the end, and the slowest table is written first.
  jobs.sort((a, b) => b.slots - a.slots || a.i - b.i);
  const tables = new Map(slotsToDo.map((k) => [k, { data: new Array(nRows * nW * F), left: nRows * nW }]));
  const dir = new URL('../js/model-tables/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const started = Date.now();
  const secs = () => Math.round((Date.now() - started) / 1000);
  let next = 0, done = 0;

  await new Promise((resolve, reject) => {
    const n = Math.max(1, Math.min(availableParallelism() - 1, jobs.length));
    let open = n;
    for (let w = 0; w < n; w++) {
      const worker = new Worker(new URL(import.meta.url));
      const feed = () => {
        if (next < jobs.length) worker.postMessage(jobs[next++]);
        else worker.terminate().then(() => { if (--open === 0) resolve(); });
      };
      worker.on('message', ({ job, values }) => {
        const t = tables.get(job.slots);
        const at = ((job.i * COOLDOWN_MINUTES.length + job.j) * nW + job.W) * F;
        values.forEach((v, k) => { t.data[at + k] = v; });
        if (--t.left === 0) {
          writeFileSync(new URL(`slots-${job.slots}.js`, dir), tableFile(job.slots, t.data));
          console.log(`Wrote js/model-tables/slots-${job.slots}.js after ${secs()} s.`);
        }
        if (++done % 1000 === 0) process.stderr.write(`${done}/${jobs.length} runs, ${secs()} s\n`);
        feed();
      });
      worker.on('error', reject);
      feed();
    }
  });
  console.log(`Done: ${jobs.length} runs in ${secs()} s.`);
}
