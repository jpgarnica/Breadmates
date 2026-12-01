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

## How the AI works

The AI parts are natural-language entry, receipt reading, and the poll suggestion. Each one has a plain, no-AI path that works on its own, and the screen shows a badge saying which path ran ("AI" or "Basic parser: AI unavailable").

- The browser never sees the Gemini key. It calls a small local server (`/server`), which checks the Supabase login token and then calls Google Gemini.
- The server tries `GEMINI_MODEL`, then `GEMINI_MODEL_FALLBACK` once, then gives up so the basic path can take over.
- AI answers are always shown as a preview that you confirm before anything is saved.
- Without a Gemini key, everything still works. Receipts use "Load sample receipt data" or manual entry.

## Stack

React + Vite, Supabase (Postgres and email/password login), Express, Google Gemini free tier. JavaScript only. Money is stored as whole cents.

## Setup

You need Node.js 20 or newer.

```bash
npm install
cp .env.example .env
```

1. **Supabase.** Follow `supabase/README.md` to create a free project, copy the three keys into `.env`, create the tables, and load the demo data.
2. **Gemini (optional but recommended).** Create a free key in Google AI Studio and put it in `.env` as `GEMINI_API_KEY`. The model names in `.env` are defaults, so check Google's current free models and change them if needed.
3. **Create the tables and demo data.**

```bash
npm run db:setup
npm run seed
```

If `SUPABASE_DB_URL` is empty, `db:setup` tells you to paste `supabase/schema.sql` into the Supabase SQL editor instead.

4. **Start the app.**

```bash
npm run dev
```

Open http://localhost:5173. Click one of the roommate buttons to log in.

## Environment variables

| Name | Used by | Notes |
|------|---------|-------|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | browser and server | Safe to expose. Anon key only. |
| `SUPABASE_SERVICE_ROLE_KEY` | seed script only | Never put this in frontend code. |
| `SUPABASE_DB_URL` | `db:setup` (optional) | Postgres connection string. |
| `GEMINI_API_KEY` | server only | Free key from Google AI Studio. |
| `GEMINI_MODEL`, `GEMINI_MODEL_FALLBACK` | server only | Two different free Gemini models. |
| `DEMO_PASSWORD` | seed script and demo login | Password for the 5 fictional users. |
| `VITE_DEMO_MODE` | browser | `true` shows one-click login buttons. |

`.env` is never committed. In demo mode the fictional demo password is built into the frontend so the one-click buttons work. Set `VITE_DEMO_MODE=false` for anything other than a local demo.

## Commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Starts the web app and the API server together. |
| `npm test` | Runs the unit and server tests (no keys or network needed). |
| `npm run build` | Builds the frontend. |
| `npm run db:setup` | Applies `supabase/schema.sql`. |
| `npm run seed` | Creates the 5 demo users and starter data. |
| `npm run seed:reset` | Wipes the household's data and reseeds it. Run this before presenting. |

## Before presenting

1. Open your Supabase project and make sure it is not paused (free projects pause after about a week of inactivity).
2. Run `npm run seed:reset`.
3. Run `npm run dev`, log in once, and try each page.
4. Follow `DEMO.md`.

## Testing

`npm test` covers the money math, balances, settle-up, the basic parser, receipts, bills, the calendar file, voting, the fund, and the API server (using fake Supabase and Gemini servers). The manual checklist is in `TEST_CASES.md`.

## Troubleshooting

- **"Supabase is not set up yet" on the login page.** `.env` is missing or still has placeholder values. Restart `npm run dev` after editing it.
- **Badge says "Basic parser: AI unavailable".** The Gemini key is missing, the free quota is used up, or the model name is wrong. The app still works.
- **Login fails for a demo user.** Run `npm run seed` again, and make sure `DEMO_PASSWORD` has not changed since the last seed.
- **Everything shows an error right after a break.** Your free Supabase project may be paused. Restore it from the dashboard.
