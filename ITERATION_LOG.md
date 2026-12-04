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
- The "AI" badge screenshot. No Gemini key exists here, so an earlier screenshot shows the "Basic parser: AI unavailable" badge.

## Known issues, not fixed

- (Fixed in version 2, see below.) On the Emergency Fund page, the "Your recurring contribution" form starts at Monthly and a default date even when you already have a plan, instead of showing your current plan (visible in the older screenshots (removed in round 2)).
- (Replaced in version 2, see below: dragging now uses Pointer Events and the screenshot shows a real touch drag.) On Receipts, the drop-zone highlight in the older screenshots (removed in round 2) was produced by firing the same drag event the page listens for. A manual mouse drag in the headless browser did not trigger it, although dropping an item by mouse did assign it.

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
- **App name:** "Breadmates" lives in `src/config/app.js`. The page title, login screen, header, manifest, icons and doc titles follow it. Renaming is one edit plus `npm run icons`, and a test fails if the icons were not regenerated.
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
- The screenshots in the older screenshots (removed in round 2) were retaken with this version. The expense screenshot shows the "Basic parser" badge because there is no Gemini key here.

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
| "The names and the apartment look made up." | The roommates are now Juan, Anthony, Rania, Maaz and Abdullah, in "Comet Apartments, Unit 3301". The header shows the apartment and unit, and avatars use the same colors everywhere. `seed:reset` also cleans up the old Maya, Dev and Maple Street data. |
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


## Version 4: restyle to the approved V2 mockups

The app was restyled to match the mockups in `design/` (Home, Expenses with Activity, Bills and Insights, Add, Receipt, Shopping, More). Screenshots of the screens are now in `docs/screens-v2-r2/` (see round 2).

**What changed (look and layout):** Plus Jakarta Sans, a floating dark tab bar, the dark-green hero cards, soft grey cards, avatar gradients per roommate, a fixed header with a frosted fade on Expenses, and a centered column (360 to 430 px wide) in place of the phone-shaped frame on desktop.

