# Roommate Expense Manager (BUAN 3301 class prototype)

AI-powered expense manager for 5 fictional roommates in one household. Class prototype, demoed live on one laptop at localhost.

## Stack
React + Vite + react-router-dom (JavaScript, no TypeScript). Supabase (Postgres + email/password auth). Express server in /server calls Google Gemini (free tier). Vite proxies /api to the server. `npm run dev` starts both.

## Features, in build order
1. Households, expenses, balances, settle-up (records only)
2. Natural-language expense entry
3. Receipt upload with drag-and-drop item assignment
4. Shared shopping list (no pool: removed on purpose, expenses cover it)
5. Due-date reminders plus .ics download
6. Voting on household problems
7. Emergency fund with recurring contributions
Skipped on purpose: autopay, utility usage warnings, move-out settlement.

## Hard rules
- Free-tier AI only. No paid APIs.
- No real payments. Settling up and the emergency fund only record entries. The UI never says "Simulated" or shows demo disclaimers; the only demo wording is the menu item "Switch roommate (demo)".
- No real personal, financial or health data. All data is fictional.
- Keys live only in .env and are never committed.
- The Gemini key never appears in frontend code. The server verifies the Supabase token before any AI call.
- Money is stored as integer cents. Never use floats for money math.
- Every AI feature has a non-AI fallback and shows a badge for which path ran. AI output is a preview the user confirms.
- Keep code simple. One feature per commit. Pure logic goes in small testable files.
