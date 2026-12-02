# Iteration log

This log is built from the git history and from the tests and browser checks run during the build. It states only what was observed or done. Where a problem was found by reading the code instead of by seeing something fail, the table says so.

## Commits so far

| Commit | Message |
|--------|---------|
| `b5fbc65` | Project setup and CLAUDE.md |
| `c9725df` | Database schema, seed, and db setup |
| `9ded9b5` | Login and app shell |
| `05b4c03` | Expenses, balances, and settle-up |
| `6d8299c` | Natural-language expense entry |
| `b6390a3` | Receipt upload and drag-and-drop assignment |
| `ca31f56` | Shopping list and money pool |
| `8985ff8` | Bill reminders and ICS export |
| `2d92e43` | Household voting |
| `89cbb73` | Emergency fund with recurring contributions |
| `bcaa18d` | QA hardening, tests, and demo docs |
| `65c3914` | Support new Supabase keys and use official Gemini SDK |
| `8732813` | Add npm run doctor |
| `1c39b38` | Fix issues found in browser test |
| `4a9e347` | Mac setup guide and demo-day checklist |

(The Step 5 commit that adds this file will appear after it is made.)

## What the first draft did

The first version (commits `b5fbc65` to `bcaa18d`) was built in 11 steps, one commit each:

- **Expenses and balances:** a manual expense form with equal or custom splits, a dashboard with each person's balance, a short "who pays whom" list, and a simulated "Pay" button.
- **Natural-language entry:** a text box that calls the server. The server asked Gemini through a hand-written web request, and fell back to a rule-based parser that also runs in the browser if the server is down.
- **Receipts:** upload a picture, then drag items onto people. Tax and tip are shared in proportion to what each person ordered. Manual entry and sample data are the fallback.
- **Shopping list and pool**, **bill reminders with `.ics` download**, **voting with auto-close on a majority**, and an **emergency fund with recurring plans**.
- **Database:** 12 tables, row level security, a seed script for 5 fictional roommates.
- **Docs:** `README.md`, `TEST_CASES.md` (24 manual cases, results left blank), `DEMO.md`.

Since then: new Supabase key styles and the official Gemini SDK (`65c3914`), `npm run doctor` (`8732813`), the shared roommate list (`1c39b38`), and the Mac guide (`4a9e347`).

## Problems found, and how each was fixed

"Observed" means a test or browser check showed the problem. "Code review" means it was found by reading the code and no failing run was seen first.

| # | Step | How it was found | Problem | Fix |
|---|------|------------------|---------|-----|
| 1 | 4 | Observed | `npm test` failed on Node 22 with one failing test and none of the real tests running, using the script `node --test tests/`. The exact error was not read. | Changed the script to `node --test "tests/**/*.test.js"`. All 9 tests then ran and passed. |
| 2 | 11 | Observed (full-app browser check) | Typing `I paid $0 for milk` showed no warning in the preview. The parser returned 0 cents, but the warning only appeared when the amount was missing. Saving was still refused with a message. | The preview now says the amount is $0 and asks for the real amount. |
| 3 | 11 | Code review (a test was added, no failing run was seen first) | Malformed JSON sent to the server would have been reported as a 500 error, because the error handler turned every unknown error into a 500. | Bad JSON now returns a 400 with "The request was not valid JSON." Oversized uploads return 413. Both have tests. |
| 4 | 11 | Code review | The server allowed requests from any website (`cors()` with no limits). | Only `localhost` and `127.0.0.1` origins are allowed. A test checks that `https://evil.example` gets no CORS header. |
| 5 | 7 | Hardening added while writing the step, then tested | The pool balance rule ("never below $0") was only enforced by the web page. | Added a database trigger. On a throwaway local Postgres, a $50 contribution, a $30 purchase and a second $30 purchase gave a final balance of $20, and the second purchase was rejected. |
| 6 | 9 | Code review, then tested | The first vote rules checked who was voting but not whether the poll was still open. The buttons were disabled in the page, but a direct database call could vote on a closed poll. | The insert and update rules now require the poll to be open. On the local Postgres, voting on a closed poll, voting as another person, and changing a vote after the poll closed were all rejected. Voting and changing a vote on an open poll worked. |
| 7 | 1 (second round) | Observed (reading the package files) | `supabase-js` 2.120, the Gemini SDK 3.6 and `concurrently` 10 all require Node 22 or newer, so "Node 20" would not work. | `package.json` now says `"engines": {"node": ">=22"}`, the README and `SETUP_MAC.md` say Node 22+, and `npm run doctor` checks the version. |
| 8 | 1 (second round) | Code review | A secret key placed in the browser-key variable would have been sent to the browser. | `src/lib/keys.js` detects the key style. The browser, the server and the seed script refuse a secret key in `VITE_SUPABASE_ANON_KEY` and a publishable key in `SUPABASE_SERVICE_ROLE_KEY`, with a message that names the fix. Tests cover both key styles. |
| 9 | 1 (second round) | Replaced by design | Gemini requests were built by hand from memory because Google's docs could not be read from the build environment. | Now uses `@google/genai`. The request shape (JSON output setting, schema, inline image data, key in a header and not in the URL) was checked against a fake server in a test. |
| 10 | 3 | Observed | Renaming the roommates meant editing the seed script, the demo login and the example sentence separately. | One list in `src/lib/roommates.js`. A test rename to five other names seeded correctly and passed the doctor checks, then was reverted. |
| 11 | 5 | Observed (reviewing the screenshots) | In the expense form, the checkboxes for "Split between" and "Use custom amounts" sat above their labels instead of beside them. A general `label` rule in the CSS overrode the `.row` layout. | Added `flex-direction: row` to `.row`. The screenshots were retaken and show the fix. |

