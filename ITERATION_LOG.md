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

## Iteration 2 (v3): what our group asked for, and what changed

Feedback came from the group's review of the v2 screens and the reference board (a Cash App style money tab, a dark finance app, poll cards, a poll result card, an options menu, and screenshots of problems in our own app). Each row is one request and what we did about it.

| Feedback from the group | What changed |
|-------------------------|--------------|
| "The names and the apartment look made up." | The roommates are now Juan, Anthony, Rania, Maaz and Abdullah, in "Comet Common Apartments, Unit 3301". The header shows the apartment and unit, and avatars use the same colors everywhere. `seed:reset` also cleans up the old Maya, Dev and Maple Street data. |
| "Words like Simulated make it feel fake." | Every "Simulated" label, fake-payment disclaimer and demo note was removed from the screens. Settle buttons just say **Settle**. The only demo wording left is the menu item "Switch roommate (demo)". |
| "The More menu is a mess. Profile, log out and features are all mixed." | **More** now lists only features. Your avatar opens a profile sheet with your name, **Switch roommate (demo)** (one tap), and **Log out**. |
| "Home needs too much scrolling." | Home was rebuilt as one short screen: your balance, who to pay (with **Settle**), the next two bills, the latest three expenses and a shopping count. The tab bar has five equal columns and a raised **+**. |
| "Adding an expense is scattered over several pages." | The green **+** is now the only way to add: **Type it**, **Scan receipt** or **Add manually**, each opening in a sheet. |
| "Expenses is one long list." | **Expenses** has an **Activity | Insights** toggle. Activity is grouped by day and says what each expense means for you ("you owe $14.03"). Tapping a row shows who paid and each person's share. Insights shows a donut by category and a "3% less than last month" chip. |
| "Receipt items are huge cards. Assigning takes forever." | Items are one-line rows with five tappable avatars (everyone by default). A sticky bar at the bottom shows each person's running total, and dragging a row onto a person gives that item to them alone. About one screen for the sample receipt. |
| "The shared pool is confusing and repeats what expenses do." | The pool was removed completely. The shopping list is a plain To buy list. A bought item gets an **Add as expense** button (price, who shares it) and then an **Expense added** tag. |
| "Bills show the full amount, not mine, and not who has paid." | Bills are poll-style cards: "Your share $600.00" big, "of $3,000.00" small, "3 of 5 paid" with avatars and check marks, a friendly "3 days left", a **Mark my share paid** button, and a green outline when you have paid. **Add to calendar** replaced "Download all (.ics)" and has a one-line explanation. |
| "What if an expense is wrong?" | **Dispute** on an expense opens an options menu (Not my purchase, Wrong amount, My share looks off, I already paid my share), an optional note, then a fair suggestion from Gemini or a built-in rule. Submitting saves it and tags the expense **Disputed**. |
| "Dates look like computer text, and deleting is scary." | Dates read Today, Yesterday, a weekday or "Dec 3", and bills read "3 days left" or "2 days overdue". Every delete (expense, shopping item, bill, poll, fund goal or plan) asks first in a small sheet. |
| "Receipt scans are slow." | Photos are shrunk in the browser (longest side 1600 pixels, JPEG at 0.8) before they are sent. |

### Commits for this iteration

| Commit | What it does |
|--------|--------------|
| Real names, household name, and avatar fix | Part 1: names, apartment, header, profile sheet, wording |
| Schema: unit, bill payment status, disputes | Part 2: new tables and columns, seed data |
| Sleek redesign of home, tab bar, and expenses | Part 3 |
| Compact receipt assignment with sticky totals | Part 4 |
| Shopping list without the shared pool | Part 5 |
| Bills show your share and who has paid | Part 6 |
| Dispute this expense with AI suggestion | Part 7 |
| Friendly dates, delete confirmations, photo resize | Part 8 |
| Polish: compact emergency fund, polls title, stacked confirm fix, fresh screenshots | Found during the final click-through |

## Iteration 2 (v3): decisions I made on my own

These were not in the request. I chose them so the work could continue without questions. Each is easy to change.

