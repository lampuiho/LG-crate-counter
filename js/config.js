// Google Drive sync settings. See README.md, "Google Drive sync", for how to get a client ID.
// Leave GOOGLE_CLIENT_ID empty to run without Drive sync (the log is still saved in the browser).
// The client ID is not a secret: it only works on the web addresses you allow for it.

export const GOOGLE_CLIENT_ID = '';

// Name of the file the log is kept in, in the root of the user's My Drive.
export const DRIVE_FILE_NAME = 'Draw log.json';
