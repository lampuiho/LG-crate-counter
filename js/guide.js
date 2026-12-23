// The strategy guide's predictions: what the model in js/model.js gives a player each day for every
// waiting level W, read from the tables sim/guide-table.js works out ahead, one for each number of
// slots (js/model-tables/slots-6.js and so on), so the page answers at once instead of running the
// model. Pure functions; runs in the page and in Node.
//
//   predict(TABLE, { drawSeconds, cooldownMinutes })  → one prediction for each W from 0 to 91, for
//                                                       the table's number of slots
//   choose(points, target)                            → the W for the most gold, and the W that reaches
//                                                       `target` gold a day with the least drawing
//
// W isn't an input: the guide shows what each W gets a player, and they choose theirs from that.
//
// A table has every whole minute of cooldown, as gold a day steps sharply between some of them (see
// sim/guide-table.js). Between its draw times it interpolates linearly in draws an hour (1 / draw
// time): never waiting, draws a day are exactly the window's length over the draw time.

// Below this W the model isn't reliable (docs/model.md, "Where it's off").
export const ROUGH_BELOW = 16;
// The lowest W the best-W search looks at, as bestW() in js/model.js does.
const SEARCH_FROM = 8;

// The guide's inputs: their ranges, steps and starting values. The draw time, cooldown and slot ranges
// are the ones the tables cover (sim/guide-table.js); the starting player is the one the docs use.
export const INPUTS = {
  drawSeconds: { min: 45, max: 180, step: 1, value: 90 },
  cooldownMinutes: { min: 90, max: 120, step: 1, value: 96 },
  slots: { min: 4, max: 8, step: 1, value: 6 },
  target: { min: 0.5, max: 3, step: 0.1, value: 1.5 },
};

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// One input made valid: a number in its range, on its step. Anything else gives `fallback`.
export function cleanInput(key, v, fallback = INPUTS[key].value) {
  const { min, max, step } = INPUTS[key];
  const x = typeof v === 'string' && v.trim() === '' ? NaN : Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Number((Math.round(clamp(x, min, max) / step) * step).toFixed(6));
}

// All the inputs, as saved in this browser: each made valid, or its starting value. Anything else saved
// (a W, from before the guide stopped asking for one) is dropped.
export function cleanInputs(g) {
  g = g && typeof g === 'object' ? g : {};
  return Object.fromEntries(Object.keys(INPUTS).map((k) => [k, cleanInput(k, g[k])]));
}

// The grid points either side of x on `grid` (ascending), and how far x is from the first, measured
// in f: 0 at the first point, 1 at the second.
function bracket(grid, x, f) {
  x = clamp(x, grid[0], grid[grid.length - 1]);
  let i = 0;
  while (i < grid.length - 2 && x > grid[i + 1]) i++;
  const a = f(grid[i]), b = f(grid[i + 1]);
  return [i, a === b ? 0 : (f(x) - a) / (b - a)];
}

const inverse = (x) => 1 / x;

// The draw times and cooldowns the table covers. Inputs outside them are taken as the nearest end.
export function limits(table) {
  const d = table.drawSeconds, c = table.cooldownMinutes;
  return { drawSeconds: [d[0], d[d.length - 1]], cooldownMinutes: [c[0], c[c.length - 1]] };
}

// The table's rows as plain values: each row holds, for each field in turn, its value for each W, but
// stored times the field's scale and as the change from the W before. Worked out once per table.
const decoded = new WeakMap();
function rowsOf(table) {
  if (!decoded.has(table)) {
    const nW = table.maxW + 1;
    decoded.set(table, table.data.map((row) => {
      const out = new Float64Array(row.length);
      for (let k = 0; k < table.fields.length; k++) {
        let v = 0;
        for (let W = 0; W < nW; W++) { v += row[k * nW + W]; out[k * nW + W] = v / table.scale[k]; }
      }
      return out;
    }));
  }
  return decoded.get(table);
}

// For each W from 0 to the table's maxW: { W, gold, draws, drawingHours, drawsPerGold }, a day, for a
// player with the table's number of slots whose draws take `drawSeconds` and whose blue cooldown is
// `cooldownMinutes`.
export function predict(table, { drawSeconds, cooldownMinutes }) {
  const { fields, maxW } = table;
  const nW = maxW + 1, nC = table.cooldownMinutes.length;
  const lim = limits(table);
  drawSeconds = clamp(drawSeconds, ...lim.drawSeconds);
  cooldownMinutes = clamp(cooldownMinutes, ...lim.cooldownMinutes);
  const [i, a] = bracket(table.drawSeconds, drawSeconds, inverse);
  const [j, b] = bracket(table.cooldownMinutes, cooldownMinutes, inverse);
  const rows = rowsOf(table);
  const at = (ii, jj, W, k) => rows[ii * nC + jj][k * nW + W];
  const out = [];
  for (let W = 0; W <= maxW; W++) {
    const p = { W };
    fields.forEach((name, k) => {
      const lo = at(i, j, W, k) * (1 - b) + at(i, j + 1, W, k) * b;
      const hi = at(i + 1, j, W, k) * (1 - b) + at(i + 1, j + 1, W, k) * b;
      p[name] = lo * (1 - a) + hi * a;
    });
    p.drawingHours = (p.draws * drawSeconds) / 3600;
    p.drawsPerGold = p.gold > 0 ? p.draws / p.gold : Infinity;
    out.push(p);
  }
  return out;
}

