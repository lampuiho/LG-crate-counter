// The log as stored in this browser (and in the Drive file).
// A log is { seq, start, first, from, updatedAt }:
//   start     - the pool number of a draw that starts a cycle (see draws.js: its draw number less
//               the e's before it), or null while that is unknown
//   first     - the draw number just before the text box's first letter, a multiple of 10
//   from      - the draw tracking started at, first + 1 to first + 10. The text box begins with a *
//               for each draw between first and from (see startTracking)
//   updatedAt - the time of the last edit, in ms
import { CYCLE, clean, mod, numbering } from './draws.js';
import { cleanInputs } from './guide.js';

const STORE_KEY = 'draw-log:v1';
const PREFS_KEY = 'draw-log:prefs:v1';
const GUIDE_KEY = 'draw-log:guide:v1';

export function sanitize(d) {
  d = d && typeof d === 'object' ? d : {};
  const seq = clean(d.seq || '');
  const start = Math.floor(Number(d.start));
  let first = Number(d.first);
  if (!(Number.isInteger(first) && first >= 0 && first % 10 === 0)) first = 0;
  return {
    seq,
    start: start >= 1 ? start : null,
    first,
    from: trackedFrom(seq, first, Number(d.from)),
    updatedAt: Number(d.updatedAt) || 0,
  };
}

// How many *'s in a row the log starts with, counting at most n.
function leadingStars(seq, n) {
  let k = 0;
  while (k < n && seq[k] === '*') k++;
  return k;
}

// The tracking start a log can have: the *'s filling the text box before it must still be there, so
// undoing or deleting them moves it back to match. Without one (a log saved before tracking starts
// were set, or by a device still on an older page), the *'s the first line starts with count as that
// filling, which people used to type by hand.
export function trackedFrom(seq, first, from) {
  const most = first + 1 + leadingStars(seq, 9);
  return Number.isInteger(from) && from > first ? Math.min(from, most) : most;
}

export const pickLog = (s) => ({ seq: s.seq, start: s.start, first: s.first, from: s.from, updatedAt: s.updatedAt });

// Same draws and settings, whenever they were saved.
export const sameLog = (a, b) => a.seq === b.seq && a.start === b.start && a.first === b.first && a.from === b.from;

// The changes to start tracking at draw `from` (a safe whole number, 1 or more): the text box starts
// at the multiple of 10 before it, with a * for each draw before `from` on its first line. Starting
// at 11 means 10 draws were made before the text box and it starts empty; starting at 12, it starts
// with one *. The *'s an earlier start put in are replaced, so the draws logged after them keep their
// order and move to start at `from`.
export function startTracking(log, from) {
  const first = from - 1 - ((from - 1) % 10); // exact, unlike dividing, for very large numbers
  const lead = leadingStars(log.seq, log.from - log.first - 1);
  return { seq: '*'.repeat(from - first - 1) + log.seq.slice(lead), first, from };
}

// The changes to forget every draw before `draw`, one of the logged draws after the tracking start:
// tracking starts at it instead, as startTracking() does, but the draws between are dropped rather
// than moved. The e's among them go too, which moves every later pool number on by one each, so a
// known cycle start is moved to match, onto the first cycle start from `draw` on: `draw` itself when
// it starts a cycle.
export function keepFrom(log, draw) {
  const first = draw - 1 - ((draw - 1) % 10);
  const seq = '*'.repeat(draw - first - 1) + log.seq.slice(draw - log.first - 1);
  let start = null;
  if (log.start != null) {
    // With no e before it now, `draw` is its own pool number.
    const shift = draw - numbering(log.seq, log.first).poolOf(draw);
    start = draw + mod(log.start + shift - draw, CYCLE);
  }
  return { seq, first, from: draw, start };
}

export function loadLog() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return sanitize(JSON.parse(raw));
  } catch (e) { /* private window or blocked storage: start empty */ }
  return sanitize({});
}

// Returns false when the browser won't store it.
export function saveLog(log) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(pickLog(log))); return true; } catch (e) { return false; }
}

// Settings for this browser only, not part of the log (so not in the Drive file either):
//   ignoreW - don't work out what the w's are, and don't show the notes under the log
//   cycle   - the pool number of the first draw of the cycle ignoreW was ticked in, or null
//   sound   - ping for each draw logged and undone; on unless switched off
const pickPrefs = (p) => ({
  ignoreW: Boolean(p && p.ignoreW),
  cycle: p && Number.isInteger(p.cycle) ? p.cycle : null,
  sound: !(p && p.sound === false),
});

export function loadPrefs() {
  try { return pickPrefs(JSON.parse(localStorage.getItem(PREFS_KEY))); } catch (e) { return pickPrefs(null); }
}

export function savePrefs(p) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(pickPrefs(p))); return true; } catch (e) { return false; }
}

// The strategy guide's inputs (draw time, cooldown, W and the gold a day aimed for), for this browser
// only. See INPUTS in guide.js.
export function loadGuide() {
  try { return cleanInputs(JSON.parse(localStorage.getItem(GUIDE_KEY))); } catch (e) { return cleanInputs(null); }
}

export function saveGuide(g) {
  try { localStorage.setItem(GUIDE_KEY, JSON.stringify(cleanInputs(g))); return true; } catch (e) { return false; }
}
