# PayUp demo guide

## Demo-day checklist

**The night before**
- [ ] Open your Supabase project in the browser. If it says paused, click **Restore project** (free projects pause after about a week).
- [ ] Charge the laptop and bring the charger and the projector adapter.
- [ ] Do one full run of the script below from start to finish, out loud, with a timer.

**About 30 minutes before**
- [ ] `npm run seed:reset` (wipes test data and reloads the sample apartment).
- [ ] `npm run doctor`. Every line should be PASS. Fix any FAIL using the hint on the line below it. A SKIP for `SUPABASE_DB_URL` is fine.
- [ ] `npm run dev`, then open http://localhost:5173.
- [ ] Test **one natural-language entry**: tap the **Maaz** chip, tap the green **+**, then **Type it**, type `I paid $63 at Kroger, split between me, Anthony, and Rania.`, tap **Read it**, then **Confirm and save**. Note whether the badge says **AI** or **Basic parser**.
- [ ] Test **one receipt**: tap **+**, then **Scan receipt**, then **Try the sample receipt image**. Assign two or three items (tap names, or drag an item's grip onto a person) and confirm the totals show. You do not need to save.
- [ ] Run `npm run seed:reset` again so the demo starts clean, then reload the page, open **More**, and tap **Log out**.
- [ ] **Test the phone once** if you plan to show one: run `npm run dev:phone`, open the printed address on the phone, log in, and add one expense. The laptop with the phone-shaped frame is the main plan. A real phone is a bonus, so do not depend on it.

**Right before you present**
- [ ] Make the browser window full screen. The phone frame is about 92% of the window height, so it is already large. Zoom a little (Cmd and +) if the back row cannot read the text.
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

All data is fictional and all payments are simulated. Say that once near the start. Everything below uses the bottom tab bar and the green **+** button.

**Seeded data to expect:** household "Comet Common Apartments" with Juan, Anthony, Rania, Maaz and Abdullah. Rent is due in 2 days, Electric is 1 day overdue. The pool holds $60.00. One poll is open about a noisy washing machine, with one vote (Anthony, "Call maintenance"). The emergency fund goal is $1,000.

| Time | Who | What to tap | What to say | If something fails |
|------|-----|-------------|-------------|--------------------|
| 0:00 | Maaz | On the login screen, tap the **Maaz** chip. Point at the big balance number (green means you are owed, red-orange means you owe, and the words say which) and at the yellow bills card. | "Roommates lose track of who owes what. This is Maaz's home screen: her balance and what is due." | If login fails, run `npm run seed` and reload. |
| 0:30 | Maaz | Tap the green **+**, then **Type it**. Type exactly: `I paid $63 at Kroger, split between me, Anthony, and Rania.` Tap **Read it**. Point at the badge and the filled-in fields. Tap **Confirm and save**. | "She types it like a text message. The AI finds the amount, who paid, the category and who shares it. She confirms before anything is saved." | If the badge says *Basic parser: AI unavailable*, say "the AI is offline, so the built-in rules took over" and continue. The result is the same. |
| 1:30 | Maaz | Tap **+**, then **Scan receipt**, then **Try the sample receipt image**. Under **Chips & Queso**, tap Anthony, Juan and Rania. Drag another item's grip (the dots) onto a roommate. Tap names for the rest (**Everyone** shares an item with all). Point at each person's running total, then tap **Save expense**. | "For restaurant bills, take a photo. Everyone pays for what they ate, and tax and tip are shared in proportion. Shared dishes split between whoever you tap or drop them on." | If the AI cannot read it, tap **Load sample receipt data (no AI)** and continue. Tapping names always works, even if dragging is awkward. |
| 2:45 | Maaz | Tap **Home**. Point at **Your payments**, the new Kroger line in **Recent activity**, and **Who pays whom**. If Maaz owes someone, tap **Pay (Simulated)**. | "Balances update at once. The app shows the fewest payments to settle everyone. Paying here is simulated, so no real money moves." | None needed. |
| 3:15 | Maaz | Tap **Shopping**. Add "Dish soap". Tap **Buy**, enter `100`, and tap **Mark bought** to show the pool message. Change it to `12.99` and tap **Mark bought** again. | "The house pool pays for shared items. It can never go below zero." | None needed. |
| 3:50 | Maaz | Tap **More**, then **Bills and Reminders**. Tap **Add to calendar** on Rent. | "Each bill downloads as a calendar file for Apple or Google Calendar, with an alert the day before." | If the download is blocked, skip it and point at the **Overdue** label on Electric instead. |
| 4:15 | Maaz, then Abdullah | Tap **More**, then **Votes**. Tap **Call maintenance**, then **Ask AI for a suggestion**. Tap **More**, then **Log out**, then tap the **Abdullah** chip. Tap **More**, **Votes**, and **Call maintenance**. | "Household problems get a vote. More than half the house agreeing closes the poll on its own. The AI only suggests, the vote decides." | If the suggestion says *Basic: AI unavailable*, say "this is the rule-based fallback". The vote and auto-close do not need AI. |
| 4:50 | Abdullah | Tap **More**, then **Emergency Fund**. Type `20` in **Contribute now** and tap **Contribute now (Simulated)**. Point at the progress ring. | "Roommates build a shared emergency fund with a goal and a progress ring." | None needed. |

**Wrap up (5:00):** hand over to the business case.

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

## Likely questions

- **Is the AI real?** Yes. The server calls Google's Gemini free tier. If it is unavailable, every AI feature has a plain fallback and a badge shows which one ran.
- **Is any real money or data used?** No. All people and amounts are fictional, and payments, the pool and the fund are simulated.
- **Why can't the pool go negative?** The app checks first, and the database also refuses it as a second guard.
- **How are odd cents handled?** Money is stored as whole cents. Extra cents go to the same people in a fixed order, so every split adds up exactly.
