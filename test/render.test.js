import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../js/draws.js';
import { track } from '../js/tracker.js';
import { cycleClasses, trackClasses, buildLines, buildPips, trackPips, buildNotes, MAX_ERROR_NOTES } from '../js/render.js';
import { FULL_CYCLE } from './helpers.js';

const classesOf = (seq, first, classOf) => [...seq].map((ch, i) => classOf(ch, first + i + 1).split(' '));

describe('cycleClasses', () => {
  test('colours each letter and marks the first draw of each cycle', () => {
    const cls = classesOf('bt*', 0, cycleClasses(analyze('bt*', 2, 0)));
    assert.deepEqual(cls, [['c-b'], ['c-t', 'cs'], ['c-s']]);
  });

  test('marks the letters an over-count is about', () => {
    const cls = classesOf('bgg', 0, cycleClasses(analyze('bgg', 1, 0)));
    assert.deepEqual(cls, [['c-b', 'cs'], ['c-g', 'err'], ['c-g', 'err']]);
  });

  test('underlines the whole of a cycle that is missing something', () => {
    const seq = 'ppp' + 't'.repeat(10) + 'b'.repeat(55) + 'ww';
    const cls = classesOf(seq, 0, cycleClasses(analyze(seq, 1, 0)));
    assert.ok(cls.every((c) => c.includes('errc') && !c.includes('err')));
  });

  test('a settled w takes its colour', () => {
    const seq = 'g' + 'ppp' + 't'.repeat(9) + 'w' + 'b'.repeat(56);
    const cls = cycleClasses(analyze(seq, 1, 0))('w', 14);
    assert.equal(cls, 'c-t inf');
  });

  test('w’s stay w’s when they aren’t to be worked out', () => {
    const seq = 'g' + 'ppp' + 't'.repeat(9) + 'w' + 'b'.repeat(56);
    assert.equal(cycleClasses(analyze(seq, 1, 0), false)('w', 14), 'c-w');
    // Errors still show.
    assert.deepEqual(classesOf('gg', 0, cycleClasses(analyze('gg', 1, 0), false)), [['c-g', 'cs', 'err'], ['c-g', 'err']]);
  });

  test('an e is in no cycle: it never starts one or shares its errors', () => {
    // The cycle starts at pool draw 2, the gold at draw 3.
    const cls = classesOf('bege', 0, cycleClasses(analyze('bege', 2, 0)));
    assert.deepEqual(cls, [['c-b'], ['c-e'], ['c-g', 'cs'], ['c-e']]);
    const bad = classesOf('gegg', 0, cycleClasses(analyze('gegg', 1, 0)));
    assert.deepEqual(bad.map((c) => c.includes('err')), [true, false, true, true]);
  });
});

describe('trackClasses', () => {
  test('highlights the possible starts once they are offered', () => {
    const tr = track('gg', 0);
    assert.deepEqual(tr.picks, [2]);
    assert.deepEqual(classesOf('gg', 0, trackClasses(tr)), [['c-g'], ['c-g', 'cand']]);
  });

  test('never highlights an e', () => {
    const tr = track('geg', 0);
    assert.deepEqual(tr.picks, [3]);
    assert.deepEqual(classesOf('geg', 0, trackClasses(tr)), [['c-g'], ['c-e'], ['c-g', 'cand']]);
  });

  test('highlights nothing while there are too many', () => {
    const seq = 't'.repeat(11);
    const cls = classesOf(seq, 0, trackClasses(track(seq, 0)));
    assert.ok(cls.every((c) => !c.includes('cand')));
  });
});

describe('buildLines', () => {
  test('ten letters a line, labelled at the start and on each hundred', () => {
    const lines = buildLines('b'.repeat(25), 90, () => 'c-b');
    assert.deepEqual(lines.map((l) => [l.label, l.sec]), [['90', false], ['100', true], ['', false]]);
    assert.equal(lines[2].html, '<span class="c-b">b</span>'.repeat(5));
  });

  test('passes each letter its draw number', () => {
    const seen = [];
    buildLines('bt', 300, (ch, k) => { seen.push([ch, k]); return ''; });
    assert.deepEqual(seen, [['b', 301], ['t', 302]]);
  });

  test('an empty log still has one line', () => {
    assert.equal(buildLines('', 0, () => '').length, 1);
  });
});