## Checks that found no defects

Step 3 browser check against the seeded fake backend, comparing the screen to an independent balance calculation from the stored rows:

- **Manual form validation:** the amounts `0`, `-5`, `abc` and `1000000` were each refused with a clear message, and nothing was saved.
- **Equal split:** $100.00 split three ways saved as 3334, 3333 and 3333 cents.
- **Custom amounts:** amounts adding to $39.99 against a $40.00 total were refused, naming both figures. After the fix the saved rows were exactly 450, 1000 and 2550 cents.
- **Simulated payment:** a real debt of $59.42 was paid through the button. A double-click recorded exactly one payment, and the Dashboard balances matched the stored data after every change.

The Receipts, Votes and Fund click-throughs from the first round found no defects. The full-app click-through found item 2 above.

## Notes on the test tooling (not product defects)

- The fake Supabase used for browser tests first lacked column defaults (a new poll had no `status`) and did not remove votes when a poll was deleted. Both were fixed in the fake. The real schema has these defaults and cascades.
- Two browser-test scripts first picked the wrong element (a checkbox instead of the amount box, and the balance card instead of the "You owe" list). The scripts were corrected, then re-run.
- The first doctor test run failed on its own `.env file exists` line because the test passed settings through the environment. The check now accepts settings from either place.

## Test counts

Unit and server tests passing, as printed at the end of each step: Step 4 had 9, Step 5 had 27, Step 6 had 40, Step 7 had 42, Step 8 had 52, Step 9 had 60, Step 10 had 64, Step 11 had 66. In the second round: 73 after the key and SDK change, and 85 after the doctor was added.

## Still untested

- Everything against a **real Supabase project**: the new `sb_publishable_` and `sb_secret_` keys, `db:setup`, `seed`, `seed:reset`, login, and `npm run doctor`. Only fake servers and a local Postgres were used.
- Everything against **real Gemini**: no real model answer has been seen. The AI code ran against a fake server, so answer quality and the free-tier limits are unknown. The model names `gemini-2.5-flash` and `gemini-2.5-flash-lite` were not confirmed against Google's current list.
- The **Mac steps** in `SETUP_MAC.md`. Nothing here ran on macOS. The Supabase and Google dashboard menu names in the guides are written from memory and may have changed.
- Importing the `.ics` file into **Apple or Google Calendar**. It was only parsed by a Python iCalendar library.
- **Safari, Firefox, phones and tablets.** Browser checks used Chromium on a desktop-size window.
- The real **row level security** under Supabase's own auth. It was tested on a local Postgres with a stand-in for the login functions.
- The "AI" badge screenshot. No Gemini key exists here, so `docs/screenshots/03-expenses-natural-language-preview.png` shows the "Basic parser: AI unavailable" badge.

## Known issues, not fixed

- (Fixed in version 2, see below.) On the Emergency Fund page, the "Your recurring contribution" form starts at Monthly and a default date even when you already have a plan, instead of showing your current plan (visible in `docs/screenshots/08-emergency-fund.png`).
- (Replaced in version 2, see below: dragging now uses Pointer Events and the screenshot shows a real touch drag.) On Receipts, the drop-zone highlight in `docs/screenshots/04-receipts-drag-and-drop.png` was produced by firing the same drag event the page listens for. A manual mouse drag in the headless browser did not trigger it, although dropping an item by mouse did assign it.

## Version 2: phone-first, Cash App style look

### What changed and why

The app was redesigned to feel like a phone app, because the class demo is on a laptop at a projector with an optional real phone. It is still the same React and Vite web app. No data logic, routes, server code or `.env` handling was changed.

| Commit | Message |
|--------|---------|
| `1f5fa50` | Mobile-first layout and navigation |
| `f4d161b` | Cash App style restyle |
| `855ad2a` | Touch drag-and-drop and PWA basics |
| `177e817` | Phone dev mode and docs |

