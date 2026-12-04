import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { buildSeedPlan } from '../scripts/seedPlan.js'
import { activityRows, billRowMonthLabel, billRowTitle, isSettled, monthSummary, rowMyShare } from '../src/lib/activity.js'
import { alertsFor } from '../src/lib/alerts.js'
import { todayISO } from '../src/lib/bills.js'
import { fitFontSize } from '../src/lib/fitText.js'
import { homeNumbers, overdueBills, pairBalances } from '../src/lib/home.js'
import { myPositionOnExpense } from '../src/lib/expenseView.js'
import { SAMPLE_RECEIPT } from '../src/lib/receipt.js'
import { splitReceipt, taxFor } from '../src/lib/receiptSplit.js'
import { monthKeyOf, previousMonthKey } from '../src/lib/insights.js'
import { ROOMMATES } from '../src/lib/roommates.js'

const [JUAN, ANTHONY, RANIA, MAAZ, ABDULLAH] = ROOMMATES
const ids = Object.fromEntries(ROOMMATES.map((n) => [n, `u-${n.toLowerCase()}`]))
const memberIds = ROOMMATES.map((n) => ids[n])
const NOW = new Date(2026, 11, 2, 15, 0) // Dec 2, 2026
const TODAY = todayISO(NOW)
const plan = buildSeedPlan({ householdId: 'h1', ids, now: NOW })
const me = ids[JUAN]
const home = (over = {}) => homeNumbers({ meId: me, memberIds, expenses: plan.expenses, shares: plan.shares, payments: plan.payments, bills: plan.billsWithPaid, today: TODAY, ...over })
const cents = (n) => Math.round(n * 100)
const markPaid = (bills, name) => bills.map((b) => (b.name === name && b.due_date === bills.filter((x) => x.name === name).map((x) => x.due_date).sort().pop() ? { ...b, paidIds: [...b.paidIds, me] } : b))
const OLD_NAME = new RegExp('Pay[Uu]p|Settle' + 'Up') // built from pieces so this file does not contain the old names
const currentUtilities = plan.billsWithPaid.find((b) => b.name === 'Utilities' && b.due_date === todayISO(new Date(2026, 11, 1)))
const day = (n) => new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - n, 12)

test('1. bills never create person-to-person balances (a household with only bills owes nothing)', () => {
  const n = homeNumbers({ meId: me, memberIds, expenses: [], shares: [], payments: [], bills: plan.billsWithPaid, today: TODAY })
  assert.equal(n.owe, 0)
  assert.equal(n.owed, 0)
  assert.deepEqual(n.balances, {})
  assert.equal(n.iOwe.length, 0)
})

test('2. Home total = You owe - Owed to you, Utilities overdue, Rent and Internet excluded', () => {
  const n = home()
  assert.equal(n.owe, cents(47.21))
  assert.equal(n.owed, cents(16.25))
  assert.equal(n.overdue, cents(27))
  assert.equal(n.total, n.owe - n.owed)
  assert.equal(n.total, cents(30.96))
  assert.deepEqual(n.overdueBills.map((b) => b.name), ['Utilities'])
  assert.deepEqual(n.iOwe.map((p) => p.userId), [ids[ANTHONY], ids[MAAZ], ids[RANIA]])
  assert.deepEqual(n.iOwe.map((p) => p.cents), [2375, 1868, 478])
})

test('3. paid and upcoming bills are excluded from Overdue bills', () => {
  const late = overdueBills({ bills: plan.billsWithPaid, meId: me, today: TODAY })
  assert.deepEqual(late.map((b) => b.name), ['Utilities'])
  assert.equal(overdueBills({ bills: markPaid(plan.billsWithPaid, 'Utilities'), meId: me, today: TODAY }).length, 0)
  // Rent (due in 4 days, I paid) and Internet (due in 9 days, not paid) never count.
  const names = new Set(late.map((b) => b.name))
  assert.equal(names.has('Rent') || names.has('Internet'), false)
})

