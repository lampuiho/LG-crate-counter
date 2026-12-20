// Turns an analysis from draws.js, or the cycle-start search from tracker.js, into what the page
// shows: coloured log lines, the pips in the box, and the notes under the log.
import { CYCLE, mod } from './draws.js';

const colour = (ch) => (ch === '*' ? 'c-s' : 'c-' + ch);

// Letter classes while the cycle start is known: colour, first draw of each cycle, w's the counts
// settle, and cycles that don't add up. An e is in no cycle, so it only gets its colour.
export function cycleClasses(a) {
  return (ch, k) => {
    if (ch === 'e') return colour(ch);
    const q = a.poolOf(k);
    const c = a.cycles.get(a.startOf(q));
    let cls = colour(ch);
    if (ch === 'w' && c.res) cls = 'c-' + c.res + ' inf';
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

export function buildNotes(a) {
  const notes = [];
  const sorted = [...a.cycles.values()].sort((x, y) => y.cs - x.cs);
  for (const c of sorted) {
    const span = `${Math.max(1, c.from)}–${c.to}`;
    if (c.errors.length) {
      notes.push({ key: c.cs + 'e', err: true, text: `Draws ${span}: ${c.errors.map((e) => e.text).join('; ')}.` });
    } else if (c.complete && c.w && !c.res && c.lo === c.hi) {
      notes.push({ key: c.cs + 'w', err: false, text: `Draws ${span}: ${c.lo} of the ${c.w} w’s are turquoise, but the counts can’t say which.` });
    }
    if (notes.length >= 6) break;
  }
  return notes;
}