- **Navigation (first commit):** the top bar and tab list became a bottom tab bar (Home, Expenses, a green **+**, Shopping, More). **+** opens a sheet with **Type it**, **Scan receipt** and **Add manually**. **More** lists Bills and Reminders, Votes, Emergency Fund, Receipts and Log out. Every route path is unchanged. On wide screens the whole app sits in a centered phone-shaped frame about 92% of the window height. On narrow screens there is no frame.
- **Look (second commit):** a design-token file (`src/styles/tokens.css`), light mode only, one green accent, round pill buttons, big balance numbers, avatars for every roommate, toasts, loading skeletons and empty states. Every page was restyled. Wide tables became rows.
- **Touch (third commit):** receipt dragging was rebuilt with Pointer Events, because native HTML5 drag-and-drop does not work with a finger. Tapping names under an item stays as the main path. The commit also adds an install manifest, generated icons, iPhone home-screen tags, and no service worker, so a stale cache cannot break the demo.
- **Phone mode (fourth commit):** `npm run dev:phone` shares the dev server on the local network and prints the address. Docs were updated and the demo script now follows the bottom navigation.
- **App name:** "PayUp" lives in `src/config/app.js`. The page title, login screen, header, manifest, icons and doc titles follow it. Renaming is one edit plus `npm run icons`, and a test fails if the icons were not regenerated.
- **Tests:** 85 before, 92 after (5 for the icons and manifest, 1 for the phone address list, 1 for the rename helper).

### Why the web app was kept instead of a native rewrite

- The brief asked to keep React and Vite and not rewrite in React Native.
- The main demo plan is a browser on a laptop projector, which a native app cannot do without an emulator. A phone-shaped frame in the browser gives the same look on a projector and on a phone.
- A rewrite would have touched every screen and added a new toolchain with two days left, while the existing app was working and tested.
- What this gives up: no App Store install, no push notifications, and no offline use. Add to Home Screen gives a full-screen icon, but it still loads from the laptop.

### Problems found while building it, and how each was fixed

| # | How it was found | Problem | Fix |
|---|------------------|---------|-----|
| 1 | Observed (browser test) | Opening a bottom sheet moved the whole layout up by about 24px. Focusing the sheet scrolled the phone frame, because `overflow: hidden` can still be scrolled by script. | The sheet is focused with `preventScroll`, and the frame uses `overflow: clip`. A test checks the header does not move when a sheet opens. |
| 2 | Code review | Each avatar announced the person's name, and the text next to it said it again. | Avatars are decorative (`aria-hidden`). Buttons keep their text or `aria-label`. |
| 3 | Observed (browser test) | The known version 1 issue: the Emergency Fund recurring form showed Monthly and a default date even when Juan already had a weekly plan. | The form now starts from the current plan, and follows it after a contribution. A test checks amount, frequency and date against the stored plan. |
| 4 | Observed (touch test) | Grabbing an item near the bottom edge started auto-scroll straight away, so the screen moved under the finger. | Auto-scroll only starts after the finger has moved 8 pixels. |

Two things were found and not fixed:

- **Hot reload through the network address:** when the app is opened at the laptop's network address, Vite's hot-reload WebSocket fails with a 403 in this build environment's browser, while a direct handshake with `curl` succeeds. The cause was not found. It only affects live refresh while editing, and the app itself works. The README says so.
- **A page at the network address cannot call a backend on `localhost`:** the browser blocks it. A real phone uses the hosted Supabase address, so this does not apply there. The README says `VITE_SUPABASE_URL` must not be `localhost` for phone use.

### Checks run on this version

- **Navigation and layout (69 checks):** frame size and centering, all three **+** paths, the More menu, tap sizes, no sideways scroll on every route, and the tab bar staying fixed.
- **Full click-through, run twice (65 checks each):** once at 390×844 with touch and once at 1440×900. It covers every page and flow, the contrast of text on solid backgrounds, and the dashboard numbers against an independent calculation.
- **Dragging and install basics (23 checks):** real touch gestures sent through Chrome's remote protocol. They covered drag by grip, split between people, scrolling by swiping away from the grip, auto-scroll, the manifest and the icons.
- **`npm run dev:phone`:** reached through the machine's network address (not `localhost`). `/api` worked through Vite's proxy with a phone's `Origin` header, a missing token still got 401, and a phone-sized browser logged in and saved a typed expense (6300 cents). A busy port 5173 stops with a clear message.
- **Rename:** in a throwaway copy, changing only `APP_NAME` made the icon test fail with "run: npm run icons". After running it, the test passed, the icons used the new letter, and the README, `DEMO.md` and `SETUP_MAC.md` titles changed.
- The screenshots in `docs/screenshots` were retaken with this version. The expense screenshot shows the "Basic parser" badge because there is no Gemini key here.

### Still untested in version 2

- **Anything on a real phone.** Touch was emulated with Chrome's remote protocol, not a finger.
- **iPhone Safari** and **Android Chrome.** Only Chromium on a desktop was used.
- **Real calendar import.** The `.ics` file was only parsed by a Python library.
- **Add to Home Screen** on iPhone and Android, and the full-screen look afterwards.
- **The camera.** The file inputs ask for `image/*` and `capture`, but the code only accepts PNG, JPEG and WebP. Whether an iPhone hands over a JPEG instead of a HEIC photo was not checked.
- **Notches and toolbars.** The safe-area padding and `100dvh` are written in CSS but were never rendered with real insets or a real phone browser toolbar.
- **The Mac firewall steps,** and whether another phone can reach the laptop on a school or guest Wi-Fi.
- **Real Supabase and real Gemini**, as in version 1.
- The contrast check only covers text on solid backgrounds. Screen readers were not used. Only the structure was checked.
- This log entry is part of the last commit, so that commit is not in the table above.