test('4. an all-paid bill gives exactly one Activity row "<Bill> paid" with "<Month> bill paid" on the due date; 4 of 5 paid gives none', () => {
  const rows = activityRows({ expenses: plan.expenses, bills: plan.billsWithPaid, memberIds })
  const billRows = rows.filter((r) => r.kind === 'bill')
  assert.equal(billRows.length, 6) // two months of Rent, Utilities and Internet history
  assert.equal(billRows.some((r) => r.bill.id === currentUtilities.id), false) // current Utilities is 4 of 5
  assert.equal(billRows.some((r) => /Rent|Internet/.test(r.name) && r.bill.due_date > TODAY), false)
  const paid = markPaid(plan.billsWithPaid, 'Utilities')
  const after = activityRows({ expenses: plan.expenses, bills: paid, memberIds }).filter((r) => r.bill?.id === currentUtilities.id)
  assert.equal(after.length, 1)
  const row = after[0]
  assert.equal(row.kind, 'bill')
  assert.equal(row.cents, 13500)
  assert.equal(String(row.date).slice(0, 10), row.bill.due_date)
  assert.equal(row.expense, undefined, 'no payer')
  assert.equal(row.name, 'Utilities paid')
  assert.equal(billRowTitle(row.bill), 'Utilities paid')
  assert.equal(billRowMonthLabel(row.bill), 'December bill paid')
})

test('5. marking my Utilities share paid: overdue 0, total unchanged, alert gone, badge off, new Activity row', () => {
  const before = home()
  const alertsBefore = alertsFor({ bills: plan.billsWithPaid, userId: me, memberIds, today: TODAY })
  assert.equal(alertsBefore.hasOverdue, true)
  assert.equal(alertsBefore.alerts[0].title, 'Utilities is 1 day overdue')
  const bills = markPaid(plan.billsWithPaid, 'Utilities')
  const after = home({ bills })
  assert.equal(after.overdue, 0)
  assert.equal(before.overdue - after.overdue, 2700)
  assert.equal(before.total, after.total) // paying a bill never changes what I owe roommates
  const alertsAfter = alertsFor({ bills, userId: me, memberIds, today: TODAY })
  assert.equal(alertsAfter.alerts.some((a) => a.kind === 'overdue'), false)
  assert.equal(alertsAfter.hasOverdue, false)
  const rows = activityRows({ expenses: plan.expenses, bills, memberIds })
  assert.equal(rows.filter((r) => r.bill?.id === currentUtilities.id).length, 1)
})

test('6. Settled up rule: 5 days old is settled, 3 days old is not; Home equals the owe notes on the last 4 days', () => {
  assert.equal(isSettled(day(5), NOW), true)
  assert.equal(isSettled(day(4), NOW), false)
  assert.equal(isSettled(day(3), NOW), false)
  const recent = plan.expenses.filter((e) => !isSettled(e.created_at, NOW))
  assert.equal(recent.length, 5)
  let oweNotes = 0
  let owedNotes = 0
  for (const e of recent) {
    const p = myPositionOnExpense(e, plan.shares, me)
    if (p.kind === 'owe') oweNotes += p.cents
    if (p.kind === 'owed') owedNotes += p.cents
  }
  const n = home()
  assert.equal(oweNotes, n.owe)
  assert.equal(owedNotes, n.owed)
  // Every older expense is settled to the cent by the seed's payments.
  const older = plan.expenses.filter((e) => isSettled(e.created_at, NOW))
  assert.equal(older.length, 5)
  for (const id of memberIds) {
    const bal = pairBalances({ meId: id, expenses: older, shares: plan.shares, payments: plan.payments })
    for (const [other, c] of Object.entries(bal)) assert.equal(c, 0, `${id} vs ${other}`)
  }
})

test('7. Home equals Activity: per-person balances from the last 4 days equal the Home who-pays figures', () => {
  const recent = plan.expenses.filter((e) => !isSettled(e.created_at, NOW))
  const fromActivity = pairBalances({ meId: me, expenses: recent, shares: plan.shares, payments: [] })
  const n = home()
  assert.deepEqual(fromActivity, n.balances)
  assert.equal(fromActivity[ids[MAAZ]], -1868)
  assert.equal(fromActivity[ids[ABDULLAH]], 1625)
})

