import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { GAP, SOUNDS, startAt, createSound } from '../js/sound.js';

// Just enough of an AudioContext to see what was played and when.
function fakeContext(state = 'running') {
  const ctx = {
    state,
    currentTime: 0,
    destination: { name: 'speakers' },
    resumed: 0,
    played: [],
    resume() { ctx.resumed++; ctx.state = 'running'; return Promise.resolve(); },
    createOscillator() {
      const node = {
        frequency: { at: [], setValueAtTime(v, t) { this.at.push([v, t]); }, exponentialRampToValueAtTime(v, t) { this.at.push([v, t]); } },
        connect(to) { node.to = to; },
        start(t) { node.start = t; ctx.played.push(node); },
        stop(t) { node.stop = t; },
      };
      return node;
    },
    createGain() {
      return {
        gain: { at: [], setValueAtTime(v, t) { this.at.push([v, t]); }, exponentialRampToValueAtTime(v, t) { this.at.push([v, t]); } },
        connect(to) { this.to = to; },
      };
    },
  };
  return ctx;
}

describe('startAt', () => {
  test('starts now when nothing has played, or the last sound is long done', () => {
    assert.equal(startAt(5, null), 5);
    assert.equal(startAt(5, 1), 5);
    assert.equal(startAt(5, 5 - GAP), 5);
  });

  test('waits until GAP after a sound that started less than GAP ago', () => {
    assert.equal(startAt(5, 5), 5 + GAP);
    assert.equal(startAt(5, 4.95), 4.95 + GAP);
  });
});

describe('createSound', () => {
  test('plays one ping for each draw, to the speakers', () => {
    const ctx = fakeContext();
    const play = createSound(() => ctx);
    play('draw');
    assert.equal(ctx.played.length, 1);
    const [osc] = ctx.played;
    assert.equal(osc.start, 0);
    assert.equal(osc.stop, SOUNDS.draw.length);
    assert.deepEqual(osc.frequency.at, [[SOUNDS.draw.from, 0]]);
    assert.equal(osc.to.to, ctx.destination);
  });

  test('two draws logged in the same instant (a tap counted twice) are two pings, GAP apart', () => {
    const ctx = fakeContext();
    const play = createSound(() => ctx);
    play('draw');
    play('draw');
    play('draw');
    assert.deepEqual(ctx.played.map((o) => o.start), [0, GAP, 2 * GAP]);
    // Each fades out before the next starts, so none run into each other.
    for (const o of ctx.played) assert.ok(o.stop < o.start + GAP);
  });

  test('a quick double click is two pings, each at its own time', () => {
    const ctx = fakeContext();
    const play = createSound(() => ctx);
    ctx.currentTime = 1;
    play('draw');
    ctx.currentTime = 1.2; // a double click is usually 0.1–0.3 s apart
    play('draw');
    assert.deepEqual(ctx.played.map((o) => o.start), [1, 1.2]);
  });

  test('undo is a lower, falling tone', () => {
    const ctx = fakeContext();
    createSound(() => ctx)('undo');
    const [osc] = ctx.played;
    assert.deepEqual(osc.frequency.at, [[SOUNDS.undo.from, 0], [SOUNDS.undo.to, SOUNDS.undo.length]]);
    assert.ok(SOUNDS.undo.from < SOUNDS.draw.from && SOUNDS.undo.to < SOUNDS.undo.from);
  });

  test('makes the audio context on the first sound, once, and wakes it when suspended', () => {
    let made = 0;
    const ctx = fakeContext('suspended');
    const play = createSound(() => { made++; return ctx; });
    assert.equal(made, 0);
    play('draw');
    play('draw');
    assert.equal(made, 1);
    assert.equal(ctx.resumed, 1);
    // Still played, to start when the context wakes.
    assert.equal(ctx.played.length, 2);
  });

  test('without Web Audio, plays nothing and doesn’t throw', () => {
    const none = createSound(() => null);
    none('draw');
    let tries = 0;
    const broken = createSound(() => { tries++; throw new Error('no audio'); });
    broken('draw');
    broken('undo');
    assert.equal(tries, 1);
    // In Node there's no AudioContext at all.
    createSound()('draw');
  });
});
