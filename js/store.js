// The log as stored in this browser (and in the Drive file).
// A log is { seq, start, first, updatedAt }; start is null while the cycle start is unknown, and
// updatedAt is the time of the last edit, in ms.
import { clean } from './draws.js';

const STORE_KEY = 'draw-log:v1';

export function sanitize(d) {
  d = d && typeof d === 'object' ? d : {};
  const start = Math.floor(Number(d.start));
  const first = Number(d.first);
  return {
    seq: clean(d.seq || ''),
    start: start >= 1 ? start : null,
    first: Number.isInteger(first) && first >= 0 && first % 10 === 0 ? first : 0,
    updatedAt: Number(d.updatedAt) || 0,
  };
}

export const pickLog = (s) => ({ seq: s.seq, start: s.start, first: s.first, updatedAt: s.updatedAt });

// Same draws and settings, whenever they were saved.
export const sameLog = (a, b) => a.seq === b.seq && a.start === b.start && a.first === b.first;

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
