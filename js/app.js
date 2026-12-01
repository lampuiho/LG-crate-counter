// The page: wires the counting logic, browser storage and Drive sync to the template in index.html.
import { createApp, reactive, ref, computed, nextTick, onMounted, watch } from 'https://cdn.jsdelivr.net/npm/vue@3.5.13/dist/vue.esm-browser.prod.js';
import { KINDS, clean, format, lettersBefore, caretFor, analyze } from './draws.js';
import { buildLines, buildPips, buildNotes } from './render.js';
import { loadLog, saveLog, pickLog } from './store.js';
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

    const drive = reactive({});
    const sync = createDriveSync({
      status: drive,
      getLog: () => pickLog(state),
      setLog: (log) => { Object.assign(state, pickLog(log)); writeLocal(); },
    });

    function commit(patch) {
      Object.assign(state, patch, { updatedAt: Date.now() });
      writeLocal();
      sync.edited();
    }

    const analysis = computed(() => analyze(state.seq, state.start, state.first));
    const cur = computed(() => analysis.value.current);
    const formatted = computed(() => format(state.seq));
    const lines = computed(() => buildLines(state.seq, analysis.value));
    const pips = computed(() => buildPips(cur.value));
    const notes = computed(() => buildNotes(analysis.value));
    const cycleLabel = computed(() => `${Math.max(1, cur.value.cs)}–${cur.value.ce}`);
    // Counts the draws before the text box too.
    const madeText = computed(() => `${draws(state.first + state.seq.length)} made in total.`);

    const goldText = computed(() => {
      const c = cur.value;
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
      switch (drive.mode) {
        case 'off': return 'Keep this log in your Google Drive to carry on from another device. Draws are still saved in this browser first.';
        case 'connecting': return 'Connecting to Google Drive…';
        case 'syncing':
        case 'synced': return `Saved as “${DRIVE_FILE_NAME}” in ${account} Drive.` + (drive.lastSync ? ` Last synced ${when(drive.lastSync)}.` : '');
        case 'expired': return 'Google sign-in lasts an hour. Draws since then are saved in this browser and go to Drive when you reconnect.';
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

    const firstInput = ref(String(state.first));
    const firstBad = ref(false);
    watch(() => state.first, (v) => { firstInput.value = String(v); firstBad.value = false; });
    function applyFirst() {
      const v = Number(firstInput.value);
      if (Number.isInteger(v) && v >= 0 && v % 10 === 0) {
        firstBad.value = false;
        if (v !== state.first) commit({ first: v });
      } else {
        firstBad.value = true;
      }
    }

    const startInput = ref(String(state.start));
    watch(() => state.start, (v) => { startInput.value = String(v); });
    function applyStart() {
      const v = Math.floor(Number(startInput.value));
      if (Number.isFinite(v) && v >= 1) { if (v !== state.start) commit({ start: v }); }
      else startInput.value = String(state.start);
    }

    // ---- Editing ----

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

    onMounted(() => {
      window.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = document.activeElement && document.activeElement.tagName;
        if (tag === 'TEXTAREA' || tag === 'INPUT') return;
        const k = (e.key || '').toLowerCase();
        if (k.length === 1 && KINDS.includes(k)) { e.preventDefault(); add(k); }
      });
      scrollToEnd();
    });

    return {
      state, ta, scroller, cur, formatted, lines, pips, notes, cycleLabel, madeText, goldText, range,
      firstInput, firstBad, applyFirst, startInput, applyStart, add, undo, onInput,
      drive, syncText, driveText,
      driveConnect: sync.connect,
      driveDisconnect: sync.disconnect,
      driveSyncNow: sync.syncNow,
      driveResolve: sync.resolve,
    };
  },
}).mount('#app');
