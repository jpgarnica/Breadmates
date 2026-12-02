# Set up PayUp on a Mac

This guide assumes nothing is installed. It takes about 20 minutes. Everything in the app is fictional, and nothing moves real money.

You will need:
- The `roommate-app.zip` file.
- A free Supabase account (the database and login): supabase.com
- A free Google AI Studio key (the AI): aistudio.google.com. Optional, the app still works without it.

## 1. Install Node.js

1. Go to **nodejs.org** and download the **LTS** installer for macOS.
2. Open the downloaded `.pkg` file and click through the installer.
3. Open **Terminal** (press Cmd + Space, type `Terminal`, press Return).
4. Check it worked:

```bash
node -v
```

It must print **v22 or higher** (for example `v22.12.0` or `v24.0.0`). **Node 20 is too old** for this project. If you see a lower number, install the LTS version from nodejs.org and open a new Terminal window.

## 2. Unzip the project

1. In Finder, double-click `roommate-app.zip`. A folder called `roommate-app` appears next to it.
2. Optional: drag the folder into **Documents**.

## 3. Open Terminal in the project folder

1. In Terminal, type `cd ` (the letters c, d, and a space). Do not press Return yet.
2. Drag the `roommate-app` folder from Finder into the Terminal window. Its path appears.
3. Press Return.
4. Check you are in the right place:

```bash
ls
```

You should see `package.json`, `README.md` and `src` in the list.

## 4. Create your free accounts and keys

**Supabase**
1. Sign in at supabase.com and click **New project**. Pick any name, choose a database password, and save that password somewhere safe.
2. Wait for the project to finish setting up.
3. Open **Project Settings**, then **API Keys** (the menu names sometimes move slightly). Copy these three things:
   - The **Project URL**, like `https://abcdxyz.supabase.co`
   - The **publishable key**, which starts with `sb_publishable_`
   - The **secret key**, which starts with `sb_secret_`. Keep this one private and never paste it into chat or email.
4. Optional: click the **Connect** button at the top of the project. Under the **Session pooler** option, copy the connection string. Replace `[YOUR-PASSWORD]` in it with your database password. This lets `npm run db:setup` create the tables for you. If you skip this, step 8 shows a paste-into-the-editor alternative.

**Google AI Studio (optional)**
1. Sign in at aistudio.google.com and choose **Get API key**, then create a key.
2. Copy it.

## 5. Fill in your settings file

The settings file is called `.env`. Files that start with a dot are hidden in Finder, so create and open it from Terminal:

```bash
cp .env.example .env
open -e .env
```

A text editor opens. Replace the placeholder text after each `=` sign:

| Line | What to paste |
|------|---------------|
| `VITE_SUPABASE_URL` | The Project URL |
| `VITE_SUPABASE_ANON_KEY` | The **publishable** key (`sb_publishable_...`) |
| `SUPABASE_SERVICE_ROLE_KEY` | The **secret** key (`sb_secret_...`) |
| `SUPABASE_DB_URL` | The Session pooler connection string, or leave it blank |
| `GEMINI_API_KEY` | Your Google AI Studio key |
| `DEMO_PASSWORD` | Any password you like, at least 8 characters. It is used only for the 5 fictional users |

Leave the other lines as they are. Save with **Cmd + S** and close the editor. No spaces or quotes around the values.

## 6. Install, check, and start

Run these one at a time. Wait for each to finish.

```bash
npm install
```

```bash
npm run doctor
```

The doctor prints one `PASS` or `FAIL` line per check, with a plain fix for each `FAIL`. Fix those and run it again until it only says PASS (lines marked `SKIP` are fine). Early on, the tables and demo users will fail because they do not exist yet. That is expected, so continue with the next two commands, then run the doctor again.

```bash
npm run db:setup
```

If it says `SUPABASE_DB_URL is empty`, or it cannot connect, open the Supabase **SQL Editor**, open the file `supabase/schema.sql` in a text editor, copy everything, paste it into the SQL Editor, and press **Run**.

```bash
npm run seed
```

```bash
npm run doctor
```

```bash
npm run dev
```

Open **http://localhost:5173** in your browser. Click one of the roommate buttons to log in. To log out or switch roommate later, tap your avatar in the top right.

To stop the app, go to Terminal and press **Control + C**.

## Already set up an earlier version? (v2 to v3)

1. In Supabase, open **SQL Editor**, open `supabase/schema.sql` from the new folder in a text editor, copy everything, paste it in, and press **Run**. If Supabase asks about row level security, choose **Run and enable RLS**. It is safe to run again and keeps your data.
2. In Terminal, in the project folder: `npm install`, then `npm run seed:reset`, then `npm run doctor`, then `npm run dev`.
3. The doctor line "households.unit column exists" tells you whether step 1 worked.

## Next time

You only need:

```bash
cd ~/Documents/roommate-app
npm run dev
```

(Use the real folder path, or repeat step 3.) To wipe your test data before a demo:

```bash
npm run seed:reset
```

Want to try the AI-off backup on purpose? Open `.env`, change `AI_DISABLED=false` to `AI_DISABLED=true`, and restart `npm run dev`.

## Troubleshooting

**The Supabase project is paused.** Free projects pause after about a week without use. Signs: the doctor says it could not reach the URL, or the app shows errors. Open the project in the Supabase dashboard and click **Restore project**. Wait a few minutes, then run `npm run doctor`.

**Wrong keys.** The doctor tells you which one.
- "holds a SECRET key" means the `sb_secret_` key is in the wrong line. The line `VITE_SUPABASE_ANON_KEY` must hold the **publishable** key.
- "holds a publishable key" means the reverse: `SUPABASE_SERVICE_ROLE_KEY` needs the **secret** key.
- "Supabase rejected the key" means a typo or a cut-off paste. Copy the key again, with no spaces. Restart `npm run dev` after any change to `.env`.

**`npm run db:setup` cannot connect.** Supabase offers three connection types. The **Direct connection** often fails on home and school Wi-Fi because it needs IPv6. Use the **Session pooler** string instead (Connect button, then Session pooler). Check that you replaced `[YOUR-PASSWORD]` with your real database password, and that the password has no unusual symbols (or reset it to a simple one in Project Settings, Database). If it still fails, skip it: paste `supabase/schema.sql` into the Supabase SQL Editor and press Run.

**Gemini says 429 (rate limit).** The free tier has a small per-minute and per-day limit. Wait a minute and try again. The app already switches to the backup model by itself, and if both are used up it falls back to the basic parser and shows "AI unavailable". Everything still works. To rehearse that on purpose, set `AI_DISABLED=true` in `.env`.

**Port already in use.** If Terminal says a port such as 3001 or 5173 is busy, an old copy of the app is still running. Close the other Terminal window, or run:

```bash
lsof -ti :3001 -ti :5173 | xargs kill
```

then start again with `npm run dev`. If the page opens at `localhost:5174` instead, use the address Terminal prints.

**"Required variables are filled in" fails but you filled them in.** You may have edited `.env.example` instead of `.env`, or forgotten to save. Run `open -e .env` and check.

**The login buttons are missing.** In `.env`, `VITE_DEMO_MODE` must be `true`. Restart `npm run dev` after changing it.

## Show it on your phone (optional)

Run `npm run dev:phone` instead of `npm run dev`, and open the address it prints on a phone that is on the same Wi-Fi. If your Mac asks whether `node` may accept incoming network connections, click **Allow**. The full steps, including **Add to Home Screen**, are in README.md under "Run on a real phone".
