// Keeps this browser's log and the log file in Google Drive in step.
//
// Every edit is saved in the browser first; Drive is a copy on top. Each copy carries an
// updatedAt stamp, and `base` is the stamp of the last version both sides agreed on, so a sync
// can tell which side changed since then without trusting device clocks:
//   only Drive changed       -> take Drive's copy
//   only this device changed -> upload this copy
//   both changed             -> ask the user which to keep (unless they hold the same log)
//
// Drive stays connected until IDLE_MS after it was last used: sign-in, an edit (which goes to
// Drive), a change taken from Drive, Sync now or a conflict's answer. Other taps and keys don't
// count. Google's token lasts an hour from sign-in, so when an edit or Sync now comes with the
// token due to run out before then, it asks Google for a new one (see used()).
import * as drive from './drive.js';
import { sanitize, pickLog, sameLog } from './store.js';

const SESSION_KEY = 'draw-log:drive:v1';
const POLL_MS = 30_000;      // look for changes from other devices this often while visible
const PUSH_DELAY_MS = 1_000; // wait this long after an edit before uploading
const EXPIRY_MARGIN_MS = 60_000;
const IDLE_MS = 30 * 60_000; // disconnect this long after Drive was last used
const RENEW_RETRY_MS = 2 * 60_000; // after asking Google for a new token, wait this long to ask again

function readSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY));
    return s && typeof s === 'object' ? s : null;
  } catch (e) { return null; }
}
function writeSession(s) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch (e) { /* storage blocked: the session lasts until the page closes */ }
}

function serialize(log) {
  return JSON.stringify({ app: 'draw-log', ...pickLog(log) }, null, 2) + '\n';
}
// null when the file isn't a readable log.
function parse(text) {
  try {
    const d = JSON.parse(text);
    return d && typeof d === 'object' ? sanitize(d) : null;
  } catch (e) { return null; }
}

