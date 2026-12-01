# Supabase setup

## 1. Create the project
1. Go to supabase.com, sign in, and create a new project (free plan). Save the database password.
2. In **Project Settings > API**, copy the project URL, the `anon` key, and the `service_role` key.
3. Copy `.env.example` to `.env` and fill in:
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server and seed only, never share it)
   - `DEMO_PASSWORD` (any password, used for the 5 fictional users)

## 2. Create the tables
Pick one:

- **Option A (no setup needed):** open **SQL Editor**, paste all of `supabase/schema.sql`, and press **Run**.
- **Option B:** in **Project Settings > Database > Connection string**, copy the URI, put it in `.env` as `SUPABASE_DB_URL`, then run:

```bash
npm run db:setup
```

The schema is safe to run more than once.

## 3. Create the demo users and data
In **Authentication > Providers > Email**, you can leave "Confirm email" on. The seed creates users that are already confirmed.

```bash
npm run seed
```

This creates 5 fictional roommates (Juan, Anthony, Rania, Maya, Dev), one household called "Maple Street Apartment", and starter expenses, bills, a poll, a shopping list, a money pool and an emergency fund.

Logins look like `juan@roommates.test` with your `DEMO_PASSWORD`.

## 4. Reset before presenting
```bash
npm run seed:reset
```

This wipes the household's data and reseeds it. To rename the roommates, edit the `ROOMMATES` list at the top of `scripts/seed.js`.

## Note on free projects
Supabase pauses free projects after about a week with no activity. Open the project dashboard before demo day and restore it if it says "paused".
