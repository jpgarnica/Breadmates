# Breadmates demo guide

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
- [ ] Test **one receipt**: tap **+**, then **Scan receipt**, then **Try the sample receipt image**. Tap a few avatars, or drag an item's grip onto a person in the bottom bar, and confirm the totals change. You do not need to save.
- [ ] Run `npm run seed:reset` again so the demo starts clean, then reload the page, open **More**, and tap **Sign out**.
- [ ] **Test the phone once** if you plan to show one: run `npm run dev:phone`, open the printed address on the phone, log in, and add one expense. The laptop with the phone-shaped frame is the main plan. A real phone is a bonus, so do not depend on it.

**Right before you present**
- [ ] Make the browser window full screen. The phone frame is about 92% of the window height, so it is already large. Zoom a little (Cmd and +) if the back row cannot read the text.
- [ ] Close every other tab and app. Turn on **Do Not Disturb** so no notifications pop up.
- [ ] Keep the Terminal window open behind the browser so you can see if the server stops.
- [ ] Connect to the projector and confirm the screen mirrors before you start.
- [ ] Have `public/sample-receipt.png` and your backup screenshots (`docs/screens-v2-r2/`) handy.

**If an AI step falls back**
The app is built to keep going. The badge changes from **AI** to **Basic parser: AI unavailable**, and the result is still correct. Stay calm and say one sentence:
- Natural-language entry: "The AI is offline right now, so the app switched to its built-in rules. It reads the same sentence, and you still confirm before anything is saved."
- Receipt: click **Load sample receipt data (no AI)** and say: "When the AI can't read a receipt, you can enter the items by hand. The drag-and-drop part works the same."
- Poll suggestion: "That is the rule-based suggestion. The AI version is a nicer sentence, but the vote decides either way."

If the whole page fails to load, check the Terminal window. If it shows an error, press Control and C, run `npm run dev` again, and reload the page. If that does not help, switch to the screenshots and recording.

To practise this on purpose, set `AI_DISABLED=true` in `.env`, restart `npm run dev`, and run the script. Set it back to `false` afterward.

## Demo script (about 10 minutes)

**Round 3 notes:** the app always reads as Monday November 30, 2026. Home has a chat button (try sending Rania "PAY ME FOR THE TACOS"). Buying something on the Shopping list (tap its circle, who bought it, how much) creates a real expense, so Home updates. Run `npm run seed:reset` before presenting.

**Version 4 navigation:** Home is read-only. Bills and Insights live under **Expenses** (chips at the top). **+** opens a full Add page (type it, scan receipt, quick expense, bill). Receipts are dragged onto the people at the top of the screen. Profile, switching roommate and sign out are under **More**. Where a step below says "More, Bills and calendar", use **Expenses, Bills**.

Say once near the start: this is a class prototype with fictional people and data, and settling up only records entries. Everything below uses the bottom tab bar, the raised green **+**, and your avatar (top right).

**Seeded data to expect:** household "Comet Apartments, Unit 3301" with Juan, Anthony, Rania, Maaz and Abdullah. Juan's Home shows You owe $30.96 (net): he owes $47.21 (Maaz $18.68, Anthony $23.75, Rania $4.78), is owed $16.25 (Abdullah) and has a $27.00 overdue Utilities share in the red card. Rent is due in 4 days (3 of 5 paid, Juan paid), Utilities is 1 day overdue (4 of 5, not Juan), Internet is due in 9 days (2 of 5, not Juan). Expenses older than 4 days read "Settled". Two polls are open (washing machine, deep clean day). The emergency fund goal is $1,000. Salsa Verde is NOT seeded: create it live with **+**, **Scan receipt**.

