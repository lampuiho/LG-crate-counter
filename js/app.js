// The page: wires the counting logic, browser storage and Drive sync to the template in index.html.
import { createApp, reactive, ref, shallowRef, computed, nextTick, onMounted, watch } from 'https://cdn.jsdelivr.net/npm/vue@3.5.13/dist/vue.esm-browser.prod.js';
import { KINDS, clean, format, lettersBefore, caretFor, analyze, numbering, lastCyclesStart } from './draws.js';
import { track, startFits } from './tracker.js';
import { buildLines, buildPips, buildNotes, cycleClasses, trackClasses, trackPips } from './render.js';
import { loadLog, saveLog, pickLog, startTracking, trackedFrom, keepFrom, loadPrefs, savePrefs, loadGuide, saveGuide } from './store.js';
import { INPUTS, ROUGH_BELOW, predict, choose, chartLayout, cleanInput, hoursText, minutesText, secondsText } from './guide.js';
import { createDriveSync } from './sync.js';
import { createSound } from './sound.js';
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
const fixed = (x, d = 2) => x.toFixed(d);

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
    const drawsMade = computed(() => state.first + state.seq.length);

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
        case 'synced': return drive.lastSync ? `Synced to Drive at ${when(drive.lastSync)}` : 'Synced to Drive';
        case 'conflict': return 'Drive has a different log';
        case 'error': return 'Drive sync failed';
        case 'offline': return 'Offline. Saved in this browser';
      }
      return localOk.value ? 'Saved in this browser' : 'Not saved. Copy your log to keep it';
    });

    const driveText = computed(() => {
      // Only for when something needs saying: a line here can make the page scroll. While all is
      // well the header has the status, and the file's name behind its info icon.
      switch (drive.mode) {
        case 'expired': return `Drive disconnects after ${drive.idleMinutes} minutes with no changes to sync, or when Google signs you out. `
          + 'Newer draws are saved in this browser until you reconnect.';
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

    // The file's name, shown by the info icon after the status. The icon stays while saving, so it
    // doesn't blink with every draw. A tap elsewhere or Escape closes it.
    const fileTip = computed(() => (drive.mode === 'synced' || drive.mode === 'syncing'
      ? `Saved as “${DRIVE_FILE_NAME}” in your Google Drive.` : ''));
    const tipOpen = ref(false);
    const tipBox = ref(null);
    watch(fileTip, (v) => { if (!v) tipOpen.value = false; });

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
    // One ping for each draw the keys log, from a tap or a key press, so a tap counted twice is heard
    // twice; a lower tone for undo. Typing in the log itself is editing, and makes no sound.
    const ping = createSound();
    function add(ch) {
      commit({ seq: state.seq + ch });
      ping('draw');
      nextTick(scrollToEnd);
    }
    function undo() {
      if (!state.seq) return;
      commit({ seq: state.seq.slice(0, -1) });
      ping('undo');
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

    // ---- Pages ----

    // Two pages in one: the log, and the strategy guide at #guide. The menu switches between them,
    // and the browser's back and forward buttons do too.
    const viewOf = () => (location.hash === '#guide' ? 'guide' : 'log');
    const view = ref(viewOf());
    const logTitle = ref(null);
    const guideTitle = ref(null);
    // On another page, focus goes to its title, so a screen reader starts reading there.
    function go(v) {
      closeMenu(false);
      if (v === view.value) return;
      history.pushState(null, '', v === 'guide' ? '#guide' : location.pathname + location.search);
      view.value = v;
      nextTick(() => { const t = v === 'guide' ? guideTitle.value : logTitle.value; if (t) t.focus({ preventScroll: true }); });
    }
    watch(view, (v) => { document.title = v === 'guide' ? 'Strategy guide · Draw log' : 'Draw log'; }, { immediate: true });
    watch(view, (v) => {
      window.scrollTo(0, 0);
      if (v === 'guide') loadTable(); else nextTick(scrollToEnd);
    });

    // The menu: a drawer from the left. Like the help, opening it moves focus into it, and closing
    // it moves focus back to the button that opened it, unless it closed to go to another page.
    const menuOpen = ref(false);
    const menuPanel = ref(null);
    const menuClose = ref(null);
    let menuFrom = null;
    function openMenu(e) {
      menuFrom = e && e.currentTarget;
      menuOpen.value = true;
      nextTick(() => menuClose.value && menuClose.value.focus());
    }
    function closeMenu(restore = true) {
      if (!menuOpen.value) return;
      menuOpen.value = false;
      if (restore && menuFrom) nextTick(() => menuFrom.focus());
    }
    // Tab and Shift+Tab go round the menu's links and close button, not out to the page behind it.
    function trapTab(e) {
      const els = [...menuPanel.value.querySelectorAll('a[href], button')];
      const i = els.indexOf(document.activeElement);
      e.preventDefault();
      els[(i + (e.shiftKey ? els.length - 1 : 1)) % els.length].focus();
    }

    // ---- Strategy guide ----

    // Its inputs are kept in this browser. W isn't one of them: the guide suggests one and shows what
    // every W gets, and the player chooses theirs. The predictions come from a table of the model's
    // results for the player's number of slots (js/model-tables/slots-6.js and so on, about 180 KB
    // each, 21 KB compressed), each loaded the first time it's needed.
    const guide = reactive(loadGuide());
    watch(guide, () => saveGuide(guide));
    const tables = shallowRef({});
    const tableError = ref(false);
    const tablesLoading = new Set();
    function loadTable() {
      const k = guide.slots;
      if (tables.value[k] || tablesLoading.has(k)) return;
      tablesLoading.add(k);
      tableError.value = false;
      import(`./model-tables/slots-${k}.js`)
        .then((m) => { tables.value = { ...tables.value, [k]: m.TABLE }; }, () => { if (guide.slots === k) tableError.value = true; })
        .finally(() => tablesLoading.delete(k));
    }
    watch(() => guide.slots, () => { if (view.value === 'guide') loadTable(); });
    if (view.value === 'guide') loadTable();
    const table = computed(() => tables.value[guide.slots] || null);

    // One prediction for each W from 0 to 91. They depend only on the draw time, cooldown and slots,
    // so moving the aim doesn't work them out again.
    const points = computed(() => (table.value ? predict(table.value, guide) : null));
    const picks = computed(() => points.value && choose(points.value, guide.target));
    const allWait = computed(() => points.value && points.value[points.value.length - 1]);
    // The suggested W, for the text: a W until the predictions are in.
    const wText = computed(() => (picks.value ? String(picks.value.pick.W) : 'W'));
    // A number typed in is taken when it's entered, put in range and on its step; anything else puts
    // back what was there.
    function setInput(key, e) {
      guide[key] = cleanInput(key, e.target.value, guide[key]);
      e.target.value = String(guide[key]);
    }
    const firstInput = ref(null);
    function toCalc() {
      const el = firstInput.value;
      if (!el) return;
      el.closest('section').scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
    }
    // A table of every 4th W from 16, with the most gold, the aim's W and always waiting.
    const tableRows = computed(() => {
      const p = points.value;
      if (!p) return [];
      const last = p.length - 1;
      const ws = new Set([last]);
      for (let W = ROUGH_BELOW; W < last; W += 4) ws.add(W);
      if (picks.value) { ws.add(picks.value.most.W); ws.add(picks.value.pick.W); }
      return [...ws].sort((a, b) => a - b).map((W) => p[W]);
    });

    // The chart follows its box's width and marks the suggested W. Pointing at it, or touching and
    // dragging across it, shows that W's numbers above it instead.
    const chartBox = ref(null);
    const chartWidth = ref(0);
    const hoverW = ref(null);
    const layout = computed(() => (points.value && chartWidth.value > 0
      ? chartLayout(points.value, { width: chartWidth.value, target: guide.target, windowHours: table.value.windowHours })
      : null));
    const shown = computed(() => points.value && picks.value && points.value[hoverW.value ?? picks.value.pick.W]);
    const chartLabel = computed(() => {
      const c = picks.value;
      return c ? `Gold a day and hours of drawing a day for each W. The most gold, ${fixed(c.most.gold)} a day, is at W ${c.most.W}; drawing falls as W rises. The line marks W ${c.pick.W}.` : '';
    });
    const wFrom = (e) => layout.value.wAt(e.clientX - e.currentTarget.getBoundingClientRect().left);
    function chartDown(e) {
      if (!layout.value || e.button > 0) return;
      if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
      hoverW.value = wFrom(e);
    }
    function chartMove(e) {
      if (layout.value) hoverW.value = wFrom(e);
    }
    function chartLeave() { hoverW.value = null; }

    onMounted(() => {
      window.addEventListener('popstate', () => { closeMenu(false); view.value = viewOf(); });
      if (window.ResizeObserver) {
        new ResizeObserver(([entry]) => { chartWidth.value = Math.floor(entry.contentRect.width); }).observe(chartBox.value);
      }
      window.addEventListener('pointerdown', (e) => {
        if (tipOpen.value && !(tipBox.value && tipBox.value.contains(e.target))) tipOpen.value = false;
      });
      window.addEventListener('keydown', (e) => {
        // While the menu or the help is open, keys don't log draws behind it; Escape closes it.
        if (menuOpen.value) { if (e.key === 'Escape') closeMenu(); return; }
        if (helpOpen.value) { if (e.key === 'Escape') closeHelp(); return; }
        if (e.key === 'Escape') tipOpen.value = false;
        // Nor on the guide.
        if (view.value !== 'log') return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = document.activeElement && document.activeElement.tagName;
        if (tag === 'TEXTAREA' || tag === 'INPUT') return;
        const k = (e.key || '').toLowerCase();
        if (k.length === 1 && KINDS.includes(k)) { e.preventDefault(); add(k); }
      });
      scrollToEnd();
    });

    return {
      view, go, logTitle, guideTitle, menuOpen, menuPanel, menuClose, openMenu, closeMenu, trapTab,
      guide, INPUTS, ROUGH_BELOW, tableError, points, picks, allWait, wText, setInput, firstInput, toCalc, tableRows,
      chartBox, hoverW, layout, shown, chartLabel, chartDown, chartMove, chartLeave,
      fixed, hoursText, minutesText, secondsText,
      state, prefs, ta, scroller, known, cur, tracker, formatted, lines, pips, notes, cycleLabel, drawsMade, goldText, picksText, range,
      fromInput, fromBad, applyFrom, startInput, applyStart, pickStart, startNote, altKeys, add, undo, onInput,
      KEEP_CYCLES, keepAt, keepLastCycles,
      helpOpen, helpTab, helpClose, openHelp, closeHelp,
      drive, syncText, driveText, fileTip, tipOpen, tipBox,
      driveConnect: sync.connect,
      driveDisconnect: sync.disconnect,
      driveSyncNow: sync.syncNow,
      driveResolve: sync.resolve,
    };
  },
}).mount('#app');
