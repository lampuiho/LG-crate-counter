// The page: wires the counting logic, browser storage and Drive sync to the template in index.html.
import { createApp, reactive, ref, computed, nextTick, onMounted, watch } from 'https://cdn.jsdelivr.net/npm/vue@3.5.13/dist/vue.esm-browser.prod.js';
import { KINDS, clean, format, lettersBefore, caretFor, analyze, numbering, lastCyclesStart } from './draws.js';
import { track, startFits } from './tracker.js';
import { buildLines, buildPips, buildNotes, cycleClasses, trackClasses, trackPips } from './render.js';
import { loadLog, saveLog, pickLog, startTracking, trackedFrom, keepFrom, loadPrefs, savePrefs } from './store.js';
import { createDriveSync } from './sync.js';
import { DRIVE_FILE_NAME } from './config.js';

const range = (r) => (r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`);

// "14:02" today, "28 Nov, 14:02" otherwise.
function when(ts) {
  const d = new Date(ts);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString()
    ? time
    : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
}
const draws = (n) => `${n} draw${n === 1 ? '' : 's'}`;

createApp({
  setup() {
    const state = reactive(loadLog());
    const ta = ref(null);
    const scroller = ref(null);
    const localOk = ref(true);

    function writeLocal() { localOk.value = saveLog(state); }

    // This browser's settings. With ignoreW on, w's aren't worked out and the notes are hidden:
    // handy once the gold is out and the rest of the cycle isn't worth logging carefully. It lasts
    // until the box refills (see below).
    const prefs = reactive(loadPrefs());
    watch(prefs, () => savePrefs(prefs));

    const drive = reactive({});
    const sync = createDriveSync({
      status: drive,
      getLog: () => pickLog(state),
      setLog: (log) => { Object.assign(state, pickLog(log)); writeLocal(); },
    });

    function commit(patch) {
      Object.assign(state, patch, { updatedAt: Date.now() });
      // Undoing or deleting the *'s before the tracking start moves it back to match.
      state.from = trackedFrom(state.seq, state.first, state.from);
      writeLocal();
      sync.edited();
    }

    // With the cycle start known the page counts each cycle; without it, it searches for the start.
    // Only one of the two runs, so the search costs nothing once a start is set.
    const known = computed(() => state.start != null);
    const analysis = computed(() => (known.value ? analyze(state.seq, state.start, state.first) : null));
    const tracker = computed(() => (known.value ? null : track(state.seq, state.first)));
    const cur = computed(() => analysis.value && analysis.value.current);
    // Ticking ignoreW notes the cycle it was ticked in, and it unticks once the next draw comes from
    // another cycle, whether from logging, a sync, or opening the page later.
    watch(() => prefs.ignoreW, (on) => { prefs.cycle = on && cur.value ? cur.value.cs : null; });
    watch(() => cur.value && cur.value.cs, (cs) => {
      if (prefs.ignoreW && cs != null && cs !== prefs.cycle) prefs.ignoreW = false;
    }, { immediate: true });
    const formatted = computed(() => format(state.seq));
    const lines = computed(() => buildLines(state.seq, state.first,
      known.value ? cycleClasses(analysis.value, !prefs.ignoreW) : trackClasses(tracker.value)));
    const pips = computed(() => (known.value ? buildPips(cur.value) : trackPips(tracker.value)));
    const notes = computed(() => (known.value && !prefs.ignoreW ? buildNotes(analysis.value) : []));
    const cycleLabel = computed(() => (cur.value ? `${Math.max(1, cur.value.from)}–${cur.value.to}` : ''));
    const picksText = computed(() => {
      const p = tracker.value && tracker.value.picks;
      if (!p) return '';
      if (p.length === 1) return `Starts at draw ${p[0]}`;
      // The picks are side by side in the pool, but an e among them leaves a gap in the draw numbers.
      if (p[p.length - 1] - p[0] === p.length - 1) return `Starts at one of draws ${p[0]}–${p[p.length - 1]}`;
      return `Starts at one of draws ${p.slice(0, -1).join(', ')} or ${p[p.length - 1]}`;
    });
    // Counts the draws before the text box too.
    const madeText = computed(() => `${draws(state.first + state.seq.length)} made in total.`);

    const goldText = computed(() => {
      const c = cur.value;
      if (!c) return '';
      if (c.goldState === 'in') return 'Gold still in';
      if (c.goldState === 'out') return 'Gold is out';
      return `Gold may still be in (${Math.round(c.goldChance * 100)}% chance)`;
    });

    // ---- Saving and sync status ----

    const syncText = computed(() => {
      switch (drive.mode) {
        case 'connecting': return 'Connecting to Drive…';
        case 'syncing': return 'Saving to Drive…';
        case 'synced': return 'Synced to Drive';
        case 'conflict': return 'Drive has a different log';
        case 'error': return 'Drive sync failed';
        case 'offline': return 'Offline. Saved in this browser';
      }
      return localOk.value ? 'Saved in this browser' : 'Not saved. Copy your log to keep it';
    });

    const driveText = computed(() => {
      const account = drive.email ? `${drive.email}’s` : 'your';
      // Not connected, the button says it all.
      switch (drive.mode) {
        case 'connecting': return 'Connecting to Google Drive…';
        case 'syncing':
        case 'synced': return `Saved as “${DRIVE_FILE_NAME}” in ${account} Google Drive.` + (drive.lastSync ? ` Last synced ${when(drive.lastSync)}.` : '');
        case 'expired': return 'Google sign-in lasts an hour. Newer draws are saved in this browser until you reconnect.';
        case 'offline': return 'Can’t reach Google Drive. Draws are saved in this browser and go to Drive when it’s back.';
        case 'error': return 'Draws are saved in this browser, but not in Drive.';
        case 'conflict': {
          const c = drive.conflict;
          return `This device and Drive have different logs. Drive: ${draws(c.drive.draws)}, saved ${when(c.drive.at)}. `
            + `This device: ${draws(c.here.draws)}, saved ${when(c.here.at)}. Pick one to keep; the other is replaced.`;
        }
      }
      return '';
    });

    // ---- Log settings ----

    // Where tracking starts. The text box start and the *'s before the first draw follow from it.
    const fromInput = ref(String(state.from));
    const fromBad = ref(false);
    watch(() => state.from, (v) => { fromInput.value = String(v); fromBad.value = false; });
    function applyFrom() {
      const v = Number(fromInput.value);
      if (Number.isSafeInteger(v) && v >= 1) {
        fromBad.value = false;
        if (v !== state.from) commit(startTracking(state, v));
      } else {
        fromBad.value = true;
      }
    }

    // Empty means the cycle start is unknown, and the box searches for it. It's kept as a pool
    // number, so e's logged before a start that is still ahead don't move it onto another ball;
    // the field shows its draw number, which those e's push on.
    const startText = (v) => (v == null ? '' : String(v));
    const startDraw = computed(() => (known.value ? analysis.value.drawOf(state.start) : null));
    const startInput = ref(startText(startDraw.value));
    watch(startDraw, (v) => { startInput.value = startText(v); });

    // A start that is typed in is checked against the log once, when it's entered, and not again as
    // draws are added (the notes under the log cover those, unless they're switched off). The result
    // shows until the log changes.
    const startCheck = ref(null);
    function setStart(q, ok) {
      if (q !== state.start) commit({ start: q });
      startCheck.value = q == null || !state.seq ? null : { start: q, seq: state.seq, first: state.first, ok };
    }
    function applyStart() {
      const raw = String(startInput.value).trim();
      if (raw === '') { if (state.start != null) setStart(null); return; }
      const v = Math.floor(Number(raw));
      if (!Number.isSafeInteger(v) || v < 1) { startInput.value = startText(startDraw.value); return; }
      // A draw number typed onto an e means the pool draw after it.
      const q = numbering(state.seq, state.first).poolOf(v);
      if (q !== state.start) setStart(q, startFits(state.seq, v, state.first));
      else startInput.value = startText(startDraw.value);
    }
    // A start the search offered already fits.
    function pickStart(d) { setStart(tracker.value.poolOf(d), true); }
    const startNote = computed(() => {
      const c = startCheck.value;
      if (!c || c.start !== state.start || c.first !== state.first || c.seq !== state.seq) return null;
      return c.ok
        ? { bad: false, text: `Draw ${startDraw.value} fits the log.` }
        : { bad: true, text: `Draw ${startDraw.value} doesn’t fit the log${prefs.ignoreW ? '' : ': see the notes under it'}. Clear the cycle start to have the page find it.` };
    });

    // ---- Editing ----

    // On narrow screens only one row of keys fits: the colours, or w, * and e when this is on.
    const altKeys = ref(false);

    function scrollToEnd() {
      const el = scroller.value;
      if (el) el.scrollTop = el.scrollHeight;
    }
    function add(ch) {
      commit({ seq: state.seq + ch });
      nextTick(scrollToEnd);
    }
    function undo() {
      if (!state.seq) return;
      commit({ seq: state.seq.slice(0, -1) });
      nextTick(scrollToEnd);
    }
    function onInput(e) {
      const el = e.target;
      const raw = el.value;
      let n = lettersBefore(raw, el.selectionStart);
      let next = clean(raw);
      // Deleting one of the automatic line breaks deletes the draw next to it instead.
      if (next === state.seq && e.inputType === 'deleteContentBackward' && n > 0) {
        next = next.slice(0, n - 1) + next.slice(n);
        n -= 1;
      } else if (next === state.seq && e.inputType === 'deleteContentForward') {
        next = next.slice(0, n) + next.slice(n + 1);
      }
      if (next !== state.seq) commit({ seq: next });
      const want = format(next);
      nextTick(() => {
        if (el.value !== want) el.value = want;
        const pos = caretFor(n);
        el.setSelectionRange(pos, pos);
      });
    }

    // ---- Clearing old draws ----

    // With the cycle start known, the draws before the last 2 cycles can go, to keep the log short.
    // keepAt is the draw the kept ones start at, or null when there's nothing before it to remove.
    const KEEP_CYCLES = 2;
    const keepAt = computed(() => {
      if (!known.value) return null;
      const d = lastCyclesStart(state.seq, state.start, state.first, KEEP_CYCLES);
      return d > state.from ? d : null;
    });
    function keepLastCycles() {
      const d = keepAt.value;
      if (d == null) return;
      const gone = d - 1 === state.from ? `draw ${state.from}` : `draws ${state.from}–${d - 1}`;
      const ask = `Remove ${gone} and keep the last ${KEEP_CYCLES} cycles, from draw ${d}?`
        + (drive.mode !== 'off' ? ' This changes the log on Google Drive too.' : '')
        + ' It can’t be undone.';
      if (!window.confirm(ask)) return;
      commit(keepFrom(state, d));
      // The current cycle is kept, but the e's removed before it change its pool number: keep the
      // w box ticked for it.
      if (prefs.ignoreW) prefs.cycle = cur.value.cs;
      nextTick(scrollToEnd);
    }

    // ---- Help ----

    // The panel that slides in from the side. Opening it moves focus to its close button, and
    // closing it moves focus back to the tab.
    const helpOpen = ref(false);
    const helpTab = ref(null);
    const helpClose = ref(null);
    function openHelp() {
      helpOpen.value = true;
      nextTick(() => helpClose.value && helpClose.value.focus());
    }
    function closeHelp() {
      if (!helpOpen.value) return;
      helpOpen.value = false;
      nextTick(() => helpTab.value && helpTab.value.focus());
    }

    onMounted(() => {
      window.addEventListener('keydown', (e) => {
        // While the help is open, keys don't log draws behind it; Escape closes it.
        if (helpOpen.value) { if (e.key === 'Escape') closeHelp(); return; }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = document.activeElement && document.activeElement.tagName;
        if (tag === 'TEXTAREA' || tag === 'INPUT') return;
        const k = (e.key || '').toLowerCase();
        if (k.length === 1 && KINDS.includes(k)) { e.preventDefault(); add(k); }
      });
      scrollToEnd();
    });

    return {
      state, prefs, ta, scroller, known, cur, tracker, formatted, lines, pips, notes, cycleLabel, madeText, goldText, picksText, range,
      fromInput, fromBad, applyFrom, startInput, applyStart, pickStart, startNote, altKeys, add, undo, onInput,
      KEEP_CYCLES, keepAt, keepLastCycles,
      helpOpen, helpTab, helpClose, openHelp, closeHelp,
      drive, syncText, driveText,
      driveConnect: sync.connect,
      driveDisconnect: sync.disconnect,
      driveSyncNow: sync.syncNow,
      driveResolve: sync.resolve,
    };
  },
}).mount('#app');
