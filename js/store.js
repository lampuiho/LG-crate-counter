// The log as stored in this browser (and in the Drive file).
// A log is { seq, start, first, from, updatedAt }:
//   start     - the pool number of a draw that starts a cycle (see draws.js: its draw number less
//               the e's before it), or null while that is unknown
//   first     - the draw number just before the text box's first letter, a multiple of 10
//   from      - the draw tracking started at, first + 1 to first + 10. The text box begins with a *
//               for each draw between first and from (see startTracking)
//   updatedAt - the time of the last edit, in ms
import { clean } from './draws.js';

const STORE_KEY = 'draw-log:v1';
const PREFS_KEY = 'draw-log:prefs:v1';

export function sanitize(d) {
  d = d && typeof d === 'object' ? d : {};
  const start = Math.floor(Number(d.start));
  let first = Number(d.first), from = Number(d.from);
  if (!(Number.isInteger(first) && first >= 0 && first % 10 === 0)) first = 0;
  // Logs saved before tracking starts were set: tracking started at the text box.
  if (!(Number.isInteger(from) && from > first && from <= first + 10)) from = first + 1;
  return {
    seq: clean(d.seq || ''),
    start: start >= 1 ? start : null,
    first,
    from,
    updatedAt: Number(d.updatedAt) || 0,
  };
}

export const pickLog = (s) => ({ seq: s.seq, start: s.start, first: s.first, from: s.from, updatedAt: s.updatedAt });

// Same draws and settings, whenever they were saved.
export const sameLog = (a, b) => a.seq === b.seq && a.start === b.start && a.first === b.first && a.from === b.from;

// The changes to start tracking at draw `from` (a whole number, 1 or more): the text box starts at the
// multiple of 10 before it, with a * for each draw before `from` on its first line. Starting at 11
// means 10 draws were made before the text box and it starts empty; starting at 12, it starts with
// one *. The *'s an earlier start put in are replaced, so the draws logged after them keep their
// order and move to start at `from`.
export function startTracking(log, from) {
  const first = Math.floor((from - 1) / 10) * 10;
  let lead = 0;
  while (lead < log.from - log.first - 1 && log.seq[lead] === '*') lead++;
  return { seq: '*'.repeat(from - first - 1) + log.seq.slice(lead), first, from };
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
const pickPrefs = (p) => ({ ignoreW: Boolean(p && p.ignoreW) });

export function loadPrefs() {
  try { return pickPrefs(JSON.parse(localStorage.getItem(PREFS_KEY))); } catch (e) { return pickPrefs(null); }
}

export function savePrefs(p) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(pickPrefs(p))); return true; } catch (e) { return false; }
}