| Time | Who | What to tap | What to say | If something fails |
|------|-----|-------------|-------------|--------------------|
| 0:00 | Maaz | On the login screen tap the **Maaz** chip. Point at the big balance (green means you are owed, red-orange means you owe, and the words say which), the **Settle** row, **Coming up** and **Latest**. | "Roommates lose track of who owes what. This is Maaz's home screen: the balance, who to pay, what is due, and the latest expenses. No scrolling." | If login fails, run `npm run seed` and reload. |
| 1:00 | Maaz | Tap the green **+**, then **Type it**. Type: `I paid $63 at Kroger, split between me, Anthony, and Rania.` Tap **Read it**. Point at the badge and the filled-in fields. Tap **Confirm and save**. | "She types it like a text message. The AI finds the amount, who paid, the category and who shares it. She confirms before anything is saved." | If the badge says *Basic parser: AI unavailable*, say the fallback line from the checklist. It still works. |
| 2:00 | Maaz | Tap **Expenses**. Point at the day groups and the "you owe / you're owed" lines. Tap the new Kroger row to show who paid and each share. | "Every expense shows what it means for you. Tap one to see the split." | None needed. |
| 2:45 | Maaz | In the Kroger detail (or any expense you are on), tap **Dispute**, then **Not my purchase**. Type a short note, tap **Get a fair suggestion**, point at the badge and the preview, then tap **Submit dispute**. | "If a roommate thinks an expense is wrong, they dispute it. The AI suggests a fair fix and the roommate confirms it. If the AI is offline, a simple rule gives the suggestion. The row now shows Disputed." | If the badge says *Basic parser: AI unavailable*, that is the rule-based suggestion. It is still correct. |
| 3:45 | Maaz | Tap **Insights**. Point at the donut, the legend and the "vs last month" chip. Tap **Activity** to go back. | "A quick view of where the household's money goes, and how this month compares." | None needed. |
| 4:15 | Maaz | Tap **+**, then **Scan receipt**, then **Try the sample receipt image**. Everyone shares every item at first. Tap two avatars on one item to remove them. Drag another item's grip (the dots) down onto a person in the bar at the bottom. Point at each person's running total, then tap **Save expense**. | "For restaurant bills, take a photo. Everyone pays for what they ate, and tax and tip are shared in proportion. The totals always add up to the receipt." | If the AI cannot read it, tap **Load sample receipt data (no AI)**. |
| 6:00 | Maaz | Tap **Shopping**. Tap the circle next to "Laundry detergent", then tap **Add as expense**, enter `12.99`, and save. Point at the **Expense added** tag. | "We tried a shared money pool and removed it, because it duplicated expenses. Now a bought item becomes a normal expense with one tap." | None needed. |
| 7:00 | Maaz | Tap **Expenses**, then **Bills**. Point at the cards, then tap **Mark my share paid** on Utilities and watch the avatars update. Tap a faded avatar to nudge. Tap **Add to calendar**. | "Each bill shows your share, who has paid, and how many days are left. Add to calendar downloads a file for Apple or Google Calendar." | If the download is blocked, skip it and point at the **2 days overdue** text. |
| 8:15 | Maaz, then Abdullah | Tap **More**, then **Polls**. Tap **Call maintenance**, then **Ask AI for a suggestion**. Tap your avatar, then **Switch roommate (demo)**, then **Abdullah**. Tap **More**, **Polls**, **Call maintenance**. | "Household problems get a vote. More than half the house agreeing closes the poll on its own. The AI only suggests, the vote decides." | If the suggestion says *Basic parser*, that is the rule-based suggestion. |
| 9:15 | Abdullah | Tap **More**, then **Emergency fund**. Tap **Contribute now**, type `20`, and confirm. Point at the progress ring. | "Roommates build a shared emergency fund with a goal and a progress ring." | None needed. |

**Wrap up (10:00):** hand over to the business case.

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
- **Is any real money or data used?** No. All people and amounts are fictional. Settling up and the emergency fund only record entries, and no payment service is connected.
- **Why is there no shared money pool?** We tried one and removed it on purpose. It duplicated what expenses already do, so a bought shopping item now becomes a normal expense.
- **What does the dispute do?** It saves the reason, an optional note and the suggestion that was shown, and marks the expense Disputed. There are no chat threads. The roommates still edit or delete the expense themselves.
- **How are odd cents handled?** Money is stored as whole cents. Extra cents go to the same people in a fixed order, so every split adds up exactly.