**Behavior changes that were asked for:**
- Home number = what you owe minus what you are owed plus your share of every overdue bill you have not paid (`src/lib/home.js`, tested). It flips to "You're owed", or "All settled".
- Receipts: drag an item onto a person (or tap, then tap), long-press a person for "didn't go", unclaimed items go to the people who went, 8.25% tax (or the receipt's own amount) split in proportion, no tip, the payer absorbs leftover cents (`src/lib/receiptSplit.js`, tested).
- Shopping: only the person who bought an item sees "Add as expense".
- Smart add switch (More) turns the AI call off for typed expenses and uses the basic parser.
- Seed: Electric is 1 day overdue and unpaid by Juan, Rent is due in 4 days and paid by Juan, Internet is due in 9 days. Also added a few expenses from two months back so "vs last month" has real numbers.

**Not changed:** data models, Supabase queries, RLS, auth, the Express and Gemini server, and the basic parsers.

### DECISIONS

- Polls and the Emergency fund are not in the mockups. They stay reachable from a "More" card on the More screen, and keep their v3 look inside the new frame.
- "Switch roommate (demo)" moved to that same card on More (the only demo wording in the app).
- Bill options (add to calendar, delete) open when you tap a bill's name. The mockup has no menu for them.
- Shopping "For" (Everyone or Pick people) has no database column, so it is remembered in this browser only.
- Hold a shopping tile to delete it (with a confirmation). The mockup has no delete button.
- Insights shows the last full month by default. Category colors follow the design. "Eating out" is the dining category and "Fun" is the "other" category. Rent had no color, so it uses gold.
- The calendar shows the current month, with leading days from the month before so an overdue bill from the last days of the month appears.
- Settle up asks for confirmation first, then records one payment to each person you owe.
- Remind and the bell show a message only. Nothing is sent.
- The sliders button on Expenses does nothing, as the brief allowed.
- Reminders switch is stored on this device and does not send anything yet.
- A receipt's printed total and tip are no longer used (no tip, tax is added at save), so the "printed total does not match" warning was removed. The sample receipt now saves as $72.80.
- Household name is shown as "Comet Apartments" next to the unit. The roommate's full name is not stored, so More shows the first name.

### Checks run

- 131 automated tests pass, including the new Home, bill, receipt split, calendar and date tests, and `npm run build` succeeds.
- Every screen was clicked through in Chromium at 390x844, 360x740 and 430x932 against a stand-in Supabase server: no sideways scroll, nothing under the tab bar, no "Simulated" or demo wording except "Switch roommate (demo)", dispute, bills, add flows, shopping, receipt drag, polls, fund, switch roommate and sign out.
- Not tested: a real Supabase project, real Gemini, a real phone, and the Google Fonts download on a slow network (the fallback font is the system font).


## Version 4, round 2: Breadmates

**Renamed** the app to Breadmates (title, favicon letter S, manifest, login, README, docs, tests). Storage keys, env names, routes, table names and file names are unchanged.

**Data rules** (also in the README): bills never create "you owe" amounts, a bill shows in Activity only when all five have paid, expenses older than 4 days read "Settled up" (the seed settles them with real payment rows computed by `pairBalances`), and Activity, the summary tiles and Insights all use one shared list of rows (`src/lib/activity.js`).

**Seed** (`scripts/seedPlan.js`, a pure module that the tests also use): the five recent expenses, two older settled expenses, three extra uniquely named expenses in the two months before, Rent, Utilities and Internet in progress, six fully paid history bills, Paper towels linked to its Shopping chip, and two open polls. The household is "Comet Apartments".

**Screens:** bell with a red "!" badge and an Alerts sheet derived live from the bills, new Activity row types, Utilities bolt icon (utilities and internet are separate categories), Insights from the shared rows with a measured donut amount and no "Biggest", compact Polls, and the Salsa Verde sample receipt (the sample image was redrawn too).

### DECISIONS

- Bills have no category column, so a bill's category comes from its name (Rent, Utilities, Internet). No schema change was needed.
- Only the latest bill of each name is shown on the Bills tab and in the calendar. Older ones are history and appear in Activity once fully paid.
- A fully paid bill whose due date has passed shows "Paid" instead of "1 day overdue" on its card.
- "Older than 4 days" means 5 or more whole days. An expense exactly 4 days old still counts as recent.
- Seed amounts: the payer carries the rounding, so others owe the rounded share ($23.75, $4.78) and the payer carries the rest ($23.76, $4.77).
- Extra seed expenses: Target run and Luigi’s dinner (last month), Whole Foods run (two months ago). All are settled by the seed payments.
- Insights arrows stop at the first and last month that have any row. The default stays the last full month.
- Long bill row titles such as "November Utilities paid" are cut with an ellipsis next to the amount column on a 390px screen, as the row rules ask.
- The old round 1 screenshots, the compare images and the v3 screenshots were removed because they showed the old name and the old sample receipt.
- The household name in the code is now "Comet Apartments". `seed:reset` also clears an old "Comet Common Apartments" household.

### Checks run

- 144 automated tests pass (including 13 new round 2 tests) and `npm run build` succeeds.
- Browser test at 390x844, 360x740 and 430x932: bell badge and Alerts sheet, marking Utilities paid updates Home, Bills, Activity and the badge without a reload, row notes and colors, Insights, Polls, and the Salsa Verde receipt with Maaz and Rania marked as not going.
- Not tested: a real Supabase project, real Gemini, a real phone.


## Round 3

Thirteen fixes. The app is now called Breadmates.

### Fix 1: demo clock (today is Monday November 30, 2026)

- New module `src/lib/demoClock.js`: `demoToday()` (local noon on the demo day) and `DEMO_TODAY_ISO = "2026-11-30"`, plus `demoStamp()` (the demo date with the real time of day, used to date new records). `VITE_DEMO_TODAY=YYYY-MM-DD` overrides the date, `VITE_DEMO_TODAY=real` uses the real clock. The default is 2026-11-30. `VITE_DEMO_TODAY=2026-11-30` is in `.env.example` only.
- Files changed: `src/lib/demoClock.js` (new), `src/lib/dates.js`, `src/lib/bills.js`, `src/lib/ics.js`, `src/lib/activity.js`, `src/lib/data.js` (every insert now sets `created_at` or `paid_at` from the demo clock: expenses, payments, shopping items, bills, polls, votes, fund contributions, disputes, bill payments, messages), `src/pages/Expenses.jsx`, `src/pages/Dashboard.jsx`, `src/components/InsightsView.jsx`, `src/components/BillsView.jsx`, `src/components/AddExpenseSheets.jsx`, `scripts/seedPlan.js`, `scripts/seed.js`, `.env.example`. A search of `src/` and `scripts/` finds no other `new Date()` or `Date.now()`.
- Insights opens on November, the arrows go back to October and September, and the forward arrow is disabled on November. The calendar shows December (Rent Dec 4 and Internet Dec 9 are due there) with the Nov 30 "today" ring and the red Nov 29 Utilities marker while it is unpaid.
- Seed date table (D0 = Nov 30):

| Row | Date | Offset |
|-----|------|--------|
| Pizza night | Nov 30 | D0 |
| Movie night snacks | Nov 29 | D1 |
| Kroger groceries | Nov 29 | D1 |
| HEB weekly groceries | Nov 28 | D2 |
| Paper towels and dish soap | Nov 27 | D3 |
| Costco run | Nov 21 | D9 |
| Trader Joe’s groceries | Nov 16 | D14 |
| Target run, Luigi’s dinner, Whole Foods run | Oct 12, Oct 19, Oct 8 | last month |
| Utilities (due) | Nov 29 | D-1, 4 of 5 paid, Juan unpaid |
| Rent (due) | Dec 4 | D+4, 3 of 5 paid, Juan paid |
| Internet (due) | Dec 9 | D+9, 2 of 5 paid |
| Bill history | Oct 1 and Sep 1 (Rent, Utilities), Oct 10 and Sep 10 (Internet) | all 5 paid |
| Settlement payments | Nov 26 | 4 days before the older expenses' cut off |

### Fix 2: back arrow loop on Scan receipt

The steps of the flow (start, preview of a picked photo, assigning items) live in the browser history. Going forward adds an entry and "<" goes back exactly one, so "<" and the browser Back button always agree. The first step leaves the flow: back to where the person came from, or Home if the page was opened directly. The Add page opens Scan receipt with `replace`, so "<" from the first step lands on Home. The same loop check was run on the Add page (X returns Home), the Start a poll form (an inline toggle, no history), and the new Shopping add step (a sheet held in state).

### Fix 3: rename to Breadmates and add the logo

- `APP_NAME` is Breadmates. Replaced in: `src/config/app.js`, `public/manifest.webmanifest`, `index.html` (title comes from it), `README.md`, `DEMO.md`, `SETUP_MAC.md`, `TEST_CASES.md`, `ITERATION_LOG.md`, `package.json` (name), `tests/pwa.test.js`, and the `design/*.html` titles. Folders, env names, storage keys and the zip name were not renamed.
- Logo files copied exactly from the zip: `public/logo.svg` (from `breadmates_icon.svg`), `public/favicon.svg`, `public/breadmates_icon_192.png`, `public/breadmates_icon_512.png`, `public/breadmates_favicon_32.png`. The install icons (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) are the same logo. `index.html` references `favicon.svg` with the 32px PNG as the fallback.
- A 28px brand row (logo and "Breadmates", Plus Jakarta Sans 800, 20px, #0F1F17) sits above "Hi, Juan" on Home only. The login screen uses the logo too.
- `npm run icons` no longer draws a letter icon (it would have replaced the logo). It only refreshes the manifest and the docs.

### Fix 4: More tab order

Profile card, Roommates (with Edit roommates), Settings (Reminders, Smart add), Extras (Polls, Emergency fund, Switch roommate (demo)), then Sign out as its own last row. Nothing was removed or added.

### Fix 5: soft green page background

`--page-bg` (`linear-gradient(180deg, #D4E8DA 0%, #E6F0E8 35%, #F1F6F2 100%)`) in `src/styles/tokens.css`, applied once to the app shell with a fixed attachment, so it fills the screen under the tab bar and does not move when scrolling. One shared card style (`--card-bg` white and `--card-shadow`) replaced the grey card fill everywhere. `theme-color` is `#D4E8DA`.

### Fix 6: Home is never empty

Order: brand row, greeting, hero, overdue card (only when overdue), who you owe, then COMING UP (the next two bills not yet paid by everyone, with the Mark my share paid action or "You paid"), RECENT (3 expenses with "See all") and a Shopping list row. "Owed to you" no longer shows a minus sign. At 390x844 there is no gap taller than 40px above the tab bar in either state.

### Fix 7: shopping seed and cards

To buy: Dish soap (Rania, everyone), Toilet paper (Maaz, everyone), Protein powder (Anthony, for Anthony), Baby oil (Maaz, for Maaz and Abdullah). Coffee filters is gone. Bought stays: Dish sponges (Juan) and Paper towels (Rania, with its expense). Cards show "for ___" and small avatars instead of "added by", with no Everyone pill. Who an item is for is stored in a new column `shopping_items.for_user_ids` (the "added by" data is kept).

### Fix 8: add-an-item flow

The For row is gone. Type a name and tap + (or Enter): a bottom sheet asks "Who is it for?" with the five pictures (yours is always on), a live label, **Add to list** and Cancel or "<". The new item appears first in To buy.

### Fix 9: buying updates who owes who

Tapping the circle opens "Mark bought" (who bought it, how much, a live preview such as "Maaz owes you $2.00"). Mark bought creates a normal expense through the same `addExpense` path and the same balance function as every other expense, split equally between the item's people, dated on the demo day, marked "From shopping list". The Bought row shows "Expense added" (tap to open it). The old Add as expense button and the un-buy tap are gone.

### Fix 10: bill-paid rows

Each is its own green card (#E3F2E8, border #BFE2CB) with a green check circle, "Utilities paid" as the title, "Paid by everyone" under it, the dark amount, and "November bill paid" (the due-date month) under the amount. The BILL PAID pill was dropped, as the brief allowed, because the text under the amount says the same thing.

### Fix 11: no buttons that do nothing

Removed: the sliders button on Expenses. Connected: Remind on Home now sends each person who owes you a short message (it only showed a toast before); the Reminders switch on More now controls the red badge on the bell (it was stored but did nothing). Kept as they are: Edit roommates shows an information message (it was listed in Fix 4), the Insights arrows, segment tabs, Show earlier and See all. An automatic check of every button, link and tappable row on Home, Expenses (three tabs), Add, Scan receipt, Shopping, More, Messages, Polls and the Fund page confirmed each has a handler.

### Fix 12: direct messages

New table `messages` with row level security (read only your own, send only as yourself to someone in your household, only the recipient can mark read and only `read_at` can change, nobody can delete). Home has a chat button with a green dot, a Messages list and a thread screen. The lists refresh every 10 seconds. Seed: Rania to Juan (Nov 29, unread) and Juan to Maaz (Nov 28, read). `seed:reset` also clears old messages, because messages belong to people, not to the household.

### Fix 13: tab bar

Dark green gradient `#20392B` to `#162B1F` with a green shadow. Active tab, inactive icons and the + button are unchanged.

### DECISIONS

- **Netting.** Home nets each pair of roommates with one balance function (the existing rule, kept). Juan buying Water for $4.00 for Juan and Maaz makes Maaz owe Juan $2.00, but Juan already owes Maaz $18.68 from Kroger, so "You owe" drops by $2.00 and "Owed to you" stays $16.25 (the big number drops by $2.00 either way). When nobody owes the buyer already, "Owed to you" rises by the full amount (tested with Abdullah).
- **Bill row title.** Fix 10 changes the title to "Utilities paid" with "November bill paid" under the amount. Fix 1 mentioned "November Utilities paid". Fix 10 is the later and more specific one, so it wins.
- **History months.** Bill history is for October and September (the two months before the demo month), not October and November.
- **Dish sponges** keeps no expense in the seed, so it shows no "Expense added" label. The brief said both bought items already have expenses, but adding one would change the seed totals ($57.96 and $30.96).
- **Shopping source.** The "From shopping list" note is the expense's `source` value, shown as a small badge, because expenses have no note column.
- **Category.** A shopping purchase is Household unless the name is a known food or meal. It is never Rent or Utilities, so "Water" is Household.
- **Hide the tab bar** on the Messages screens, so the message box sits at the bottom of the screen.
- **Sheet history.** The Shopping add and Mark bought steps are sheets held in state, with no history entry, as the brief asked. The browser Back button leaves Shopping from them, while "<" and Cancel close the sheet.
- **Messages sent by Remind** read "Friendly reminder: you owe me $X."

### Checks run

- 157 automated tests pass (new: `tests/round3.test.js`, plus updated round 2, pwa and doctor tests) and `npm run build` succeeds.
- Row level security for messages was run on a real local Postgres: sending as yourself works, sending as someone else or outside the household is refused, empty and 501 character messages are refused, a third person sees nothing, the recipient can mark read but not edit, and nobody can delete.
- The schema was applied twice on a database built from the v2 schema, then the real seed ran against it twice (messages stayed at 2), then `npm run doctor` passed.
- A browser run at 390x844 (touch), 360, 430, 768 and 1280 wide: no sideways scroll, the column is centered and at most 430px wide, and every flow above worked.
- Not tested: a real Supabase project, real Gemini, a real phone, and the keyboard covering the message box on a real iPhone (the page asks the browser to resize its view, which is the standard fix).

## Round 4

Polish pass on Breadmates (v5 to v6). No database change was needed: every column used already exists in `supabase/schema.sql` (the bill paid time is the existing `bill_payments.paid_at`).

### FIX 0: one source of truth

- **One shared store** (`src/lib/store.js`, mounted by `HouseholdSync` in `src/lib/household.jsx`). Home, Expenses (Activity, Bills, Insights), Shopping, the bell and the Settle up sheet all read from it with `useHousehold()`. No screen fetches its own copy any more.
- **Optimistic writes**: every action (add expense, scan receipt, buy from the shopping list, mark a bill share paid, settle, add or delete a bill, add or delete a shopping item, delete an expense) goes through `store.write()`. The screen changes first, the database is written, then the store fetches again to confirm. If the save fails the screen goes back and the error shows. New rows get their ids on the device (`src/lib/uuid.js`) so the optimistic row and the saved row are the same row.
- A fetch that started before a save finished is thrown away and run again, so a slow poll can never undo a newer change.
- **Other roommates**: the store polls every 10 seconds and also refetches when the tab regains focus or becomes visible.
- **One derivation** (`derive()` in `src/lib/ledger.js`) gives every screen its numbers. The pairwise nets come from the one existing balance function (`pairBalances` in `src/lib/home.js`). "You owe" = the sum of the people I owe, "Owed to you" = the sum of the people who owe me, the hero = You owe minus Owed to you. Home people rows and the Settle up rows are the same list (`derive().people`).
- **Hero label**: "You owe" when I owe more, "You're owed" when I am owed more, with the net amount.
- **Rounding**: manual, shopping, bill and receipt splits all give the extra cent to the first person in sorted id order.
- **Test**: `tests/round4.test.js` runs the six actions (mark Utilities paid, add an expense split 3 ways, buy a shopping item for two people, save a scanned receipt, settle with one person, settle all) and after every step compares hero numbers, people rows, Settle up rows and totals, Activity rows, bill shares and the Expenses tiles with an independent recomputation from the raw rows.

#### Mismatches found

1. The hero big number added the overdue bill share on top of the net (it showed $57.96 while You owe minus Owed to you is $30.96). Now the hero is You owe minus Owed to you. The overdue share only feeds the red bill card.
2. The Bills tab, the red overdue card and Insights rounded shares to whole dollars while Home "Coming up" showed cents (a $142.18 bill share of $28.44 read "$28"). Everything shows exact cents now.
3. "Spent in November" was rounded to whole dollars while "Your share" showed cents. Both show cents.
4. After settling with someone, the expense rows that involved them still said "you owe $X" or "you're owed $X". Row notes now come from the same pair balances, so those rows say "Settled".
5. Receipt splits gave leftover cents to the payer, every other split gave them to the first sorted id. Now one rule.
6. Home, Expenses, the bell and Shopping each fetched their own copy of the data, so a change on one screen showed on the others only after a reload event. Now one store.
7. A bill that was marked paid appeared on its due date. Now on the day it was paid (Fix 4).

The seed keeps its own "payer absorbs the remainder" rule. The seed numbers are fixed (Juan owes $47.21, is owed $16.25), and changing the rule would change them.

### The other fixes

- **Fix 1**: shared background is `linear-gradient(180deg, #C4E0CD 0%, #D9EBDF 35%, #EBF3EE 100%)` (`--page-bg` in `tokens.css`). Nothing else changed color.
- **Fix 2**: the Home brand row is just "Breadmates" (Plus Jakarta Sans 800, 28px, #0F1F17, letter spacing -0.02em). `index.html` uses `/favicon.svg?v=2`, the 32px png and the apple-touch-icon, each with `?v=2`. Title is Breadmates.
- **Fix 3**: Overdue stat removed from the hero, red overdue card kept, top 2 people rows plus See all, Coming up shows only bills I have not paid (max 2, no "You paid" block), Shopping row removed from Home, Recent shows 2 items.
- **Fix 4**: a fully paid bill is dated by its latest `paid_at` (demo clock today), not its due date. The month it belongs to is still its due month.
- **Fix 5**: settled expense rows say "Settled" and are greyed like "Not in it". Settling with someone adds one white greyed row per person ("Maaz", "You paid" or "Paid you", amount, "Settled"). These rows count as Recent on Home. The green "Utilities paid" card is unchanged.
- **Fix 6**: new Settle up sheet (`SettleSheet.jsx`, logic in `src/lib/settle.js`) and an original wallet style confirm with a Face ID style scan (about 1.2 seconds), a green check and "Paid" (held 1 second). It records through the same payment code, so the balances recompute from the one balance function. The old red "Settle up?" confirm is gone.
- **Fix 7**: Shopping layout C (rows in one 20px container), bigger avatars (34px, or 28px for 4 to 5 people), Title Case names (seed, add bar, add sheet and the data layer), "Recently Bought", no "Expense added" label, and "Add to expenses" on the buy sheet.
  - **Focus bug cause**: `Sheet.jsx` ran its focus effect with `onClose` as a dependency. Every parent render made a new `onClose`, so the effect re-ran and pulled focus to the sheet panel after every keystroke. Now `onClose` is kept in a ref and the effect only runs when the sheet opens or closes. This also fixes the same problem in every other sheet.
- **Fix 8**: Polls and Emergency fund are two tiles under the profile card. No Extras header. "Switch roommate (demo)" stays in its own card above Sign out.
- **Fix 9**: Owe / All / Owed control under the two summary cards on Activity.
- **Fix 10**: the drag cleans up on pointerup, pointercancel, lostpointercapture, window blur and the tab being hidden, ignores a second pointerdown while one drag is active (a drag that has been silent for 3 seconds counts as lost), and `touch-action: none` is on the handle. Tap an item, then tap a person works too, and tapping the avatar chip removes the assignment. People with no items are greyed (opacity .4, grayscale) and ungrey with a transition. The Receipt pill is gone from Recent and Activity.

### Decisions I made

- Seed settlement payments are dated 5 days ago (were 4) so they sit behind "Show earlier" instead of filling the top of Activity with "Settled" cards. The seed's Pizza night is dated one minute after midnight, so anything done today always sorts above it.
- An expense also reads "Settled" when the balance with the person it involves is already cleared (not only when it is older than 4 days). A "you owe" row would otherwise contradict Home after paying that person.
- Settle up starts with nothing selected, as the brief describes the empty state.
- Rows between two other roommates show "Paid Rania" style subtitles on All only.
- The theme color stays #D4E8DA (the brief says to change no other color).

### By-hand checks (Playwright, phone size 390px, plus 360, 430, 768, 1280)

1. Home shows no logo icon and a 28px Breadmates word: yes.
2. Hero has no Overdue stat: yes (two columns, You owe $47.21 and Owed to you $16.25).
3. Marking Utilities paid shows it under Today in Activity and not under Yesterday: yes.
4. Settle with Maaz end to end: Settle up sheet, Pay Maaz $18.68, scan, check, Maaz row gone from Home at once, "Maaz / You paid / Settled" in Activity and in Recent: yes.
5. Shopping rows look like layout C (radius 20, hairlines, 24px circles, 34px and 28px avatars): yes.
6. Typing 12.50 into the price field without clicking again: yes, the value is 12.50 and focus stays.
7. More tiles show under the profile card (two columns, 118px, gap 12): yes.
8. Owe / All / Owed filter: yes.
9. Scan drag works (including a blur mid drag and a pointercancel) and the tap fallback works: yes.
10. Unused avatars are greyed and ungrey when an item is assigned: yes.
11. Another roommate's purchase shows on an open Home within 10 seconds with no refresh: yes.
12. No sideways scroll and no console errors at 360, 430, 768 and 1280, and the Settle up sheet fits: yes.

Not verified: a real Supabase project, real Gemini, a real phone (touch drag and Face ID style animation on a real device), and real Face ID (the confirm is an original look, it does not call any device API).

### Checks

- `npm test`: 165 tests pass (all earlier tests, with the rules that changed on purpose updated, plus `tests/round4.test.js`).
- `npm run build`: passes.
- Screenshots: `docs/screens-v2-r4/`.
