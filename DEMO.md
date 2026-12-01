# Demo guide

## Demo-day checklist

**The night before**
- [ ] Open your Supabase project in the browser. If it says paused, click **Restore project** (free projects pause after about a week).
- [ ] Charge the laptop and bring the charger and the projector adapter.
- [ ] Do one full run of the script below from start to finish, out loud, with a timer.

**About 30 minutes before**
- [ ] `npm run seed:reset` (wipes test data and reloads the sample apartment).
- [ ] `npm run doctor`. Every line should be PASS. Fix any FAIL using the hint on the line below it. A SKIP for `SUPABASE_DB_URL` is fine.
- [ ] `npm run dev`, then open http://localhost:5173.
- [ ] Test **one natural-language entry**: log in as Maya, **Expenses**, type `I paid $63 at Kroger, split between me, Anthony, and Rania.`, click **Read it**, then **Confirm and save**. Note whether the badge says **AI** or **Basic parser**.
- [ ] Test **one receipt**: **Receipts**, **Try the sample receipt image**, assign two or three items, and confirm the totals show. You do not need to save.
- [ ] Run `npm run seed:reset` again so the demo starts clean, then reload the page and click **Log out**.

**Right before you present**
- [ ] Zoom the browser to 125% to 150% (Cmd and +) and go full screen. Check the back row can read the table text.
- [ ] Close every other tab and app. Turn on **Do Not Disturb** so no notifications pop up.
- [ ] Keep the Terminal window open behind the browser so you can see if the server stops.
- [ ] Connect to the projector and confirm the screen mirrors before you start.
- [ ] Have `public/sample-receipt.png` and your backup screenshots (`docs/screenshots/`) handy.

**If an AI step falls back**
The app is built to keep going. The badge changes from **AI** to **Basic parser: AI unavailable**, and the result is still correct. Stay calm and say one sentence:
- Natural-language entry: "The AI is offline right now, so the app switched to its built-in rules. It reads the same sentence, and you still confirm before anything is saved."
- Receipt: click **Load sample receipt data (no AI)** and say: "When the AI can't read a receipt, you can enter the items by hand. The drag-and-drop part works the same."
- Poll suggestion: "That is the rule-based suggestion. The AI version is a nicer sentence, but the vote decides either way."

If the whole page fails to load, check the Terminal window. If it shows an error, press Control and C, run `npm run dev` again, and reload the page. If that does not help, switch to the screenshots and recording.

To practise this on purpose, set `AI_DISABLED=true` in `.env`, restart `npm run dev`, and run the script. Set it back to `false` afterward.

## Demo script (about 5 minutes)

All data is fictional and all payments are simulated. Say that once near the start.

**Seeded data to expect:** household "Maple Street Apartment" with Juan, Anthony, Rania, Maya and Dev. Rent is due in 2 days, Electric is 1 day overdue. The pool holds $60.00. One poll is open about a noisy washing machine, with one vote (Anthony, "Call maintenance"). The emergency fund goal is $1,000.

| Time | Who | What to click | What to say | If something fails |
|------|-----|---------------|-------------|--------------------|
| 0:00 | Maya | Click **Maya** on the login page. Point at the yellow **Bill reminders** banner and the balance. | "Roommates lose track of who owes what. This is Maya's home screen: her balance and what is due." | If login fails, run `npm run seed` and reload. |
| 0:30 | Maya | **Expenses**. Type exactly: `I paid $63 at Kroger, split between me, Anthony, and Rania.` Click **Read it**. Point at the badge and the filled-in fields. Click **Confirm and save**. | "She types it like a text message. The AI finds the amount, who paid, the category and who shares it. She confirms before anything is saved." | If the badge says *Basic parser: AI unavailable*, say "the AI is offline, so the built-in rules took over" and continue. The result is the same. |
| 1:30 | Maya | **Receipts**. Click **Try the sample receipt image**. Drag **Chips & Queso** onto Juan, Anthony and Rania. Drag a few more items. Click the name buttons to finish the rest. Point at each person's total. Click **Save expense**. | "For restaurant bills, upload the receipt. Everyone pays for what they ate, and tax and tip are shared in proportion. Shared dishes split between whoever they are dropped on." | If the AI cannot read it, click **Load sample receipt data (no AI)** and continue. |
| 2:45 | Maya | **Dashboard**. Point at the new Kroger line in Recent activity and at the **Fewest payments** list. If Maya owes anyone, click **Pay (Simulated)**. | "Balances update at once. The app shows the fewest payments to settle everyone. Paying here is simulated, so no real money moves." | None needed. |
| 3:15 | Maya | **Shopping**. Add "Dish soap". Enter price `100` and click **Mark bought** to show the pool error. Change it to `12.99` and click **Mark bought**. | "The house pool pays for shared items. It can never go below zero." | None needed. |
| 3:50 | Maya | **Reminders**. Click **Add to calendar** next to Rent. | "Each bill downloads as a calendar file for Apple or Google Calendar, with an alert the day before." | If the download is blocked, skip it and point at the Overdue badge on Electric instead. |
| 4:15 | Maya, then Dev | **Votes**. As Maya, click **Call maintenance**, then **Ask AI for a suggestion**. Click **Log out**, click **Dev**, **Votes**, click **Call maintenance**. | "Household problems get a vote. More than half the house agreeing closes the poll on its own. The AI only suggests, the vote decides." | If the suggestion says *Basic: AI unavailable*, say "this is the rule-based fallback". The vote and auto-close do not need AI. |
| 4:50 | Dev | **Emergency Fund**. Type `20` in **Contribute now** and click **Contribute now (Simulated)**. Point at the progress bar. | "Roommates build a shared emergency fund with a goal and a progress bar." | None needed. |

**Wrap up (5:00):** hand over to the business case.

## Likely questions

- **Is the AI real?** Yes. The server calls Google's Gemini free tier. If it is unavailable, every AI feature has a plain fallback and a badge shows which one ran.
- **Is any real money or data used?** No. All people and amounts are fictional, and payments, the pool and the fund are simulated.
- **Why can't the pool go negative?** The app checks first, and the database also refuses it as a second guard.
- **How are odd cents handled?** Money is stored as whole cents. Extra cents go to the same people in a fixed order, so every split adds up exactly.
