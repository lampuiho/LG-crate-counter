// Works out the table the strategy guide on the page reads its predictions from (js/model-table.js):
// the model in js/model.js for every W from 0 to 91, over a grid of draw times and cooldowns. The page
// interpolates between the grid's draw times (js/guide.js), so it answers at once instead of running
// the model, which takes up to a few seconds a run.
//
//   node sim/guide-table.js
//
// About 28,500 model runs, spread over the machine's cores: about 25 minutes on 20 cores. Re-run it
// when the model or the game's rules (slots, window, cooldown multiples) change.
//
// Every whole minute of cooldown is in the grid, rather than a few to interpolate between, because gold
// a day steps down sharply where a whole number of blue cooldowns fills the window: by up to 8% from
// one minute to the next near 1 h 33 min, 1 h 45 min and 2 h (9, 8 and 7 cooldowns in 14 hours). The
// simulation shows the same steps.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { model, DEFAULTS, FULL_POINTS } from '../js/model.js';

// The ranges docs/model.md checks the model over: 45 seconds to 3 minutes a draw, and a blue cooldown
// of 1 h 30 min to 2 h. 96 minutes (1.6 h) is the default player's.
const DRAW_SECONDS = [45, 60, 75, 90, 105, 120, 135, 150, 165, 180];
const COOLDOWN_MINUTES = Array.from({ length: 31 }, (_, k) => 90 + k);
// Stored as whole numbers, each field times its scale, and along W as the change from the W before,
// which keeps the file to about a third of the size.
const FIELDS = ['gold', 'draws'];
const SCALE = [1000, 1];

const run = ({ i, j, W }) => {
  const m = model({ drawMinutes: DRAW_SECONDS[i] / 60, cooldownHours: COOLDOWN_MINUTES[j] / 60, W });
  return FIELDS.map((f, k) => Math.round(m[f] * SCALE[k]));
};

if (!isMainThread) {
  parentPort.on('message', (job) => parentPort.postMessage({ job, values: run(job) }));
} else {
  const jobs = [];
  for (let i = 0; i < DRAW_SECONDS.length; i++) for (let j = 0; j < COOLDOWN_MINUTES.length; j++) {
    for (let W = 0; W <= FULL_POINTS; W++) jobs.push({ i, j, W });
  }
  // Slowest first (fast draws mean more steps), so no worker is left with a long run at the end.
  jobs.sort((a, b) => a.i - b.i);
  const nW = FULL_POINTS + 1, F = FIELDS.length;
  const data = new Array(jobs.length * F);
  const started = Date.now();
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
        const at = ((job.i * COOLDOWN_MINUTES.length + job.j) * nW + job.W) * F;
        values.forEach((v, k) => { data[at + k] = v; });
        if (++done % 250 === 0) process.stderr.write(`${done}/${jobs.length} runs, ${Math.round((Date.now() - started) / 1000)} s\n`);
        feed();
      });
      worker.on('error', reject);
      feed();
    }
  });

  // One line per draw time and cooldown: each field's values for W = 0, 1, … as changes, one field
  // after the other.
  const rows = [];
  for (let r = 0; r < DRAW_SECONDS.length * COOLDOWN_MINUTES.length; r++) {
    const line = [];
    for (let k = 0; k < F; k++) {
      let prev = 0;
      for (let W = 0; W < nW; W++) { const v = data[(r * nW + W) * F + k]; line.push(v - prev); prev = v; }
    }
    rows.push(`    [${line.join(',')}],`);
  }
  const out = `// Made by \`node sim/guide-table.js\`: don't edit, re-run the script. The strategy guide's predictions.
// The model in js/model.js (${DEFAULTS.slots} slots, a ${DEFAULTS.windowHours}-hour window) for each draw time and cooldown
// below and every W from 0 to maxW. js/guide.js reads it.
export const TABLE = {
  slots: ${DEFAULTS.slots},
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
  writeFileSync(new URL('../js/model-table.js', import.meta.url), out);
  console.log(`Wrote js/model-table.js: ${jobs.length} runs in ${Math.round((Date.now() - started) / 1000)} s.`);
}
