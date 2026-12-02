# PayUp

An AI-assisted roommate expense manager for a household of 5 fictional roommates. Built as a class prototype for BUAN 3301.

It is a **phone-first web app**. On a phone it fills the screen. On a laptop (for example on a projector) it sits inside a centered phone-shaped frame, so it looks the same everywhere. It is still a normal React and Vite website: nothing to install on a phone.

**Everything is fictional.** All people, receipts and amounts are made up. Payments and the emergency fund are **simulated**: no real money moves, and no real payment service is connected.

## What it does

1. **Expenses and balances.** Add expenses, see who owes whom, and settle up with a simulated payment.
2. **Natural-language entry.** Type "I paid $63 at Kroger, split between me, Anthony, and Rania" and the app fills in the amount, payer, category and people.
3. **Receipts.** Upload a receipt, then drag each item to the people who got it. Tax and tip are shared in proportion.
4. **Shopping list.** A shared "To buy" list. Check items off when bought, then tap **Add as expense** to split the cost. (Design decision: we considered a shared money pool and removed it because it duplicated what expenses already do.)
5. **Reminders.** Bill due dates with overdue warnings, plus `.ics` files for Apple or Google Calendar.
6. **Voting.** Roommates vote on household problems. A poll closes when more than half the household agrees.
7. **Emergency fund.** A goal, recurring contributions per person, and a progress bar.

Left out on purpose: autopay, utility usage warnings, and move-out settlement.

## Using the app

The bottom tab bar has **Home**, **Expenses**, a big green **+**, **Shopping**, and **More**.

- **+** opens a sheet with three ways to add an expense: **Type it** (a sentence), **Scan receipt**, or **Add manually**.
- **More** holds your name and household, **Bills and Reminders**, **Votes**, **Emergency Fund**, **Receipts**, and **Log out**.
- On a receipt, tap names under each item to share it, or drag an item's grip (the dots) onto a person. Both work with a mouse and with a finger.

Screenshots of every page are in `docs/screenshots/`. How the build went, and what is still untested, is in `ITERATION_LOG.md`.

## How the AI works

The AI parts are natural-language entry, receipt reading, and the poll suggestion. Each one has a plain, no-AI path that works on its own, and the screen shows a badge saying which path ran ("AI" or "Basic parser: AI unavailable").

- The browser never sees the Gemini key. It calls a small local server (`/server`), which checks the Supabase login token and then calls Google Gemini.
- The server tries `GEMINI_MODEL`, then `GEMINI_MODEL_FALLBACK` once, then gives up so the basic path can take over.
- AI answers are always shown as a preview that you confirm before anything is saved.
- Without a Gemini key, everything still works. Receipts use "Load sample receipt data" or manual entry.

## Stack

React + Vite, Supabase (Postgres and email/password login), Express, Google Gemini free tier. JavaScript only. Money is stored as whole cents.

## Setup

You need Node.js **22 or newer** (the Supabase and Gemini libraries require it). On a Mac with nothing installed, follow `SETUP_MAC.md` instead.

```bash
npm install
cp .env.example .env
```

1. **Supabase.** Follow `supabase/README.md` to create a free project and copy the URL, the publishable key and the secret key into `.env`. Both the new key style (`sb_publishable_...`, `sb_secret_...`) and the old one (anon, service_role) work.
2. **Gemini (optional but recommended).** Create a free key in Google AI Studio and put it in `.env` as `GEMINI_API_KEY`.
3. **Check your settings.** This prints one PASS or FAIL line per check, with a fix for each FAIL. It never prints your keys.

```bash
npm run doctor
```

Add `-- --receipt` to also send the sample receipt to Gemini and print what it read:

```bash
npm run doctor -- --receipt
```

4. **Create the tables and demo data.**

```bash
npm run db:setup
npm run seed
```

If `SUPABASE_DB_URL` is empty, `db:setup` tells you to paste `supabase/schema.sql` into the Supabase SQL editor instead.

5. **Start the app.**

```bash
npm run dev
```

Open http://localhost:5173. Click one of the roommate buttons to log in.

## Environment variables

| Name | Used by | Notes |
|------|---------|-------|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | browser and server | `VITE_SUPABASE_ANON_KEY` holds the **publishable** key (or the old anon key). Safe for the browser. |
| `SUPABASE_SERVICE_ROLE_KEY` | seed script and doctor | Holds the **secret** key (or the old service_role key). Never put it in frontend code. |
| `SUPABASE_DB_URL` | `db:setup` (optional) | Postgres connection string. |
| `GEMINI_API_KEY` | server only | Free key from Google AI Studio. |
| `GEMINI_MODEL`, `GEMINI_MODEL_FALLBACK` | server only | Two different free Gemini models. |
| `AI_DISABLED` | server only | `true` skips Gemini on purpose, to rehearse the fallback. |
| `DEMO_PASSWORD` | seed script and demo login | Password for the 5 fictional users. |
| `VITE_DEMO_MODE` | browser | `true` shows one-click login buttons. |

