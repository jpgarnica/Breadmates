// The sample household, as plain rows. Pure: no database, no network. scripts/seed.js inserts these rows, and the tests
// check them. Dates are relative to `now` (D0 = today), so the demo always looks current.
//
// Every row sets EVERY column explicitly. PostgREST fills a column missing from one row of a multi-row insert with NULL
// (it does not use the default), so leaving a column out can fail on a real database.
import { randomUUID } from 'node:crypto'
import { isSettled } from '../src/lib/activity.js'
import { demoToday } from '../src/lib/demoClock.js'
import { pairBalances } from '../src/lib/home.js'
import { ROOMMATES } from '../src/lib/roommates.js'

export const rows = {
  household: ({ name, unit, fundGoalCents, createdAt }) => ({ id: randomUUID(), name, unit, fund_goal_cents: fundGoalCents, created_at: createdAt }),
  member: ({ userId, householdId, displayName, createdAt }) => ({ user_id: userId, household_id: householdId, display_name: displayName, created_at: createdAt }),
  expense: ({ householdId, description, cents, paidBy, category, createdAt }) => ({
    id: randomUUID(),
    household_id: householdId,
    description,
    amount_cents: cents,
    paid_by: paidBy,
    category,
    source: 'seed',
    created_by: paidBy,
    created_at: createdAt,
  }),
  share: ({ expenseId, userId, cents }) => ({ id: randomUUID(), expense_id: expenseId, user_id: userId, share_cents: cents, item_name: null }),
  payment: ({ householdId, from, to, cents, createdAt }) => ({ id: randomUUID(), household_id: householdId, from_user: from, to_user: to, amount_cents: cents, created_at: createdAt }),
  shoppingItem: ({ householdId, name, addedBy, forUserIds, boughtBy = null, priceCents = null, expenseId = null, createdAt }) => ({
    id: randomUUID(),
    household_id: householdId,
    name,
    added_by: addedBy,
    bought: boughtBy !== null,
    price_cents: priceCents,
    bought_by: boughtBy,
    paid_from_pool: false, // the shared pool was removed. Old databases still have this NOT NULL column.
    expense_id: expenseId,
    for_user_ids: forUserIds, // who the item is for (everyone = all five ids)
    created_at: createdAt,
  }),
  message: ({ senderId, recipientId, body, createdAt, readAt = null }) => ({ id: randomUUID(), sender_id: senderId, recipient_id: recipientId, body, created_at: createdAt, read_at: readAt }),
  bill: ({ householdId, name, cents, dueDate, recurrence, createdAt }) => ({ id: randomUUID(), household_id: householdId, name, amount_cents: cents, due_date: dueDate, recurrence, created_at: createdAt }),
  billPayment: ({ billId, userId, paid, paidAt }) => ({ id: randomUUID(), bill_id: billId, user_id: userId, status: paid ? 'paid' : 'unpaid', paid_at: paid ? paidAt : null }),
  poll: ({ householdId, question, options, createdBy, createdAt }) => ({ id: randomUUID(), household_id: householdId, question, options, status: 'open', created_by: createdBy, created_at: createdAt }),
  vote: ({ pollId, userId, optionIndex, createdAt }) => ({ poll_id: pollId, user_id: userId, option_index: optionIndex, created_at: createdAt }),
  fundPlan: ({ householdId, userId, cents, frequency, nextDue }) => ({ household_id: householdId, user_id: userId, amount_cents: cents, frequency, next_due: nextDue }),
  fundContribution: ({ householdId, userId, cents, createdAt }) => ({ id: randomUUID(), household_id: householdId, user_id: userId, amount_cents: cents, created_at: createdAt }),
}

const pad = (n) => String(n).padStart(2, '0')
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// An equal split where the payer absorbs the rounding: everyone else pays the rounded share, the payer pays the rest.
// $118.76 / 5 = others 23.75 and the payer 23.76. $23.89 / 5 = others 4.78 and the payer 4.77.
export function splitPayerAbsorbs(totalCents, personIds, payerId) {
  const others = personIds.filter((id) => id !== payerId)
  const each = Math.round(totalCents / personIds.length)
  const out = others.map((userId) => ({ userId, cents: each }))
  if (personIds.includes(payerId)) out.push({ userId: payerId, cents: totalCents - each * others.length })
  return out
}

