import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { INPUTS, ROUGH_BELOW, limits, predict, choose, chartLayout, cleanInput, cleanInputs, hoursText, minutesText, secondsText } from '../js/guide.js';
import { model, FULL_POINTS } from '../js/model.js';

// One table for each number of slots the guide takes, as the page loads them.
const TABLES = {};
for (let k = INPUTS.slots.min; k <= INPUTS.slots.max; k++) TABLES[k] = (await import(`../js/model-tables/slots-${k}.js`)).TABLE;
const TABLE = TABLES[6];

const close = (a, b, rel, msg) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${msg}: ${a} vs ${b}`);
const player = (drawSeconds, cooldownMinutes, slots = 6) => ({ drawMinutes: drawSeconds / 60, cooldownHours: cooldownMinutes / 60, slots });

describe('the tables', () => {
  test('one for each number of slots, each covering the inputs’ ranges, every W, and every whole minute of cooldown', () => {
    for (const [k, t] of Object.entries(TABLES)) {
      assert.equal(t.slots, Number(k));
      const l = limits(t);
      assert.deepEqual(l.drawSeconds, [INPUTS.drawSeconds.min, INPUTS.drawSeconds.max]);
      assert.deepEqual(l.cooldownMinutes, [INPUTS.cooldownMinutes.min, INPUTS.cooldownMinutes.max]);
      assert.equal(t.maxW, FULL_POINTS);
      assert.equal(t.cooldownMinutes.length, INPUTS.cooldownMinutes.max - INPUTS.cooldownMinutes.min + 1);
      assert.equal(t.data.length, t.drawSeconds.length * t.cooldownMinutes.length);
      for (const row of t.data) assert.equal(row.length, t.fields.length * (t.maxW + 1));
    }
  });

  test('give the model’s results for their number of slots', () => {
    for (const [k, s, m, W] of [[4, 60, 95, 40], [8, 150, 115, 62]]) {
      const p = predict(TABLES[k], { drawSeconds: s, cooldownMinutes: m })[W];
      const r = model({ ...player(s, m, k), W });
      assert.ok(Math.abs(p.gold - r.gold) <= 0.0005, `gold with ${k} slots at ${s} s, ${m} min, W ${W}: ${p.gold} vs ${r.gold}`);
      assert.ok(Math.abs(p.draws - r.draws) <= 0.5, `draws with ${k} slots at ${s} s, ${m} min, W ${W}: ${p.draws} vs ${r.draws}`);
    }
  });

  test('more slots, more gold', () => {
    for (const W of [32, 62, FULL_POINTS]) {
      for (let k = INPUTS.slots.min; k < INPUTS.slots.max; k++) {
        const a = predict(TABLES[k], { drawSeconds: 90, cooldownMinutes: 96 })[W];
        const b = predict(TABLES[k + 1], { drawSeconds: 90, cooldownMinutes: 96 })[W];
        assert.ok(b.gold > a.gold, `W ${W}: ${k + 1} slots give ${b.gold}, ${k} give ${a.gold}`);
      }
    }
  });
});

describe('predict', () => {
  test('gives the model’s results on the table’s draw times', () => {
    for (const [s, m, W] of [[90, 96, 62], [45, 105, 30], [180, 120, 91]]) {
      const p = predict(TABLE, { drawSeconds: s, cooldownMinutes: m })[W];
      const r = model({ ...player(s, m), W });
      assert.ok(Math.abs(p.gold - r.gold) <= 0.0005, `gold at ${s} s, ${m} min, W ${W}: ${p.gold} vs ${r.gold}`);
      assert.ok(Math.abs(p.draws - r.draws) <= 0.5, `draws at ${s} s, ${m} min, W ${W}: ${p.draws} vs ${r.draws}`);
      // Draws are kept as whole numbers: half a draw either way.
      assert.ok(Math.abs(p.drawingHours - (r.draws * s) / 3600) <= (0.5 * s) / 3600, `drawing hours at ${s} s, ${m} min, W ${W}`);
    }
  });

  test('between them, stays close to the model', () => {
    for (const [s, m, W] of [[100, 99, 62], [52, 110, 32], [170, 93, 40]]) {
      const p = predict(TABLE, { drawSeconds: s, cooldownMinutes: m })[W];
      const r = model({ ...player(s, m), W });
      close(p.gold, r.gold, 0.03, `gold at ${s} s, ${m} min, W ${W}`);
      close(p.draws, r.draws, 0.03, `draws at ${s} s, ${m} min, W ${W}`);
    }
  });

  test('never waiting draws every draw time of the window, whatever the draw time', () => {
    for (const s of [45, 52, 100, 179]) {
      const p = predict(TABLE, { drawSeconds: s, cooldownMinutes: 100 })[0];
      close(p.draws, Math.ceil((TABLE.windowHours * 3600) / s), 0.005, `draws at ${s} s`);
    }
  });

  test('takes inputs outside the table as its nearest end', () => {
    assert.deepEqual(predict(TABLE, { drawSeconds: 20, cooldownMinutes: 200 }), predict(TABLE, { drawSeconds: 45, cooldownMinutes: 120 }));
  });

  test('always waiting gets one gold per 70 draws', () => {
    const p = predict(TABLE, { drawSeconds: 100, cooldownMinutes: 100 })[FULL_POINTS];
    close(p.drawsPerGold, 70, 0.01, 'draws per gold');
  });
});

describe('choose', () => {
  const points = predict(TABLE, { drawSeconds: 90, cooldownMinutes: 96 });

  test('finds the most gold, and the largest W that still reaches the aim', () => {
    const c = choose(points, 1.5);
    assert.equal(c.pick, c.target);
    for (const p of points) if (p.W >= 8) assert.ok(p.gold <= c.most.gold);
    assert.ok(c.most.W >= 28 && c.most.W <= 38, `most at ${c.most.W}`);
    assert.ok(c.target.W >= 58 && c.target.W <= 66, `1.5 a day at ${c.target.W}`);
    assert.ok(c.target.gold >= 1.5);
    assert.ok(points[c.target.W + 1].gold < 1.5);
  });

  test('an aim always waiting reaches is reached at W 91, and one out of reach gives null, and suggests the most gold', () => {
    assert.equal(choose(points, 0.5).target.W, FULL_POINTS);
    const c = choose(points, 3);
    assert.equal(c.target, null);
    assert.equal(c.pick, c.most);
  });
});

describe('inputs', () => {
  test('are put in range and on their step', () => {
    assert.equal(cleanInput('drawSeconds', '200'), 180);
    assert.equal(cleanInput('drawSeconds', 30), 45);
    assert.equal(cleanInput('cooldownMinutes', 100.4), 100);
    assert.equal(cleanInput('slots', 9), 8);
    assert.equal(cleanInput('slots', 3.6), 4);
    assert.equal(cleanInput('slots', 6.6), 7);
    assert.equal(cleanInput('target', 1.55), 1.6);
    assert.equal(cleanInput('target', 2.3), 2.3);
  });

  test('anything else gives the fallback, or the starting value', () => {
    assert.equal(cleanInput('slots', '', 5), 5);
    assert.equal(cleanInput('slots', 'abc'), 6);
    assert.deepEqual(cleanInputs(null), { drawSeconds: 90, cooldownMinutes: 96, slots: 6, target: 1.5 });
  });

  test('a W saved before the guide stopped asking for one is dropped', () => {
    assert.deepEqual(cleanInputs({ drawSeconds: 75, cooldownMinutes: 105, W: 40, target: 2 }), { drawSeconds: 75, cooldownMinutes: 105, slots: 6, target: 2 });
  });
});

describe('chartLayout', () => {
  const points = predict(TABLE, { drawSeconds: 90, cooldownMinutes: 96 });
  const l = chartLayout(points, { width: 400, target: 1.5, windowHours: 14 });

  test('maps W across the plot and back', () => {
    assert.equal(l.x(0), l.left);
    assert.equal(l.x(FULL_POINTS), l.right);
    assert.equal(l.right, 400 - 14);
    for (const W of [0, 1, 37, 90, 91]) assert.equal(l.wAt(l.x(W)), W);
    assert.equal(l.wAt(-50), 0);
    assert.equal(l.wAt(1000), FULL_POINTS);
    assert.equal(l.rough.x1, l.x(ROUGH_BELOW));
  });

  test('has gold above drawing, each line inside its panel, and the aim on the gold panel', () => {
    const [gold, hours] = l.panels;
    assert.equal(gold.key, 'gold');
    assert.equal(hours.key, 'drawingHours');
    assert.ok(gold.bottom < hours.top);
    for (const pn of l.panels) for (let W = 0; W <= FULL_POINTS; W++) {
      assert.ok(pn.at(W) >= pn.top - 1e-9 && pn.at(W) <= pn.bottom + 1e-9, `${pn.key} at W ${W}`);
    }
    assert.ok(gold.ref.y > gold.top && gold.ref.y < gold.bottom);
    assert.equal(hours.ref, null);
    assert.equal(gold.ticks[0].label, '0');
    assert.ok(l.height > hours.bottom);
  });
});

describe('text', () => {
  test('hours to the nearest 5 minutes', () => {
    assert.equal(hoursText(3.7), '3 h 40 min');
    assert.equal(hoursText(14), '14 h');
    assert.equal(hoursText(0.4), '25 min');
    assert.equal(hoursText(2.99), '3 h');
  });

  test('cooldowns and draw times', () => {
    assert.equal(minutesText(96), '1 h 36 min');
    assert.equal(minutesText(120), '2 h');
    assert.equal(secondsText(90), '1 min 30 s');
    assert.equal(secondsText(45), '45 s');
    assert.equal(secondsText(120), '2 min');
  });
});
