# Draw log

A static page for logging crate draws and working out what's left in the current 70-draw cycle, with a
strategy guide that says when to announce and what that gets you a day.
No build step: GitHub Pages serves the files as they are.

How it works, the announcing strategy, a mathematical model of it and the simulations behind it are in
[docs/](docs/README.md).

The log has one letter per draw: `b`, `t`, `p` and `g` for the colours, `w` for turquoise or blue when unsure,
`*` for a draw not seen, and `e` for an extra draw from outside the pool. An `e` counts as a draw, so the draws
after it are numbered on by one, but it takes no ball from the box and belongs to no cycle: a cycle is 70 draws
from the pool, however many `e`s come among them. Draws before the log are taken to be from the pool.
The cycle start is kept as a ball rather than a draw number, so an `e` logged before a start that's still ahead
moves its draw number on by one instead of moving the refill a ball earlier.
On the page this is explained in a **Help** panel, opened from the tab on the right edge (beside the top of the
log on a phone).

Each draw the buttons or keys log plays a short ping, and undo a lower tone, so you can hear that a tap counted;
two pings for one tap means it counted twice. Pings are kept at least 0.12 s apart, so two draws logged at once
are still heard as two.

**Start tracking at draw** is the draw you start logging from. The text box always starts on a multiple of 10
(the margin's first draw number), so the page fills its first line with `*` up to that draw: start at 11 and the box
starts empty after 10 draws; start at 12 and it starts with one `*`. Changing it later moves the draws already
logged to start at the new draw.

Under the log, cycles that don't add up get a note each (the newest 5, then a count of the rest). Two kinds that can
turn up in every cycle when `w`s aren't logged carefully share a line each instead: cycles whose only problem is the
turquoise and blue counts (say 11 turquoise, from a `t` that should have been `w`), and cycles whose counts say how
many of their `w`s are turquoise but not which. Tick **Don’t work out the w’s or show notes
until the box refills** (above the log) when that stops mattering, say once the gold is out: `w`s then stay grey
and the notes go, while the box and the error highlights in the log carry on. It unticks itself once the next draw
comes from a new cycle. The tick is kept in this browser only, not in the log or on Drive.

With the cycle start set, **Keep only the last 2 cycles** (beside the two draw numbers above the log) removes every
draw before the cycle the last draw is in and the one before it, to keep a long log short. Tracking then starts at
the first draw kept (with `*`s filling the text box's first line up to it, as usual) and the cycle start moves onto
that draw; the box and the notes for the cycles kept don't change. It asks first, as the draws removed can't be
brought back, and with Drive connected they go from the Drive file too. The button only shows while there are draws
to remove.

On a wide screen the page fits the window without scrolling: the log takes the height left by the settings above
it and the notes under it (up to 15 lines) and scrolls inside.

## The strategy guide

The menu at the top left switches between the log and the **Strategy guide** (at `#guide`, so the browser's back
button goes between them too). On a phone the menu button sits before the page's title and moves it over; from
1000px wide, where there's room beside the page, it sits in the window's corner instead.

The guide explains the announcing strategy in plain words, without the maths, and predicts what it gets you a
day: set your draw time, your blue cooldown, your number of slots (4 to 8) and the gold a day you're aiming for,
and it suggests a W: the one that reaches your aim with the least drawing, or the one for the most gold if your
aim is out of reach. It shows that W's gold a day, drawing time, draws a day and draws per gold, and the W for
the most gold. W isn't an input: a chart shows gold a day and hours of drawing for every W, with the suggestion
marked (point at it, or touch and drag, to see any W), so you can choose your own. The inputs are kept in this
browser only, not in the log or on Drive. Keys don't log draws while the guide is showing.

The predictions come from the model in `js/model.js` ([docs/model.md](docs/model.md)), worked out ahead by
`node sim/guide-table.js` into one table for each number of slots, `js/model-tables/slots-4.js` to `slots-8.js`,
each for every W, draw times from 45 seconds to 3 minutes every 15 seconds, and every whole minute of cooldown
from 1 h 30 min to 2 h. The page loads the one for your slots (about 180 KB, 21 KB compressed) when the guide
needs it and interpolates between its draw times, so it answers at once. Re-run the script if the model or the
game's rules change.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page markup and the Vue template |
| `css/style.css` | Styles, light and dark |
| `js/app.js` | The Vue app: ties everything below to the page |
| `js/draws.js` | Counting logic (cycles, ranges, errors). Pure functions |
| `js/tracker.js` | Finds where the cycles start when that isn't known. Pure functions, runs in Node too |
| `js/render.js` | Turns the counts (or the search) into log colours, pips and notes |
| `js/store.js` | Saving the log in the browser (`localStorage`) |
| `js/sound.js` | The ping for each draw logged and the tone for undo (Web Audio) |
| `js/sync.js` | Keeps the browser's log and the Drive file in step |
| `js/drive.js` | Google sign-in and the Google Drive API calls |
| `js/config.js` | Settings; reads the Google client ID from `js/env.js` |
| `js/env.js` | The Google client ID. **Not in git**: the deploy writes it (see below) |
| `.github/workflows/pages.yml` | Publishes the site to GitHub Pages |
| `.github/scripts/render-doc.mjs` | Turns `PRIVACY.md` and `TERMS.md` into the site's `privacy.html` and `terms.html` when it deploys |
| `PRIVACY.md`, `TERMS.md` | The privacy policy and terms of service, linked from the menu and from Google's sign-in screen |
| `brand/` | The logo: `logo.svg`, and `logo-120.png` for Google's sign-in screen. Not part of the site |
| `js/model.js` | A model of the announcing strategy for any draw time and cooldown (`docs/model.md`). Pure functions; the page uses it through the table below |
| `js/model-tables/` | The model's results for a grid of players and every W, one file for each number of slots, made by `sim/guide-table.js`. Don't edit them by hand |
| `js/guide.js` | The strategy guide's predictions from those tables, its inputs and its chart's layout. Pure functions |
| `test/` | Unit tests for the pure modules (`draws`, `tracker`, `render`, `store`, `model`, `guide`, `sim/start-odds`) and the pings' timing (`sound`) |
| `docs/` | How the page works, the strategy, the model and the simulations, in Markdown |
| `sim/` | The simulations behind the strategy. Node scripts, not part of the site (see `docs/simulations.md`) |
| `package.json` | Only there to run the tests; the site has no dependencies |

## Finding the cycle start

Leave **Cycle starts at draw** empty if you don't know it. The page then tries all 70 places a cycle could start
against the log, as you go, and the box counts how many still fit. `w` counts as turquoise or blue, `*`
(like any draw before the text box starts) as anything, and `e` is left out. Once fewer than 6 are left and
they're side by side, they're highlighted in the log and offered as buttons; tap one to use it.

A start you type in is checked against the log once, when you enter it, and the search stops while a start is set.
Problems that turn up in later draws show in the notes under the log as before, unless the notes are switched off.

The search is also usable outside the page:

```js
import { track, startFits } from './js/tracker.js';
track(log, 0);           // { count, possible: [70 booleans, pool draw 1–70], picks: [draw numbers] or null, poolOf }
startFits(log, 123, 0);  // does a cycle starting at draw 123 fit?
```

The second argument is where the text box starts: the draws made before it, a multiple of 10.
`possible` is indexed by pool draw, which skips `e`s; without `e`s that is the draw number.
`numbering(log, first)` in `js/draws.js` converts between the two.

## Deploy on GitHub Pages

Settings → Pages → Build and deployment → Source: **GitHub Actions**.
Every push to `main` then runs the **Deploy to GitHub Pages** workflow, which publishes `index.html`, `css/` and `js/`
to `https://lampuiho.github.io/LG-crate-counter/`. It also turns `PRIVACY.md` and `TERMS.md` into `privacy.html` and
`terms.html` there, using GitHub's Markdown API. Those two pages exist only on the deployed site, not when you serve
the folder locally.

## Run locally

The scripts are ES modules, which browsers won't load from a `file://` page, so serve the folder:

```sh
python -m http.server 8000
```

then open http://localhost:8000.
For Drive sync locally, create `js/env.js` (git ignores it) and add `http://localhost:8000` to the client's origins (step 4 below):

```js
export const GOOGLE_CLIENT_ID = 'YOUR-ID.apps.googleusercontent.com';
```

## Tests

The tests use Node's built-in test runner, so there is nothing to install. With Node 22 or later:

```sh
npm test
```

They cover the counting logic, the cycle-start search and odds, the log rendering, browser storage, the
strategy model (including a check against the simulation, which takes about 20 seconds) and the guide's
predictions (checked against the model).
The random tests use a fixed seed, so a failure repeats every run.
The page itself (`app.js`, Vue, Drive sync) isn't unit tested.

## Google Drive sync

Without setup the page works as before and saves the log in the browser only (forks included).
To turn on Drive sync, create a Google OAuth client ID once (free):

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project (any name).
2. **APIs & Services → Library**: find **Google Drive API** and click **Enable**.
3. **Google Auth Platform** (called **OAuth consent screen** in older menus): click **Get started**, give an app name and
   your email, and choose **External**. Then, under **Audience**, either add each Google account that will use
   the page as a **test user**, or click **Publish app**. The page only asks for the `drive.file` permission,
   which Google classes as non-sensitive, so publishing doesn't need Google's verification.
   Under **Branding**, set the privacy policy link to `https://lampuiho.github.io/LG-crate-counter/privacy.html` and
   the terms of service link to `https://lampuiho.github.io/LG-crate-counter/terms.html`, and add `lampuiho.github.io`
   as an authorized domain. Without Google's brand verification, the sign-in screen shows that domain instead of
   the app's name or logo. `brand/logo-120.png` is the logo to upload if you go through it.
4. **Clients → Create client**: type **Web application**. Under **Authorized JavaScript origins** add
   `https://lampuiho.github.io`, and `http://localhost:8000` if you want to test locally.
   No redirect URIs are needed. If Google offers a JSON file with a client secret, you don't need it:
   the site never uses the secret. Don't commit that file (`.gitignore` already skips `client_secret*.json`).
5. In this repository: Settings → Secrets and variables → Actions → **New repository secret**,
   name `GOOGLE_CLIENT_ID`, value the client ID (ends in `.apps.googleusercontent.com`).
   Then run the deploy again: Actions → **Deploy to GitHub Pages** → **Run workflow**.

The client ID stays out of the repository, but it is in the published `js/env.js`, as it must be for the
browser to sign in. That's how Google's browser sign-in works: the ID only works from the origins you listed.

### How it behaves

- **Connect and save progress on Google Drive** is under the keys (at the bottom of the page on a phone).
  The log is kept in `Draw log.json` in My Drive.
  The page can only see files it created, nothing else in the Drive.
- Every draw is saved in the browser first, then uploaded to Drive about a second later.
  Other devices pick up changes within 30 seconds, or straight away when you switch back to their tab.
- Drive stays connected until 30 minutes after it was last used (`IDLE_MS` in `js/sync.js`): a draw logged or
  any other change to the log, a change pulled in from another device, or **Sync now**. Other taps and keys,
  such as opening the menu or the strategy guide, don't count. Google sign-in for a site with no server lasts
  an hour, and a new one needs Google's window, which the browser only opens just after a click or key press.
  So when you change the log or click **Sync now** and the sign-in would end within 30 minutes, the page gets
  a new one, about every half hour while you log: Google's window opens for a moment and closes by itself,
  without asking anything. After 30 minutes with no changes to sync, or if you've signed out of Google, the
  header shows **Reconnect Drive**; draws keep saving in the browser meanwhile and go up to Drive when you
  reconnect.
- If this device and Drive have both changed since they last matched (for example, two devices used offline),
  the page asks which log to keep rather than overwriting either.
- **Disconnect** only forgets the sign-in on that device. To remove the page's access to your Drive
  entirely, use [Google account permissions](https://myaccount.google.com/permissions).
