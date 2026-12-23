// Google sign-in and the few Google Drive calls the sync needs. No framework.
//
// Sign-in uses Google Identity Services' token flow, the only one that works on a static site
// with no server: it gives an access token that lasts about an hour. A new one needs Google's
// pop-up, which the browser only opens just after a click or key press. sync.js asks for one
// silently from an edit while Drive is in use.
//
// The drive.file scope lets this site see only the files it created, nothing else in the Drive.
import { GOOGLE_CLIENT_ID, DRIVE_FILE_NAME } from './config.js';

export const enabled = Boolean(GOOGLE_CLIENT_ID);

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const GIS_SRC = 'https://accounts.google.com/gsi/client';
// Tags our file so it is found again even if the user renames or moves it.
const TAG = { key: 'drawLog', value: '1' };

export class DriveError extends Error {
  // status: HTTP status, or 0 when Google couldn't be reached.
  constructor(message, status = 0, reason = '') {
    super(message);
    this.status = status;
    this.reason = reason;
  }
  // Worth trying again later without the user doing anything.
  get transient() {
    return this.status === 0 || this.status === 429 || this.status >= 500
      || (this.status === 403 && /rateLimit/i.test(this.reason));
  }
}

// ---- Sign-in -------------------------------------------------------------------------------

let gisLoad = null;
export function loadSignIn() {
  if (!enabled) return Promise.reject(new DriveError('Google Drive sync is not set up.'));
  gisLoad ||= new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) { resolve(); return; }
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisLoad = null; reject(new DriveError('Couldn’t load Google sign-in. Check your connection.')); };
    document.head.append(s);
  });
  return gisLoad;
}

let tokenClient = null;
let handlers = null; // { onToken, onError } for the sign-in in progress

// Opens Google's sign-in pop-up. Call it straight from a click, or the browser may block the
// pop-up. onToken({ token, expiresAt }) can still arrive after onError('') for a closed pop-up,
// because Google sometimes reports the pop-up closed while it is still finishing.
// silent: Google shows nothing and the pop-up closes by itself, with a token if the user is still
// signed in to Google and has already allowed Drive, or an error if not.
export function signIn(loginHint, { onToken, onError }, { silent = false } = {}) {
  handlers = { onToken, onError };
  const start = () => {
    const oauth = window.google.accounts.oauth2;
    tokenClient ||= oauth.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (!handlers) return;
        if (r.error) {
          handlers.onError(r.error === 'access_denied' ? 'Google Drive access wasn’t allowed.' : (r.error_description || r.error));
        } else if (!oauth.hasGrantedAllScopes(r, SCOPE)) {
          handlers.onError('Tick the Google Drive box when you sign in, so the log can be saved there.');
        } else {
          handlers.onToken({ token: r.access_token, expiresAt: Date.now() + Number(r.expires_in || 3600) * 1000 });
        }
      },
      error_callback: (err) => {
        if (!handlers) return;
        if (err.type === 'popup_closed') handlers.onError('');
        else if (err.type === 'popup_failed_to_open') handlers.onError('The browser blocked Google’s sign-in window. Allow pop-ups for this site and try again.');
        else handlers.onError('Google sign-in failed. Try again.');
      },
    });
    tokenClient.requestAccessToken({ prompt: silent ? 'none' : '', login_hint: loginHint || undefined });
  };
  if (window.google?.accounts?.oauth2) start();
  else loadSignIn().then(start, (e) => onError(e.message));
}

// ---- Drive calls ---------------------------------------------------------------------------

async function call(token, url, { method = 'GET', body, type, text = false } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      body,
      cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, ...(type ? { 'Content-Type': type } : {}) },
    });
  } catch (e) {
    throw new DriveError('Can’t reach Google Drive.');
  }
  if (!res.ok) {
    let message = `Google Drive answered ${res.status}.`, reason = '';
    try {
      const j = await res.json();
      if (j.error?.message) message = j.error.message;
      reason = j.error?.errors?.[0]?.reason || j.error?.status || '';
    } catch (e) { /* not JSON */ }
    throw new DriveError(message, res.status, reason);
  }
  return text ? res.text() : res.json();
}

export async function getEmail(token) {
  const r = await call(token, `${API}/about?fields=user(emailAddress)`);
  return r.user?.emailAddress || '';
}

// The newest log file this site made in the user's Drive, or null.
export async function findFile(token) {
  const q = new URLSearchParams({
    q: `appProperties has { key='${TAG.key}' and value='${TAG.value}' } and trashed = false`,
    spaces: 'drive',
    orderBy: 'modifiedTime desc',
    pageSize: '1',
    fields: 'files(id,modifiedTime)',
  });
  const r = await call(token, `${API}/files?${q}`);
  return r.files?.[0] || null;
}

// { id, modifiedTime, trashed }, or null if the file is gone.
export async function getMeta(token, id) {
  try {
    return await call(token, `${API}/files/${encodeURIComponent(id)}?fields=id,modifiedTime,trashed`);
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

export function readFile(token, id) {
  return call(token, `${API}/files/${encodeURIComponent(id)}?alt=media`, { text: true });
}

export function createFile(token, content) {
  const meta = {
    name: DRIVE_FILE_NAME,
    mimeType: 'application/json',
    description: 'Draw log data. Edit it in the Draw log page, not here.',
    appProperties: { [TAG.key]: TAG.value },
  };
  const boundary = 'drawlog' + Math.random().toString(36).slice(2);
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`
    + `--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;
  return call(token, `${UPLOAD}/files?uploadType=multipart&fields=id,modifiedTime`, {
    method: 'POST', body, type: `multipart/related; boundary=${boundary}`,
  });
}

export function updateFile(token, id, content) {
  return call(token, `${UPLOAD}/files/${encodeURIComponent(id)}?uploadType=media&fields=id,modifiedTime`, {
    method: 'PATCH', body: content, type: 'application/json',
  });
}