test('8. Insights equals Activity for the last full month and the month before', () => {
  const rows = activityRows({ expenses: plan.expenses, bills: plan.billsWithPaid, memberIds })
  const last = previousMonthKey(monthKeyOf(NOW))
  const before = previousMonthKey(last)
  for (const key of [last, before]) {
    const s = monthSummary(rows, plan.shares, me, memberIds, key)
    const monthRows = rows.filter((r) => (r.kind === 'bill' ? r.date.slice(0, 7) : monthKeyOf(r.date)) === key)
    assert.ok(monthRows.length > 0 && s.total > 0, `${key} has spending`)
    assert.equal(s.total, monthRows.reduce((a, r) => a + r.cents, 0))
    for (const c of s.categories) assert.equal(c.cents, monthRows.filter((r) => r.category === c.category).reduce((a, r) => a + r.cents, 0), `${key} ${c.category}`)
    assert.equal(s.categories.reduce((a, c) => a + c.cents, 0), s.total)
    assert.equal(s.mine, monthRows.reduce((a, r) => a + rowMyShare(r, plan.shares, me, memberIds), 0))
    assert.equal(s.categories.reduce((a, c) => a + c.pct, 0), 100)
  }
  const nov = monthSummary(rows, plan.shares, me, memberIds, last)
  assert.ok(nov.categories.some((c) => c.category === 'utilities' && c.change !== null), 'vs last month is a real number')
  assert.equal(nov.categories.some((c) => c.category === 'internet'), true)
})

test('9. alerts: overdue first, Rent not shown, plurals, due today, empty state', () => {
  const mk = (id, name, due, paidIds = []) => ({ id, name, amount_cents: 13500, due_date: due, paidIds })
  const d = (n) => todayISO(new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + n))
  const bills = [mk('a', 'Internet', d(9)), mk('b', 'Utilities', d(-1)), mk('c', 'Rent', d(4), [me]), mk('d', 'Gas', d(-2)), mk('e', 'Trash', d(0)), mk('f', 'Water', d(1))]
  const { alerts, hasOverdue } = alertsFor({ bills, userId: me, memberIds, today: TODAY })
  assert.equal(hasOverdue, true)
  assert.deepEqual(alerts.map((a) => a.title), ['Gas is 2 days overdue', 'Utilities is 1 day overdue', 'Trash is due today', 'Water is due in 1 day', 'Internet is due in 9 days'])
  assert.equal(alerts.some((a) => a.name === 'Rent'), false)
  assert.equal(alerts[0].sub, 'Your share is $27.00')
  const calmOnly = alertsFor({ bills: [mk('a', 'Internet', d(9))], userId: me, memberIds, today: TODAY })
  assert.equal(calmOnly.hasOverdue, false, 'calm alerts alone show no badge')
  const none = alertsFor({ bills: [mk('c', 'Rent', d(4), [me])], userId: me, memberIds, today: TODAY })
  assert.deepEqual(none, { alerts: [], hasOverdue: false })
})

test('10. receipt: Salsa Verde sample totals, and shares of the three who went add up to 3677 cents', () => {
  const items = SAMPLE_RECEIPT.items.map((it, i) => ({ id: i + 1, ...it }))
  assert.equal(SAMPLE_RECEIPT.merchant, 'Salsa Verde Tacos')
  assert.deepEqual(items.map((i) => i.name), ['Coca-Cola', 'Lemonade', 'Horchata', 'Quesabirria', 'Tacos Al Pastor x3', 'Tacos Asada x3'])
  const subtotal = items.reduce((s, i) => s + i.cents, 0)
  assert.equal(subtotal, 3397)
  assert.equal(taxFor(subtotal, null), 280)
  assert.equal(subtotal + taxFor(subtotal, null), 3677)
  const went = [ids[ABDULLAH], ids[ANTHONY], ids[JUAN]]
  // Try many assignments: nobody, everything to one person, mixed, and someone who did not go.
  const tries = [{}, ...went.map((w) => Object.fromEntries(items.map((i) => [i.id, w]))), { 1: went[0], 2: went[1], 4: went[2], 6: went[0] }, { 1: ids[MAAZ], 2: ids[RANIA], 3: went[1] }]
  for (const assignments of tries) {
    const r = splitReceipt({ items, assignments, attendees: went, payerId: ids[JUAN], taxCents: null })
    assert.equal(r.ok, true)
    assert.equal(r.totalCents, 3677)
    assert.equal(Object.values(r.byUser).reduce((a, b) => a + b, 0), 3677)
    assert.deepEqual(Object.keys(r.byUser).sort(), [...went].sort().filter((id) => r.byUser[id] !== undefined))
    assert.equal(r.byUser[ids[MAAZ]], undefined)
    assert.equal(r.byUser[ids[RANIA]], undefined)
  }
})

