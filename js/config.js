// Settings. The Google client ID is not kept in the repository: it comes from js/env.js, which
// git ignores. The GitHub Pages workflow writes that file from the GOOGLE_CLIENT_ID repository
// secret when it deploys, and you can create it yourself to test locally (see README.md).
// Without it the page runs with Drive sync off and keeps the log in the browser only.

let env = {};
try {
  env = await import('./env.js');
} catch (e) { /* no env.js: Drive sync off */ }

export const GOOGLE_CLIENT_ID = typeof env.GOOGLE_CLIENT_ID === 'string' ? env.GOOGLE_CLIENT_ID.trim() : '';

// Name of the file the log is kept in, in the root of the user's My Drive.
export const DRIVE_FILE_NAME = 'Draw log.json';