describe('pips', () => {
  test('a fresh cycle shows every ball', () => {
    const pips = buildPips(analyze(FULL_CYCLE, 1, 0).current);
    assert.equal(pips.length, 70);
    assert.deepEqual(pips.slice(0, 5), ['g', 'p', 'p', 'p', 't']);
    assert.equal(pips.filter((k) => k === 'b').length, 56);
  });

  test('drawn balls become hollow', () => {
    const pips = buildPips(analyze('bbb', 1, 0).current);
    assert.equal(pips.filter((k) => k === 'x').length, 3);
  });

  test('tracker pips: hollow when ruled out, filled while possible, highlighted once offered', () => {
    assert.ok(trackPips(track('', 0)).every((k) => k === 'c'));
    const offered = trackPips(track('gg', 0));
    assert.equal(offered[1], 'h');
    assert.equal(offered.filter((k) => k === 'x').length, 69);
    const many = trackPips(track('t'.repeat(11), 0));
    assert.equal(many.filter((k) => k === 'c').length, 10);
    assert.ok(!many.includes('h'));
  });
});

describe('buildNotes', () => {
  test('explains a cycle that doesn’t add up', () => {
    const notes = buildNotes(analyze('gg', 1, 0));
    assert.deepEqual(notes.map((n) => [n.err, n.text]), [[true, 'Draws 1–70: 2 gold, but a cycle has only 1.']]);
  });

  // A finished cycle whose 2 w's must be one of each, and one with too many gold.
  const SPLIT = 'g' + 'ppp' + 't'.repeat(9) + 'b'.repeat(55) + 'ww';
  const BAD = 'gg' + 'ppp' + 't'.repeat(9) + 'b'.repeat(55) + 'w';

  test('says when w’s are split but the counts can’t say which', () => {
    const notes = buildNotes(analyze(SPLIT, 1, 0));
    assert.deepEqual(notes.map((n) => [n.err, n.text]),
      [[false, 'The counts can’t say which w’s are turquoise in draws 1–70.']]);
  });

  test('sums up every cycle with split w’s in one line', () => {
    assert.deepEqual(buildNotes(analyze(SPLIT.repeat(3), 1, 0)).map((n) => n.text),
      ['The counts can’t say which w’s are turquoise in draws 1–70, 71–140 and 141–210.']);
    assert.deepEqual(buildNotes(analyze(SPLIT.repeat(2), 1, 0)).map((n) => n.text),
      ['The counts can’t say which w’s are turquoise in draws 1–70 and 71–140.']);
    assert.deepEqual(buildNotes(analyze(SPLIT.repeat(9), 1, 0)).map((n) => n.text),
      ['The counts can’t say which w’s are turquoise in 9 cycles, the latest draws 561–630.']);
  });

  test('lists cycles that don’t add up first, newest first, then the summary', () => {
    const notes = buildNotes(analyze(SPLIT + BAD + SPLIT, 1, 0));
    assert.deepEqual(notes.map((n) => [n.err, n.text]), [
      [true, 'Draws 71–140: 2 gold, but a cycle has only 1.'],
      [false, 'The counts can’t say which w’s are turquoise in draws 1–70 and 141–210.'],
    ]);
  });

  test('notes the newest few cycles that don’t add up, and counts the rest', () => {
    const notes = buildNotes(analyze(BAD.repeat(MAX_ERROR_NOTES + 3) + SPLIT, 1, 0));
    assert.equal(notes.length, MAX_ERROR_NOTES + 2);
    assert.ok(notes.slice(0, -1).every((n) => n.err));
    assert.equal(notes[0].text, `Draws ${70 * (MAX_ERROR_NOTES + 2) + 1}–${70 * (MAX_ERROR_NOTES + 3)}: 2 gold, but a cycle has only 1.`);
    assert.equal(notes[MAX_ERROR_NOTES].text, '3 older cycles don’t add up either.');
    assert.match(notes[MAX_ERROR_NOTES + 1].text, /^The counts can’t say which/);
    assert.equal(buildNotes(analyze(BAD.repeat(MAX_ERROR_NOTES + 1), 1, 0)).at(-1).text, '1 older cycle doesn’t add up either.');
    assert.equal(buildNotes(analyze(BAD.repeat(MAX_ERROR_NOTES), 1, 0)).length, MAX_ERROR_NOTES);
  });

  test('lists up to 3 cycles with split w’s, then counts them', () => {
    assert.deepEqual(buildNotes(analyze(SPLIT.repeat(4), 1, 0)).map((n) => n.text),
      ['The counts can’t say which w’s are turquoise in 4 cycles, the latest draws 211–280.']);
  });

  // Finished cycles with too many turquoise, too many blue, and too many gold and turquoise.
  const T11 = 'g' + 'ppp' + 't'.repeat(11) + 'b'.repeat(55);
  const B57 = 'g' + 'ppp' + 't'.repeat(9) + 'b'.repeat(57);
  const G2T11 = 'gg' + 'ppp' + 't'.repeat(11) + 'b'.repeat(54);

  test('sums up the cycles whose only problem is the turquoise and blue counts', () => {
    const notes = buildNotes(analyze(SPLIT + T11 + BAD + B57, 1, 0));
    assert.deepEqual(notes.map((n) => [n.err, n.text]), [
      [true, 'Draws 141–210: 2 gold, but a cycle has only 1.'],
      [true, 'The turquoise and blue counts don’t fit 10 turquoise and 56 blue in draws 71–140 and 211–280.'],
      [false, 'The counts can’t say which w’s are turquoise in draws 1–70.'],
    ]);
    assert.deepEqual(buildNotes(analyze(T11.repeat(3) + B57, 1, 0)).map((n) => n.text),
      ['The turquoise and blue counts don’t fit 10 turquoise and 56 blue in 4 cycles, the latest draws 211–280.']);
  });

  test('a cycle with other problems too keeps its own note, turquoise and blue included', () => {
    assert.deepEqual(buildNotes(analyze(G2T11 + T11, 1, 0)).map((n) => n.text), [
      'Draws 1–70: 2 gold, but a cycle has only 1; 11 turquoise, but a cycle has only 10.',
      'The turquoise and blue counts don’t fit 10 turquoise and 56 blue in draws 71–140.',
    ]);
  });

  test('turquoise and blue problems don’t count towards the cycles noted one by one', () => {
    const notes = buildNotes(analyze(T11.repeat(8) + BAD.repeat(MAX_ERROR_NOTES), 1, 0));
    assert.equal(notes.length, MAX_ERROR_NOTES + 1);
    assert.match(notes.at(-1).text, /in 8 cycles, the latest draws 491–560\.$/);
  });

  test('gives draw numbers, e’s included, in the summary', () => {
    // An e inside the first cycle and one between the second and third.
    const seq = SPLIT.slice(0, 10) + 'e' + SPLIT.slice(10) + SPLIT + 'e' + SPLIT;
    assert.deepEqual(buildNotes(analyze(seq, 1, 0)).map((n) => n.text),
      ['The counts can’t say which w’s are turquoise in draws 1–71, 72–141 and 143–212.']);
  });

  test('names cycles by draw number, e’s included', () => {
    const notes = buildNotes(analyze('geeg', 1, 0));
    assert.deepEqual(notes.map((n) => n.text), ['Draws 1–72: 2 gold, but a cycle has only 1.']);
  });

  test('says nothing when every cycle adds up', () => {
    assert.deepEqual(buildNotes(analyze(FULL_CYCLE + FULL_CYCLE, 1, 0)), []);
  });
});
