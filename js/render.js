// Turns an analysis from draws.js, or the cycle-start search from tracker.js, into what the page
// shows: coloured log lines, the pips in the box, and the notes under the log.
import { CYCLE, mod } from './draws.js';

const colour = (ch) => (ch === '*' ? 'c-s' : 'c-' + ch);

// Letter classes while the cycle start is known: colour, first draw of each cycle, w's the counts
// settle (unless settleW is false), and cycles that don't add up. An e is in no cycle, so it only
// gets its colour.
export function cycleClasses(a, settleW = true) {
  return (ch, k) => {
    if (ch === 'e') return colour(ch);
    const q = a.poolOf(k);
    const c = a.cycles.get(a.startOf(q));
    let cls = colour(ch);
    if (settleW && ch === 'w' && c.res) cls = 'c-' + c.res + ' inf';
    if (mod(q - a.S, CYCLE) === 0) cls += ' cs';
    if (c.errors.length) {
      if (c.errors.some((e) => e.kinds.includes(ch))) cls += ' err';
      else if (c.errors.some((e) => !e.kinds)) cls += ' errc';
    }
    return cls;
  };
}

// Letter classes while the cycle start is unknown: once only a few starts are left, the draws that
// could start a cycle are highlighted. An e can't start one.
export function trackClasses(tr) {
  return (ch, k) => (ch !== 'e' && tr.picks && tr.possible[mod(tr.poolOf(k) - 1, CYCLE)] ? colour(ch) + ' cand' : colour(ch));
}

// first = the draw number just before the log's first letter; classOf(letter, draw number) is one
// of the two above.
export function buildLines(seq, first, classOf) {
  const rows = Math.max(1, Math.ceil(seq.length / 10));
  const lines = [];
  for (let i = 0; i < rows; i++) {
    let html = '';
    for (let j = i * 10; j < Math.min(seq.length, i * 10 + 10); j++) {
      html += `<span class="${classOf(seq[j], first + j + 1)}">${seq[j]}</span>`;
    }
    const at = first + i * 10;
    const sec = i > 0 && at % 100 === 0;
    lines.push({ i, sec, label: i === 0 || at % 100 === 0 ? String(at) : '', html });
  }
  return lines;
}

export function buildPips(cur) {
  const kinds = [];
  const push = (k, n) => { for (let i = 0; i < n; i++) kinds.push(k); };
  const sure = cur.g[0] + cur.p[0] + cur.t[0] + cur.b[0];
  push('g', cur.g[0]);
  push('p', cur.p[0]);
  push('t', cur.t[0]);
  push(cur.unknown ? 'q' : 'u', Math.max(0, cur.left - sure));
  push('b', cur.b[0]);
  while (kinds.length < CYCLE) kinds.push('x');
  return kinds.slice(0, CYCLE);
}

// One pip per possible start, pool draw 1 to 70: filled while it still fits, highlighted once offered.
export function trackPips(tr) {
  return tr.possible.map((ok) => (!ok ? 'x' : tr.picks ? 'h' : 'c'));
}

// At most this many cycles that don't add up get a note, the newest ones; one more line counts the rest.
export const MAX_ERROR_NOTES = 5;

const span = (c) => `${Math.max(1, c.from)}–${c.to}`;
// "a", "a and b", "a, b and c".
const listOf = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
// Where some cycles are, newest first: listed when there are up to 3, otherwise counted.
const cyclesAt = (cs) => (cs.length <= 3
  ? `draws ${listOf([...cs].reverse().map(span))}`
  : `${cs.length} cycles, the latest draws ${span(cs[0])}`);

// The notes under the log: one for each cycle that doesn't add up, newest first, then a line each for
// two kinds of cycle that are summed up rather than listed, as there can be one in every cycle when
// w's aren't logged carefully: cycles whose only problem is the turquoise and blue counts, and
// finished cycles whose counts say how many of their w's are turquoise but not which.
export function buildNotes(a) {
  const notes = [];
  const tb = [], unsettled = []; // newest first
  let older = 0;                 // cycles that don't add up beyond the ones noted
  for (const c of [...a.cycles.values()].sort((x, y) => y.cs - x.cs)) {
    if (c.errors.length && c.errors.every((e) => e.tb)) {
      tb.push(c);
    } else if (c.errors.length) {
      if (notes.length < MAX_ERROR_NOTES) {
        notes.push({ key: c.cs + 'e', err: true, text: `Draws ${span(c)}: ${c.errors.map((e) => e.text).join('; ')}.` });
      } else {
        older++;
      }
    } else if (c.complete && c.w && !c.res && c.lo === c.hi) {
      unsettled.push(c);
    }
  }
  if (older) {
    notes.push({ key: 'older', err: true, text: older === 1 ? '1 older cycle doesn’t add up either.' : `${older} older cycles don’t add up either.` });
  }
  if (tb.length) {
    notes.push({ key: 'tb', err: true, text: `The turquoise and blue counts don’t fit 10 turquoise and 56 blue in ${cyclesAt(tb)}.` });
  }
  if (unsettled.length) {
    notes.push({ key: 'w', err: false, text: `The counts can’t say which w’s are turquoise in ${cyclesAt(unsettled)}.` });
  }
  return notes;
}
