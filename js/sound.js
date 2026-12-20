// The keys' sounds, so a tap can be heard to have counted: a short high ping for each draw logged and a
// lower, falling tone for undo. Two pings for one tap means it counted twice.
//
// Each sound gets a moment of its own: one asked for less than GAP after the last one started waits
// until GAP after it. Without that, two draws logged in the same instant (a tap counted twice) would
// start together and be heard as one louder ping, which is just what the sound is there to catch.

export const GAP = 0.12;       // seconds from the start of one sound to the start of the next, at least
const PEAK = 0.3;              // loudness, 0 to 1
const ATTACK = 0.004;          // seconds to full loudness, so it starts with a click-free edge
const QUIET = 0.0001;          // what the loudness fades to and from (an exponential fade can't reach 0)

export const SOUNDS = {
  draw: { from: 1400, to: 1400, length: 0.06 }, // Hz at the start and end, and seconds
  undo: { from: 620, to: 400, length: 0.09 },
};

// When a sound asked for at `now` starts, given when the one before it started (null for none).
export const startAt = (now, last, gap = GAP) => (last == null ? now : Math.max(now, last + gap));

function browserContext() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  return AC ? new AC() : null;
}

// Returns play(name), name one of SOUNDS. The audio context is made on the first sound rather than up
// front, as browsers only let a page start sound from a tap or a key press. Without Web Audio there is
// no sound, and nothing else changes.
export function createSound(newContext = browserContext) {
  let ctx;
  let last = null;
  return function play(name) {
    if (ctx === undefined) {
      try { ctx = newContext(); } catch (e) { ctx = null; }
    }
    if (!ctx) return;
    // Suspended until the page has been tapped, and on phones again after the page was in the background.
    if (ctx.state !== 'running' && ctx.resume) {
      const p = ctx.resume();
      if (p && p.catch) p.catch(() => {});
    }
    const s = SOUNDS[name];
    const t = startAt(ctx.currentTime, last);
    last = t;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.frequency.setValueAtTime(s.from, t);
    if (s.to !== s.from) osc.frequency.exponentialRampToValueAtTime(s.to, t + s.length);
    amp.gain.setValueAtTime(QUIET, t);
    amp.gain.exponentialRampToValueAtTime(PEAK, t + ATTACK);
    amp.gain.exponentialRampToValueAtTime(QUIET, t + s.length);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + s.length);
  };
}