// From predict()'s list: `most`, the W that gives the most gold a day (from W = 8 up, as bestW() in
// js/model.js searches); and `target`, the largest W that still gives at least `target` gold a day,
// which is the one with the least drawing, as drawing only falls as W rises. `target` is null when no
// W reaches it. `pick` is the one the guide suggests: `target`, or `most` when the aim is out of reach.
export function choose(points, target) {
  let most = points[SEARCH_FROM];
  for (const p of points) if (p.W >= SEARCH_FROM && p.gold > most.gold) most = p;
  let reach = null;
  for (const p of points) if (p.W >= most.W && p.gold >= target) reach = p;
  return { most, target: reach, pick: reach || most };
}

// The guide's chart: gold a day and hours of drawing a day against W, in two panels one above the
// other that share the W axis (two measures, two scales: never one chart with two y-axes). Positions in
// px, for an SVG `width` wide. Returns the size, the panels (title, gridlines, line, and where a W
// sits on the line), the W ticks, the band where the model is rough, and x(W) and wAt(px) to go
// between W and px.
export function chartLayout(points, { width, target, windowHours }) {
  const left = 30, right = 14, titleH = 22, plotH = 92, gapH = 18, axisH = 36;
  const maxW = points.length - 1;
  const plotW = Math.max(60, width - left - right);
  const x = (W) => left + (W / maxW) * plotW;
  const wAt = (px) => Math.round(clamp(((px - left) / plotW) * maxW, 0, maxW));

  let mostGold = target;
  for (const p of points) mostGold = Math.max(mostGold, p.gold);
  const goldStep = mostGold * 1.08 > 3 ? 1 : 0.5;
  const goldTop = Math.max(goldStep, Math.ceil((mostGold * 1.08) / goldStep) * goldStep);
  const hoursTop = Math.max(4, windowHours);

  const panel = (i, title, key, top, step, fmt, ref) => {
    const y0 = i * (titleH + plotH + gapH) + titleH, y = (v) => y0 + plotH - (v / top) * plotH;
    const ticks = [];
    for (let v = 0; v <= top + 1e-9; v += step) ticks.push({ y: y(v), label: fmt(v) });
    const path = points.map((p, k) => `${k ? 'L' : 'M'}${x(p.W).toFixed(1)} ${y(p[key]).toFixed(1)}`).join('');
    return {
      key, title, titleY: y0 - titleH + 13, top: y0, bottom: y0 + plotH, ticks, path,
      at: (W) => y(points[W][key]),
      ref: ref == null ? null : { y: y(ref), label: `Aim: ${fmt(ref)}` },
    };
  };
  const num = (v) => String(Number(v.toFixed(2)));
  const panels = [
    panel(0, 'Gold a day', 'gold', goldTop, goldStep, num, target),
    panel(1, 'Hours of drawing a day', 'drawingHours', hoursTop, 4, num, null),
  ];
  const xTicks = [];
  for (let W = 0; W <= maxW; W += 10) xTicks.push({ x: x(W), label: W % 20 === 0 ? String(W) : '' });
  const bottom = panels[1].bottom;
  return {
    width, height: bottom + axisH, left, right: left + plotW, panels, xTicks,
    axisY: bottom, axisTitleY: bottom + 32,
    rough: { x0: x(0), x1: x(ROUGH_BELOW) },
    x, wAt,
  };
}

// "3 h 40 min", "45 min", "14 h": to the nearest 5 minutes, which is as close as the model goes.
export function hoursText(hours) {
  const total = Math.round((hours * 60) / 5) * 5;
  const h = Math.floor(total / 60), m = total % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// "1 h 36 min", "2 h", "45 min", from whole minutes.
export function minutesText(minutes) {
  const h = Math.floor(minutes / 60), m = Math.round(minutes - h * 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// "1 min 30 s", "2 min", "45 s", from whole seconds.
export function secondsText(seconds) {
  const m = Math.floor(seconds / 60), s = Math.round(seconds - m * 60);
  if (!m) return `${s} s`;
  return s ? `${m} min ${s} s` : `${m} min`;
}