// status: a reactive object this fills in for the page:
//   enabled  - Drive sync is set up for this site (config.js has a client ID)
//   idleMinutes - how long after Drive was last used it disconnects
//   mode     - off | connecting | syncing | synced | expired | offline | error | conflict
//   lastSync - time of the last successful sync
//   notice   - a message to show, such as why sign-in failed
//   conflict - { drive, here }: the two logs' draw counts and save times, while mode is conflict
// getLog() returns this browser's log; setLog(log) replaces it without counting as an edit.
export function createDriveSync({ status, getLog, setLog }) {
  // Persisted per browser: { token, expiresAt, activeAt, email, fileId, base }, where activeAt is
  // when Drive was last used. null when disconnected.
  let session = drive.enabled ? readSession() : null;
  let seen = null;        // the Drive file's modifiedTime when this page last read or wrote it
  let theirs = null;      // Drive's copy while a conflict waits for the user
  let running = null;
  let again = false;
  let pushTimer = 0;
  let renewedAt = 0;      // when this page last asked Google for a new token

  Object.assign(status, {
    enabled: drive.enabled,
    idleMinutes: IDLE_MS / 60_000,
    mode: 'off',
    lastSync: 0,
    notice: '',
    conflict: null,
  });

  const save = () => writeSession(session);
  // Connected: the token still works and the page was used in the last IDLE_MS.
  const alive = (now = Date.now()) => Boolean(session?.token)
    && session.expiresAt - EXPIRY_MARGIN_MS > now
    && session.activeAt + IDLE_MS > now;

  // Runs one sync at a time; a request while one runs makes it go round again.
  function sync(manual = false) {
    if (!session) return Promise.resolve();
    if (running) { again = true; return running; }
    running = (async () => {
      try {
        do { again = false; await syncOnce(manual); manual = false; } while (again && session);
      } finally {
        running = null;
      }
    })();
    return running;
  }

  async function syncOnce(manual) {
    const s = session;
    if (!s || status.mode === 'conflict') return;
    if (!alive()) { status.mode = 'expired'; return; }
    const token = s.token;
    // True once the user disconnected or signed in again while this sync was waiting on Google.
    const stale = () => session !== s || s.token !== token;
    // Has a copy with this stamp changed since the last version both sides agreed on?
    // Stamp 0 is a log nobody has edited, which never counts as a change.
    const changed = (stamp) => stamp > 0 && stamp !== s.base;
    if (manual && status.mode !== 'connecting') status.mode = 'syncing';
    try {
      const remote = await fetchRemote(s, token);
      if (stale()) return;
      if (remote === null) {
        // No log file in Drive yet: start one from this copy.
        const local = getLog();
        if (status.mode !== 'connecting') status.mode = 'syncing';
        const file = await drive.createFile(token, serialize(local));
        if (stale()) return;
        Object.assign(s, { fileId: file.id, base: local.updatedAt });
        seen = file.modifiedTime;
        save();
      } else {
        if (remote) {
          // Decide on the log as it is now, after the waits above.
          const local = getLog();
          if (remote.bad) {
            s.base = null; // unreadable file: overwritten with this copy below
          } else if (changed(remote.updatedAt) && changed(local.updatedAt) && !sameLog(remote, local)) {
            theirs = remote;
            status.conflict = {
              drive: { draws: remote.seq.length, at: remote.updatedAt },
              here: { draws: local.seq.length, at: local.updatedAt },
            };
            status.mode = 'conflict';
            return;
          } else if (changed(remote.updatedAt) || !changed(local.updatedAt)) {
            // Drive has the newer copy, or the same one: take it. A change taken counts as use.
            if (remote.updatedAt !== local.updatedAt || !sameLog(remote, local)) {
              setLog(remote);
              s.activeAt = Date.now();
            }
            s.base = remote.updatedAt;
            save();
          }
        }
        const local = getLog();
        if (s.base == null || changed(local.updatedAt)) {
          if (status.mode !== 'connecting') status.mode = 'syncing';
          const file = await drive.updateFile(token, s.fileId, serialize(local));
          if (stale()) return;
          s.base = local.updatedAt;
          seen = file.modifiedTime;
          save();
        }
      }
      status.mode = 'synced';
      status.lastSync = Date.now();
      status.notice = '';
    } catch (e) {
      if (stale()) return;
      if (e.status === 401) {
        s.token = null;
        save();
        status.mode = 'expired';
      } else if (e instanceof drive.DriveError && e.transient) {
        status.mode = 'offline';
      } else {
        status.mode = 'error';
        status.notice = e.message || String(e);
      }
    }
  }

  // Drive's copy if it changed since this page last saw it; undefined if it didn't; null if
  // there is no log file. An unreadable file comes back as { bad: true }.
  async function fetchRemote(s, token) {
    if (s.fileId) {
      const meta = await drive.getMeta(token, s.fileId);
      if (meta && !meta.trashed) {
        if (meta.modifiedTime === seen) return undefined;
        const log = parse(await drive.readFile(token, meta.id));
        seen = meta.modifiedTime;
        return log || { bad: true };
      }
      // The file was deleted or put in the bin: look for another, or start again.
      Object.assign(s, { fileId: null, base: null });
      seen = null;
      save();
    }
    const found = await drive.findFile(token);
    if (!found) return null;
    s.fileId = found.id;
    save();
    const log = parse(await drive.readFile(token, found.id));
    seen = found.modifiedTime;
    return log || { bad: true };
  }

  // ---- What the page calls --------------------------------------------------------------

  // Sign in to Google (from a click) and start syncing.
  function connect() {
    const before = status.mode;
    status.mode = 'connecting';
    status.notice = '';
    drive.signIn(session?.email, {
      onToken: async ({ token, expiresAt }) => {
        let email = '';
        try { email = await drive.getEmail(token); } catch (e) { /* not needed to sync */ }
        if (!session || (email && session.email && email !== session.email)) {
          // New connection, or a different Google account: its Drive has its own file.
          session = { fileId: null, base: null };
          seen = null;
          theirs = null;
          status.conflict = null;
        }
        Object.assign(session, { token, expiresAt, activeAt: Date.now(), email: email || session.email || '' });
        save();
        status.mode = 'connecting';
        sync();
      },
      onError: (message) => {
        if (status.mode !== 'connecting') return;
        status.mode = before === 'connecting' ? (session ? 'expired' : 'off') : before;
        status.notice = message;
      },
    });
  }

  // An edit, Sync now or a conflict's answer: Drive stays connected for IDLE_MS more. Each comes
  // from a click or key press, the only time the browser lets Google's window open, so if the
  // token would run out before then, this asks Google for a new one.
  function used() {
    const now = Date.now();
    session.activeAt = now;
    save();
    if (session.expiresAt - EXPIRY_MARGIN_MS < now + IDLE_MS && now - renewedAt > RENEW_RETRY_MS
      && (navigator.userActivation?.isActive ?? true)) renewToken();
  }

  // Google's window opens for a moment and closes by itself, without asking anything: it gives a
  // new token while the user is still signed in to Google. If it doesn't, the old token keeps
  // working until it runs out, and a click or key press after RENEW_RETRY_MS tries again.
  function renewToken() {
    const s = session;
    renewedAt = Date.now();
    drive.signIn(s.email, {
      onToken: ({ token, expiresAt }) => {
        if (session !== s) return; // disconnected meanwhile
        Object.assign(s, { token, expiresAt });
        save();
        sync(); // runs again a sync the new token interrupted, or picks up after a token that ran out
      },
      onError: () => {},
    }, { silent: true });
  }

  // Stop syncing in this browser. The Drive file and this browser's log both stay.
  function disconnect() {
    clearTimeout(pushTimer);
    session = null;
    seen = null;
    theirs = null;
    writeSession(null);
    Object.assign(status, { mode: 'off', notice: '', conflict: null, lastSync: 0 });
  }

  // After the user picks a side in a conflict: 'drive' or 'here'.
  function resolve(choice) {
    if (!theirs || !session) return;
    const remote = theirs;
    theirs = null;
    status.conflict = null;
    status.mode = 'syncing';
    if (choice === 'drive') setLog(remote);
    else setLog({ ...getLog(), updatedAt: Math.max(Date.now(), remote.updatedAt + 1) });
    session.base = remote.updatedAt;
    if (alive()) used();
    save();
    sync(true);
  }

  // From the Sync now button.
  function syncNow() {
    if (session && alive()) used();
    return sync(true);
  }

  // Call after every edit. Once Drive has disconnected, an edit doesn't bring it back.
  function edited() {
    if (!session) return;
    if (!alive()) { if (status.mode !== 'conflict') status.mode = 'expired'; return; }
    used();
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushTimer = 0; sync(); }, PUSH_DELAY_MS);
  }

  function flush() {
    if (!pushTimer) return;
    clearTimeout(pushTimer);
    pushTimer = 0;
    sync();
  }

  // ---- Start ---------------------------------------------------------------------------

  if (drive.enabled) {
    drive.loadSignIn().catch(() => {}); // ready before the first click, so the pop-up isn't blocked
    if (session) {
      session.activeAt ??= Date.now(); // a session saved before the page noted when Drive was used
      if (alive()) { status.mode = 'connecting'; sync(); } else status.mode = 'expired';
    }
    // Also notices, within POLL_MS, that Drive disconnected for lack of use.
    const poll = () => { if (session && !document.hidden && status.mode !== 'expired') sync(); };
    setInterval(poll, POLL_MS);
    window.addEventListener('online', poll);
    window.addEventListener('focus', poll);
    document.addEventListener('visibilitychange', () => (document.hidden ? flush() : poll()));
    window.addEventListener('pagehide', flush);
  }

  return { connect, disconnect, resolve, edited, syncNow };
}