test('11. the seed has exactly the Part C expenses and bills, with no duplicates or removed names', () => {
  const names = plan.expenses.map((e) => e.description)
  assert.equal(new Set(names).size, names.length, 'no duplicate expense names')
  assert.deepEqual([...names].sort(), ['Costco run', 'HEB weekly groceries', 'Kroger groceries', 'Luigi’s dinner', 'Movie night snacks', 'Paper towels and dish soap', 'Pizza night', 'Target run', 'Trader Joe’s groceries', 'Whole Foods run'].sort())
  const all = JSON.stringify([plan.expenses, plan.bills, plan.shopping, plan.polls])
  for (const banned of ['Taco Tuesday', 'Casa ' + 'Verde', 'Water', 'Electric', 'Cleaning supplies', 'Trash bags', 'Salsa Verde']) assert.equal(all.includes(banned), false, banned)
  const current = plan.billsWithPaid.filter((b) => b.due_date >= TODAY || b.name === 'Utilities' && b.due_date === todayISO(new Date(2026, 11, 1)))
  assert.deepEqual(current.map((b) => [b.name, b.amount_cents, b.paidIds.length]).sort(), [['Internet', 7000, 2], ['Rent', 300000, 3], ['Utilities', 13500, 4]].sort())
  assert.equal(plan.bills.length, 9)
  const byName = (n) => plan.expenses.find((e) => e.description === n)
  assert.equal(byName('Pizza night').amount_cents, 3840)
  assert.equal(plan.shares.filter((s) => s.expense_id === byName('Pizza night').id).length, 2)
  assert.equal(plan.shares.find((s) => s.expense_id === byName('HEB weekly groceries').id && s.user_id === ids[ANTHONY]).share_cents, 2376)
  assert.equal(plan.shares.find((s) => s.expense_id === byName('Paper towels and dish soap').id && s.user_id === ids[RANIA]).share_cents, 477)
  const towels = plan.shopping.find((s) => s.name === 'Paper Towels')
  assert.equal(towels.expense_id, byName('Paper towels and dish soap').id, 'Shopping chip points at the expense')
  assert.equal(plan.polls.length, 2)
  assert.ok(plan.polls.some((p) => p.question === 'Which day for the monthly deep clean?' && p.created_by === ids[RANIA]))
  assert.ok(plan.polls.some((p) => p.created_by === ids[ANTHONY]) && plan.votes.length === 1)
})

test('12. rename: the old app name is gone from src, index.html, README and the manifest', () => {
  const root = new URL('..', import.meta.url).pathname
  const files = []
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.(jsx?|css|html|md|webmanifest|svg)$/.test(f)) files.push(p)
    }
  }
  walk(join(root, 'src'))
  files.push(join(root, 'index.html'), join(root, 'README.md'), join(root, 'public/manifest.webmanifest'), join(root, 'public/favicon.svg'))
  for (const f of files) assert.equal(OLD_NAME.test(readFileSync(f, 'utf8')), false, `${f} still has the old name`)
  assert.match(readFileSync(join(root, 'index.html'), 'utf8'), /%APP_NAME%/)
  assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name, 'breadmates')
})

test('donut amount text shrinks from 22px to fit the 82px limit (measured), never below 15px', () => {
  // A stand-in for canvas measuring: about 0.62em per character for this heavy font.
  const measure = (text, px) => text.length * px * 0.62
  const fit = (text) => fitFontSize({ text, measure, maxWidth: 82, start: 22, min: 15, letterSpacing: -0.5 })
  assert.equal(fit('$3,715'), 22 - Math.max(0, Math.ceil((6 * 22 * 0.62 - 3 - 82) / (6 * 0.62))))
  const wide = fit('$12,345')
  assert.ok(wide < 22 && wide >= 15)
  assert.ok(measure('$12,345', wide) - 0.5 * 7 <= 82)
  assert.equal(fit('$1,234,567,890'), 15)
  assert.equal(fit('$842'), 22)
})
