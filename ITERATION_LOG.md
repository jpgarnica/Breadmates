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

- On the Emergency Fund page, the "Your recurring contribution" form starts at Monthly and a default date even when you already have a plan, instead of showing your current plan (visible in `docs/screenshots/08-emergency-fund.png`).
- On Receipts, the drop-zone highlight in `docs/screenshots/04-receipts-drag-and-drop.png` was produced by firing the same drag event the page listens for. A manual mouse drag in the headless browser did not trigger it, although dropping an item by mouse did assign it.
