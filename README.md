# Breadmates

A roommate expense app. Split bills, scan receipts with AI, share a shopping list, and settle up. Built as a class prototype with fictional roommates and no real payments.

## Demo video

[Watch the demo on YouTube](https://www.youtube.com/watch?v=q_-mwLIxmtg)

## Screenshots

<p>
  <img src="docs/screenshots/02-home.png" width="230" />
  <img src="docs/screenshots/05-activity.png" width="230" />
  <img src="docs/screenshots/21-settle-up-selected.png" width="230" />
</p>
<p>
  <img src="docs/screenshots/16-receipt-dragging.png" width="230" />
  <img src="docs/screenshots/18-shopping-list.png" width="230" />
  <img src="docs/screenshots/22-settle-face-id.png" width="230" />
</p>

More screens are in the [docs/screenshots](docs/screenshots) folder.

## What it does

- Add expenses and split them between roommates
- Scan a receipt and drag items to the people who ordered them (the AI result is a preview you confirm)
- Track bills, who owes what, and settle up
- Shared shopping list that turns purchases into expenses
- Polls, messages, and an emergency fund

## Built with

React, Vite, Supabase, Express, and Google Gemini. Built with Claude Code.

## Run it

1. Run `npm install`
2. Copy `.env.example` to `.env` and fill in your own Supabase and Gemini keys
3. In one terminal run `npm run dev`
4. In a second terminal run `npm run server`