`.env` is never committed. In demo mode the fictional demo password is built into the frontend so the one-click buttons work. Set `VITE_DEMO_MODE=false` for anything other than a local demo.

## Commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Starts the web app and the API server together. |
| `npm run dev:phone` | Same as `dev`, but also reachable from a phone on the same Wi-Fi. Prints the address to open. |
| `npm run doctor` | Checks `.env`, Supabase, the tables, the demo users and Gemini. |
| `npm run icons` | Regenerates the app icons, favicon and install manifest from the app name. |
| `npm test` | Runs the unit and server tests (no keys or network needed). |
| `npm run build` | Builds the frontend. |
| `npm run db:setup` | Applies `supabase/schema.sql`. |
| `npm run seed` | Creates the 5 demo users and starter data. |
| `npm run seed:reset` | Wipes the household's data and reseeds it. Run this before presenting. |

## Run on a real phone

Use this to show the app on an actual phone. The laptop with the phone-shaped frame is the main plan, and a real phone is a bonus.

1. Put the phone on the **same Wi-Fi** as the laptop. Some school and guest networks stop devices from talking to each other. If the page will not load, join both the laptop and the phone to the phone's hotspot instead.
2. Stop `npm run dev` if it is running, then start:

```bash
npm run dev:phone
```

3. Terminal prints the address to open, like `On your phone (same Wi-Fi as this computer), open: http://192.168.1.42:5173`. To find it yourself on a Mac, open **System Settings**, **Wi-Fi**, **Details**, and read the IP address, then add `:5173` to the end.
4. The first time, your Mac may ask **Do you want the application "node" to accept incoming network connections?** Click **Allow**. If you clicked Deny by mistake, open **System Settings**, **Network**, **Firewall**, **Options**, find **node**, and set it to allow incoming connections (menu names differ a little between macOS versions).
5. Open the address in Safari (iPhone) or Chrome (Android), then tap a roommate chip to log in.
6. **Add to Home Screen** for a full-screen app icon:
   - **iPhone (Safari):** tap the Share button, then **Add to Home Screen**, then **Add**.
   - **Android (Chrome):** tap the three-dot menu, then **Add to Home screen** or **Install app**.

Good to know:
- The laptop must stay on, awake, and running `npm run dev:phone`. The home-screen icon loads the app from the laptop, so it does not work offline. That is on purpose: there is no service worker, so an old cached copy can never break a demo.
- The phone only talks to the laptop. The laptop forwards `/api` calls to the local server, so the Gemini key never leaves the laptop. `VITE_SUPABASE_URL` in `.env` must be your hosted project address (starts with `https://`), not `localhost`.
- Live reload while editing code may not connect on the phone. Refresh the page by hand to see changes. The app itself is not affected.
- These steps were written without a real phone to try them on, so run through them once before the demo.

## Renaming the app

The name lives in one place, `src/config/app.js`:

1. Change `APP_NAME` (and `APP_TAGLINE` if you like).
2. Run `npm run icons`.
3. Restart `npm run dev`.

The page title, login screen, header, install manifest and icons all follow. `npm run icons` also swaps the old name for the new one in this README, `DEMO.md`, `SETUP_MAC.md` and `TEST_CASES.md`. A test (`npm test`) fails if the icons were not regenerated after a rename.

## Before presenting

1. Open your Supabase project and make sure it is not paused (free projects pause after about a week of inactivity).
2. Run `npm run seed:reset`.
3. Run `npm run doctor`.
4. Run `npm run dev`, log in once, and try each page.
5. If you will also show a real phone, try `npm run dev:phone` once (see "Run on a real phone").
6. Follow the checklist and script in `DEMO.md`.

## Testing

`npm test` covers the money math, balances, settle-up, the basic parser, receipts, bills, the calendar file, voting, the fund, and the API server (using fake Supabase and Gemini servers). The manual checklist is in `TEST_CASES.md`.

## Troubleshooting

- **"Supabase is not set up yet" on the login page.** `.env` is missing, still has placeholder values, or has the wrong key in the wrong line. The message says which. Run `npm run doctor`, and restart `npm run dev` after editing `.env`.
- **Badge says "Basic parser: AI unavailable".** The Gemini key is missing, the free quota is used up, or the model name is wrong. The app still works.
- **Login fails for a demo user.** Run `npm run seed` again, and make sure `DEMO_PASSWORD` has not changed since the last seed.
- **Everything shows an error right after a break.** Your free Supabase project may be paused. Restore it from the dashboard.