// ids: { Juan: uuid, ... }. Returns every row the seed inserts, plus `settledCount` for the log.
export function buildSeedPlan({ householdId, ids, now = demoToday(), householdName, householdUnit }) {
  const [JUAN, ANTHONY, RANIA, MAAZ, ABDULLAH] = ROOMMATES
  const everyone = ROOMMATES
  const stamp = (d) => d.toISOString()
  // A timestamp N days ago. Other days are local noon. D0 is one minute past midnight, so it is never in the future and
  // anything a person does later today (a new expense, a settle-up) always sorts above it.
  const daysAgo = (n) => {
    const d = n === 0 ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 1) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 12, 0)
    return stamp(d)
  }
  // Local noon on a day of a month `monthsBack` months ago.
  const monthDay = (monthsBack, day) => stamp(new Date(now.getFullYear(), now.getMonth() - monthsBack, day, 12, 0))
  const dateOffset = (days) => isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days))
  const monthDate = (monthsBack, day) => isoDate(new Date(now.getFullYear(), now.getMonth() - monthsBack, day))

  const expenses = []
  const shares = []
  const add = ({ description, cents, payer, category, people, at }) => {
    const e = rows.expense({ householdId, description, cents, paidBy: ids[payer], category, createdAt: at })
    expenses.push(e)
    for (const s of splitPayerAbsorbs(cents, people.map((n) => ids[n]), ids[payer])) shares.push(rows.share({ expenseId: e.id, userId: s.userId, cents: s.cents }))
    return e
  }

  // C1: the last 4 days. These create the live balances.
  add({ description: 'Pizza night', cents: 3840, payer: MAAZ, category: 'dining', people: [MAAZ, RANIA], at: daysAgo(0) })
  add({ description: 'Movie night snacks', cents: 3250, payer: JUAN, category: 'other', people: [JUAN, ABDULLAH], at: daysAgo(1) })
  add({ description: 'Kroger groceries', cents: 9340, payer: MAAZ, category: 'groceries', people: everyone, at: daysAgo(1) })
  add({ description: 'HEB weekly groceries', cents: 11876, payer: ANTHONY, category: 'groceries', people: everyone, at: daysAgo(2) })
  const paperTowels = add({ description: 'Paper towels and dish soap', cents: 2389, payer: RANIA, category: 'household', people: everyone, at: daysAgo(3) })
  // C2: older than 4 days. Shown as "Settled up".
  add({ description: 'Costco run', cents: 14210, payer: ABDULLAH, category: 'groceries', people: everyone, at: daysAgo(9) })
  add({ description: 'Trader Joe’s groceries', cents: 8743, payer: MAAZ, category: 'groceries', people: everyone, at: daysAgo(14) })
  // C5: three more uniquely named expenses in the two months before, so "vs last month" has real numbers.
  add({ description: 'Target run', cents: 6420, payer: ANTHONY, category: 'household', people: everyone, at: monthDay(1, 12) })
  add({ description: 'Luigi’s dinner', cents: 9640, payer: ABDULLAH, category: 'dining', people: everyone, at: monthDay(1, 19) })
  add({ description: 'Whole Foods run', cents: 11830, payer: MAAZ, category: 'groceries', people: everyone, at: monthDay(1, 8) })

  // B3: settlement payments dated 4 days ago. For every pair of roommates, the balance left by the older expenses
  // (computed with the app's own pairBalances) is paid off exactly, so Home only counts the last 4 days.
  const older = expenses.filter((e) => isSettled(e.created_at, now))
  const olderShares = shares.filter((s) => older.some((e) => e.id === s.expense_id))
  const payments = []
  const members = everyone.map((n) => ids[n])
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const bal = pairBalances({ meId: members[i], expenses: older, shares: olderShares, payments: [] })[members[j]] ?? 0
      if (bal === 0) continue
      const [from, to] = bal > 0 ? [members[j], members[i]] : [members[i], members[j]]
      payments.push(rows.payment({ householdId, from, to, cents: Math.abs(bal), createdAt: daysAgo(5) }))
    }
  }

  // C4: the bills in progress. C5: bill history, fully paid.
  const bills = []
  const billPayments = []
  const addBill = ({ name, cents, dueDate, paidBy, paidAt }) => {
    const b = rows.bill({ householdId, name, cents, dueDate, recurrence: 'monthly', createdAt: daysAgo(30) })
    bills.push(b)
    for (const n of everyone) billPayments.push(rows.billPayment({ billId: b.id, userId: ids[n], paid: paidBy.includes(n), paidAt }))
    return b
  }
  addBill({ name: 'Rent', cents: 300000, dueDate: dateOffset(4), paidBy: [JUAN, ABDULLAH, ANTHONY], paidAt: daysAgo(1) })
  addBill({ name: 'Utilities', cents: 13500, dueDate: dateOffset(-1), paidBy: [ABDULLAH, ANTHONY, MAAZ, RANIA], paidAt: daysAgo(2) })
  addBill({ name: 'Internet', cents: 7000, dueDate: dateOffset(9), paidBy: [ANTHONY, MAAZ], paidAt: daysAgo(1) })
  const paidOn = (dueDate) => stamp(new Date(`${dueDate}T09:00:00`))
  for (const [monthsBack, utilities] of [[1, 14218], [2, 12980]]) {
    for (const [name, cents, day] of [['Rent', 300000, 1], ['Utilities', utilities, 1], ['Internet', 7000, 10]]) {
      const dueDate = monthDate(monthsBack, day)
      addBill({ name, cents, dueDate, paidBy: everyone, paidAt: paidOn(dueDate) })
    }
  }

  const all = everyone.map((n) => ids[n])
  const shopping = [
    rows.shoppingItem({ householdId, name: 'Dish Soap', addedBy: ids[RANIA], forUserIds: all, createdAt: daysAgo(2) }),
    rows.shoppingItem({ householdId, name: 'Toilet Paper', addedBy: ids[MAAZ], forUserIds: all, createdAt: daysAgo(2) }),
    rows.shoppingItem({ householdId, name: 'Protein Powder', addedBy: ids[ANTHONY], forUserIds: [ids[ANTHONY]], createdAt: daysAgo(1) }),
    rows.shoppingItem({ householdId, name: 'Baby Oil', addedBy: ids[MAAZ], forUserIds: [ids[MAAZ], ids[ABDULLAH]], createdAt: daysAgo(1) }),
    rows.shoppingItem({ householdId, name: 'Dish Sponges', addedBy: ids[JUAN], forUserIds: all, boughtBy: ids[JUAN], priceCents: 645, createdAt: daysAgo(3) }),
    rows.shoppingItem({ householdId, name: 'Paper Towels', addedBy: ids[RANIA], forUserIds: all, boughtBy: ids[RANIA], priceCents: 2389, expenseId: paperTowels.id, createdAt: daysAgo(3) }),
  ]

  const polls = [
    rows.poll({ householdId, question: 'The washing machine is making a loud noise. What should we do?', options: ['Fix it ourselves', 'Call maintenance', 'Leave it for now'], createdBy: ids[ANTHONY], createdAt: daysAgo(2) }),
    rows.poll({ householdId, question: 'Which day for the monthly deep clean?', options: ['Saturday', 'Sunday', 'Skip this month'], createdBy: ids[RANIA], createdAt: daysAgo(1) }),
  ]
  const votes = [rows.vote({ pollId: polls[0].id, userId: ids[ANTHONY], optionIndex: 1, createdAt: daysAgo(2) })]

  const fundPlans = [
    rows.fundPlan({ householdId, userId: ids[MAAZ], cents: 2500, frequency: 'monthly', nextDue: dateOffset(5) }),
    rows.fundPlan({ householdId, userId: ids[JUAN], cents: 1000, frequency: 'weekly', nextDue: dateOffset(3) }),
  ]
  const fundContributions = [
    rows.fundContribution({ householdId, userId: ids[MAAZ], cents: 2500, createdAt: daysAgo(6) }),
    rows.fundContribution({ householdId, userId: ids[JUAN], cents: 1000, createdAt: daysAgo(6) }),
    rows.fundContribution({ householdId, userId: ids[ABDULLAH], cents: 2000, createdAt: daysAgo(5) }),
  ]

  const messages = [
    rows.message({ senderId: ids[RANIA], recipientId: ids[JUAN], body: 'Can you grab dish soap tonight?', createdAt: daysAgo(1) }),
    rows.message({ senderId: ids[JUAN], recipientId: ids[MAAZ], body: 'Thanks for the Wi-Fi router!', createdAt: daysAgo(2), readAt: daysAgo(2) }),
  ]

  // Bills with `paidIds`, the shape the app reads them in.
  const billsWithPaid = bills.map((b) => ({ ...b, paidIds: billPayments.filter((p) => p.bill_id === b.id && p.status === 'paid').map((p) => p.user_id) }))
  return { expenses, shares, payments, bills, billPayments, billsWithPaid, shopping, polls, votes, fundPlans, fundContributions, messages, settledCount: older.length }
}