- **Bills no longer roll to the next month by themselves.** "Mark paid" used to move a recurring bill to its next due date. Now paying only marks your share, so "5 of 5 paid" stays visible until someone deletes or edits the bill.
- **Each person's bill share is an equal split of the bill** between the five roommates. Extra cents go to the first people in a fixed order, so the shares always add up.
- **The dispute suggestion is built from facts, then reworded.** The rule-based text always computes the numbers. Gemini is only asked to reword it and keep every amount, so it cannot invent figures. Everything is shown as a preview before it is saved. No chat threads, and an expense can be disputed again.
- **Who can delete an expense:** only the person who paid or created it. Polls: only the person who started it.
- **"Fund goal" delete** means clearing the goal (set back to $0). There is also **Delete plan** for the recurring contribution.
- **Dropping an item on a person gives it to that person only.** In v2 each drop added a person. Sharing an item is done by tapping avatars.
- **Receipt, bills, fund and shopping forms moved into sheets** to keep every page short. The Emergency fund page was rebuilt as a ring, two buttons and short lists to fit the "no more than about a screen and a half" rule.
- **Bought shopping items turn into a normal expense** with source "manual" (no special badge), category guessed from the name (household when unsure), paid by whoever checked it off.
- **The pool table stays in the database** (and its trigger) so old data is not destroyed, but nothing in the app uses it.
- **Photos are always re-saved as JPEG**, even PNGs, so the sample PNG also goes through the same resize path.
- **Receipt people appear alphabetically** (Abdullah, Anthony, Juan, Maaz, Rania) because the household list is sorted by name.
- **Nudging a roommate on a bill only shows a message.** Nothing is sent.
- **CLAUDE.md** was updated so the project rule no longer says to label things "Simulated".

### Checks run on this version

- 117 automated tests pass (`npm test`), and `npm run build` succeeds.
- Every part was clicked through in a real Chromium browser at 390x844 (with emulated touch, including a touch drag) and at 1440x900, against a stand-in Supabase server. That covered login, switching roommates, adding an expense by typing and manually, the receipt flow, add-as-expense, bills, the dispute flow with the AI fallback, polls, the emergency fund, delete confirmations, and friendly dates. No page needs more than about 1.5 screens on the seeded data, and no screen scrolls sideways.
- The final pass found and fixed: a delete confirmation hidden behind another sheet, a too-long Emergency fund page, and a Polls page still titled "Votes".
- The schema was run twice and against a v2 database on a throwaway local Postgres. Data was kept and the new tables behaved.

### Still untested in version 3

- **A real Supabase project and real Gemini**, as before. The dispute prompt and the new endpoint were tested with fake Gemini and Supabase servers only.
- **A real phone, iPhone Safari and Android Chrome.** Touch was emulated.
- **Real calendar import** of the `.ics` file, and **real camera photos** (HEIC from an iPhone may need a JPEG setting).
- **Large household sizes:** the layouts assume exactly five roommates.

## Version 3b: seed failed on a real v2 database (fixed)

**What happened.** `npm run seed:reset` on a Supabase project upgraded from v2 failed with `null value in column "bought" of relation "shopping_items" violates not-null constraint`.

**Real cause.** Not a missing default. When the seed sent several shopping rows in one request and only one row had `bought`, Supabase's API (PostgREST) filled `bought` with NULL for the other rows instead of using the column default. My stand-in test server used defaults, so it never showed this.

**Fix.**
- `scripts/seed.js` now builds every row with one helper per table that sets every column explicitly (ids, timestamps, `bought`, the old `paid_from_pool`, and so on). A column can no longer be left out.
- `supabase/schema.sql` has an upgrade block at the end: it re-applies every column default, relaxes the old NOT NULL `paid_from_pool` pool column, and adds `unit` and `expense_id` if missing. Safe to run any number of times.
- `tests/schema.test.js` fails if a future column default is added without its upgrade line.

**How it was tested.** A real local Postgres, a small server that copies PostgREST's insert rule (missing key becomes NULL), a v2 database built from the v2 schema in git with realistic v2 data (old roommates, pool money, a pool purchase), then the v3 schema twice, then the real seed. The old seed reproduced the exact error. The new seed passed on: the upgraded v2 database, a fresh v3 database, and a worst case where every v2 column default had been removed. `npm run doctor` passed on all three, and the app's own writes (shopping, expenses, bills, bill payments, disputes, polls, votes, fund) also passed on them.
