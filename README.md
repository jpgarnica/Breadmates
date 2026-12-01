# RoomSplit

An AI-assisted roommate expense manager for a household of 5 fictional roommates. Built as a class prototype for BUAN 3301 and demoed on one laptop at `localhost`.

**Everything is fictional.** All people, receipts and amounts are made up. Payments, the shared pool and the emergency fund are **simulated**: no real money moves, and no real payment service is connected.

## What it does

1. **Expenses and balances.** Add expenses, see who owes whom, and settle up with a simulated payment.
2. **Natural-language entry.** Type "I paid $63 at Kroger, split between me, Anthony, and Rania" and the app fills in the amount, payer, category and people.
3. **Receipts.** Upload a receipt, then drag each item to the people who got it. Tax and tip are shared in proportion.
4. **Shopping list and pool.** A shared list, plus a money pool that can pay for items.
5. **Reminders.** Bill due dates with overdue warnings, plus `.ics` files for Apple or Google Calendar.
6. **Voting.** Roommates vote on household problems. A poll closes when more than half the household agrees.
7. **Emergency fund.** A goal, recurring contributions per person, and a progress bar.

Left out on purpose: autopay, utility usage warnings, and move-out settlement.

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
| `npm run doctor` | Checks `.env`, Supabase, the tables, the demo users and Gemini. |
| `npm test` | Runs the unit and server tests (no keys or network needed). |
| `npm run build` | Builds the frontend. |
| `npm run db:setup` | Applies `supabase/schema.sql`. |
| `npm run seed` | Creates the 5 demo users and starter data. |
| `npm run seed:reset` | Wipes the household's data and reseeds it. Run this before presenting. |

## Before presenting

1. Open your Supabase project and make sure it is not paused (free projects pause after about a week of inactivity).
2. Run `npm run seed:reset`.
3. Run `npm run doctor`.
4. Run `npm run dev`, log in once, and try each page.
5. Follow the checklist and script in `DEMO.md`.

## Testing

`npm test` covers the money math, balances, settle-up, the basic parser, receipts, bills, the calendar file, voting, the fund, and the API server (using fake Supabase and Gemini servers). The manual checklist is in `TEST_CASES.md`.

## Troubleshooting

- **"Supabase is not set up yet" on the login page.** `.env` is missing, still has placeholder values, or has the wrong key in the wrong line. The message says which. Run `npm run doctor`, and restart `npm run dev` after editing `.env`.
- **Badge says "Basic parser: AI unavailable".** The Gemini key is missing, the free quota is used up, or the model name is wrong. The app still works.
- **Login fails for a demo user.** Run `npm run seed` again, and make sure `DEMO_PASSWORD` has not changed since the last seed.
- **Everything shows an error right after a break.** Your free Supabase project may be paused. Restore it from the dashboard.
