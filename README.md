# Draw log

A static page for logging crate draws and working out what's left in the current 70-draw cycle.
No build step: GitHub Pages serves the files as they are.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page markup and the Vue template |
| `css/style.css` | Styles, light and dark |
| `js/app.js` | The Vue app: ties everything below to the page |
| `js/draws.js` | Counting logic (cycles, ranges, errors). Pure functions |
| `js/render.js` | Turns the counts into log colours, pips and notes |
| `js/store.js` | Saving the log in the browser (`localStorage`) |
| `js/sync.js` | Keeps the browser's log and the Drive file in step |
| `js/drive.js` | Google sign-in and the Google Drive API calls |
| `js/config.js` | Google client ID and Drive file name |

## Deploy on GitHub Pages

Settings → Pages → Build and deployment → Source: **Deploy from a branch**, branch `main`, folder `/ (root)`.
The site is then at `https://lampuiho.github.io/LG-crate-counter/`.

## Run locally

The scripts are ES modules, which browsers won't load from a `file://` page, so serve the folder:

```sh
python -m http.server 8000
```

then open http://localhost:8000.

## Google Drive sync

Without setup the page works as before and saves the log in the browser only.
To turn on Drive sync, create a Google OAuth client ID once (free):

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project (any name).
2. **APIs & Services → Library**: find **Google Drive API** and click **Enable**.
3. **Google Auth Platform** (called **OAuth consent screen** in older menus): click **Get started**, give an app name and
   your email, and choose **External**. Then, under **Audience**, either add each Google account that will use
   the page as a **test user**, or click **Publish app**. The page only asks for the `drive.file` permission,
   which Google classes as non-sensitive, so publishing doesn't need Google's verification.
4. **Clients → Create client**: type **Web application**. Under **Authorized JavaScript origins** add
   `https://lampuiho.github.io`, and `http://localhost:8000` if you want to test locally.
   No redirect URIs are needed.
5. Copy the client ID (ends in `.apps.googleusercontent.com`) into `GOOGLE_CLIENT_ID` in `js/config.js`,
   then commit and push. The client ID isn't a secret; it only works on the origins you listed.

### How it behaves

- **Connect Google Drive** is at the bottom of the log. The log is kept in `Draw log.json` in My Drive.
  The page can only see files it created, nothing else in the Drive.
- Every draw is saved in the browser first, then uploaded to Drive about a second later.
  Other devices pick up changes within 30 seconds, or straight away when you switch back to their tab.
- Google sign-in for a site with no server lasts about an hour and can't be renewed without a click.
  After that the header shows **Reconnect Drive**; draws keep saving in the browser meanwhile and
  go up to Drive when you reconnect.
- If this device and Drive have both changed since they last matched (for example, two devices used offline),
  the page asks which log to keep rather than overwriting either.
- **Disconnect** only forgets the sign-in on that device. To remove the page's access to your Drive
  entirely, use [Google account permissions](https://myaccount.google.com/permissions).
