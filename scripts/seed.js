import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { secretKeyProblem } from '../src/lib/keys.js'
import { splitEvenly } from '../src/lib/money.js'
import { HOUSEHOLD_NAME, HOUSEHOLD_UNIT, ROOMMATES, roommateEmail } from '../src/lib/roommates.js'

// Names come from src/lib/roommates.js, the one place to rename them. The sample data below
// refers to people by position in that list, so renaming never breaks the seed.
const [JUAN, ANTHONY, RANIA, MAAZ, ABDULLAH] = ROOMMATES

const url = process.env.VITE_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const password = process.env.DEMO_PASSWORD
const reset = process.argv.includes('--reset')

if (!url || !serviceKey || !password || url.includes('your-project')) {
  console.error('Fill in VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DEMO_PASSWORD in .env first.')
  process.exit(1)
}

if (ROOMMATES.length !== 5 || new Set(ROOMMATES.map((n) => n.toLowerCase())).size !== 5) {
  console.error('src/lib/roommates.js must list exactly 5 different names.')
  process.exit(1)
}

const keyProblem = secretKeyProblem(serviceKey)
if (keyProblem) {
  console.error(keyProblem)
  process.exit(1)
}

// Works with the new secret key (sb_secret_...) or the old service_role key.
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

function check(result, label) {
  if (result.error) throw new Error(`${label}: ${result.error.message}`)
  return result.data
}

const emailFor = roommateEmail
const dayOffset = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}
const daysAgoIso = (days) => new Date(Date.now() - days * 86400000).toISOString()

// A timestamp on a given day of this month (monthsBack 0) or last month (monthsBack 1). The day is limited to the
// month's length, and for this month to today, so nothing is dated in the future. `seq` keeps same-day rows in order.
const now = new Date()
let seq = 0
function onDay(monthsBack, day) {
  const last = new Date(now.getFullYear(), now.getMonth() - monthsBack + 1, 0).getDate()
  let d = Math.min(day, last)
  if (monthsBack === 0) d = Math.min(d, now.getDate())
  const at = new Date(now.getFullYear(), now.getMonth() - monthsBack, d, 9, ++seq)
  return new Date(Math.min(at.getTime(), Date.now() - 60000)).toISOString()
}

// ---------------------------------------------------------------------------
// Row builders. Every insert below sets EVERY column explicitly, including the NOT NULL ones.
// Why: PostgREST fills any column missing from a row with NULL when it inserts several rows at once
// (it does not use the column default), so a row that leaves out "bought" fails on a real database.
// These builders make that impossible: a column can only be left out here, in one place.
// ---------------------------------------------------------------------------
const nowIso = () => new Date().toISOString()
const rows = {
  household: ({ name, unit, fundGoalCents }) => ({ id: randomUUID(), name, unit, fund_goal_cents: fundGoalCents, created_at: nowIso() }),
  member: ({ userId, householdId, displayName }) => ({ user_id: userId, household_id: householdId, display_name: displayName, created_at: nowIso() }),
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
  shoppingItem: ({ householdId, name, addedBy, boughtBy = null, priceCents = null }) => ({
    id: randomUUID(),
    household_id: householdId,
    name,
    added_by: addedBy,
    bought: boughtBy !== null,
    price_cents: priceCents,
    bought_by: boughtBy,
    paid_from_pool: false, // the shared pool was removed. Old databases still have this NOT NULL column.
    expense_id: null,
    created_at: nowIso(),
  }),
  bill: ({ householdId, name, cents, dueDate, recurrence }) => ({ id: randomUUID(), household_id: householdId, name, amount_cents: cents, due_date: dueDate, recurrence, created_at: nowIso() }),
  billPayment: ({ billId, userId, paid }) => ({ id: randomUUID(), bill_id: billId, user_id: userId, status: paid ? 'paid' : 'unpaid', paid_at: paid ? daysAgoIso(1) : null }),
  poll: ({ householdId, question, options, createdBy }) => ({ id: randomUUID(), household_id: householdId, question, options, status: 'open', created_by: createdBy, created_at: nowIso() }),
  vote: ({ pollId, userId, optionIndex }) => ({ poll_id: pollId, user_id: userId, option_index: optionIndex, created_at: nowIso() }),
  fundPlan: ({ householdId, userId, cents, frequency, nextDue }) => ({ household_id: householdId, user_id: userId, amount_cents: cents, frequency, next_due: nextDue }),
  fundContribution: ({ householdId, userId, cents }) => ({ id: randomUUID(), household_id: householdId, user_id: userId, amount_cents: cents, created_at: nowIso() }),
}

// Earlier versions used these roommates and this household. seed:reset removes them and their data.
const LEGACY_ROOMMATES = ['Maya', 'Dev']
const LEGACY_HOUSEHOLDS = ['Maple Street Apartment']

async function cleanLegacy() {
  // Households first: deleting one removes its expenses, bills, polls and so on, so the users can then be deleted.
  for (const name of LEGACY_HOUSEHOLDS) {
    const old = check(await db.from('households').select('id').eq('name', name), 'find old household')
    for (const h of old) check(await db.from('households').delete().eq('id', h.id), 'delete old household')
  }
  const list = check(await db.auth.admin.listUsers({ page: 1, perPage: 1000 }), 'listUsers')
  const current = new Set(ROOMMATES.map(emailFor))
  const legacy = new Set(LEGACY_ROOMMATES.map(emailFor))
  for (const u of list.users) {
    if (legacy.has(u.email) && !current.has(u.email)) check(await db.auth.admin.deleteUser(u.id), `delete ${u.email}`)
  }
}

async function ensureUsers() {
  const list = check(await db.auth.admin.listUsers({ page: 1, perPage: 1000 }), 'listUsers')
  const byEmail = new Map(list.users.map((u) => [u.email, u]))
  const ids = {}
  for (const name of ROOMMATES) {
    const email = emailFor(name)
    let user = byEmail.get(email)
    if (!user) {
      user = check(
        await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } }),
        `createUser ${name}`
      ).user
    } else {
      check(await db.auth.admin.updateUserById(user.id, { password }), `updateUser ${name}`)
    }
    ids[name] = user.id
  }
  return ids
}

async function ensureHousehold() {
  const existing = check(await db.from('households').select('id').eq('name', HOUSEHOLD_NAME), 'find household')
  if (existing.length && reset) {
    for (const h of existing) check(await db.from('households').delete().eq('id', h.id), 'delete household')
  } else if (existing.length) {
    return { id: existing[0].id, fresh: false }
  }
  const row = check(
    await db.from('households').insert(rows.household({ name: HOUSEHOLD_NAME, unit: HOUSEHOLD_UNIT, fundGoalCents: 100000 })).select('id').single(),
    'create household'
  )
  return { id: row.id, fresh: true }
}

async function seedData(householdId, ids) {
  const everyone = ROOMMATES
  check(
    await db.from('members').upsert(
      ROOMMATES.map((name) => rows.member({ userId: ids[name], householdId, displayName: name }))
    ),
    'members'
  )

  async function addExpense({ description, cents, payer, category, people, at }) {
    const exp = check(
      await db
        .from('expenses')
        .insert(rows.expense({ householdId, description, cents, paidBy: ids[payer], category, createdAt: at }))
        .select('id')
        .single(),
      `expense ${description}`
    )
    const shares = splitEvenly(cents, people.map((n) => ids[n])).map((s) => rows.share({ expenseId: exp.id, userId: s.userId, cents: s.cents }))
    check(await db.from('expense_shares').insert(shares), `shares ${description}`)
  }

  // Last month: enough variety (and a rent payment) that "vs last month" has real numbers to compare.
  const last = (day) => onDay(1, day)
  await addExpense({ description: 'Rent', cents: 300000, payer: RANIA, category: 'rent', people: everyone, at: last(1) })
  await addExpense({ description: 'Kroger groceries', cents: 8743, payer: MAAZ, category: 'groceries', people: everyone, at: last(5) })
  await addExpense({ description: 'Electric bill', cents: 13250, payer: JUAN, category: 'utilities', people: everyone, at: last(8) })
  await addExpense({ description: 'Internet (Fiber)', cents: 7000, payer: ANTHONY, category: 'utilities', people: everyone, at: last(10) })
  await addExpense({ description: 'HEB weekly groceries', cents: 11476, payer: ANTHONY, category: 'groceries', people: everyone, at: last(12) })
  await addExpense({ description: 'Pizza night', cents: 5640, payer: ABDULLAH, category: 'dining', people: [ABDULLAH, RANIA, MAAZ, ANTHONY], at: last(14) })
  await addExpense({ description: 'Paper towels and dish soap', cents: 2389, payer: RANIA, category: 'household', people: everyone, at: last(16) })
  await addExpense({ description: 'Costco run', cents: 15650, payer: ABDULLAH, category: 'groceries', people: everyone, at: last(19) })
  await addExpense({ description: 'Taco Tuesday', cents: 4210, payer: JUAN, category: 'dining', people: [JUAN, MAAZ, ABDULLAH], at: last(22) })
  await addExpense({ description: 'Cleaning supplies', cents: 3125, payer: MAAZ, category: 'household', people: everyone, at: last(26) })

  // This month, up to today.
  const thisMonth = (day) => onDay(0, day)
  await addExpense({ description: 'Rent', cents: 300000, payer: RANIA, category: 'rent', people: everyone, at: thisMonth(1) })
  await addExpense({ description: 'Electric bill', cents: 14218, payer: JUAN, category: 'utilities', people: everyone, at: thisMonth(1) })
  await addExpense({ description: 'Internet (Fiber)', cents: 7000, payer: ANTHONY, category: 'utilities', people: everyone, at: thisMonth(1) })
  await addExpense({ description: 'Water bill', cents: 4820, payer: RANIA, category: 'utilities', people: everyone, at: thisMonth(1) })
  await addExpense({ description: 'Kroger groceries', cents: 9340, payer: MAAZ, category: 'groceries', people: everyone, at: thisMonth(1) })
  await addExpense({ description: 'HEB weekly groceries', cents: 11876, payer: ANTHONY, category: 'groceries', people: everyone, at: thisMonth(2) })
  await addExpense({ description: 'Pizza night', cents: 6420, payer: ABDULLAH, category: 'dining', people: [ABDULLAH, RANIA, MAAZ, ANTHONY], at: thisMonth(2) })
  await addExpense({ description: 'Paper towels and dish soap', cents: 2389, payer: RANIA, category: 'household', people: everyone, at: thisMonth(2) })
  await addExpense({ description: 'Trash bags and sponges', cents: 1875, payer: MAAZ, category: 'household', people: everyone, at: thisMonth(3) })
  await addExpense({ description: 'Taco Tuesday', cents: 4210, payer: JUAN, category: 'dining', people: [JUAN, MAAZ, ABDULLAH], at: thisMonth(3) })

  check(
    await db.from('payments').insert([
      rows.payment({ householdId, from: ids[ABDULLAH], to: ids[MAAZ], cents: 2000, createdAt: daysAgoIso(5) }),
      rows.payment({ householdId, from: ids[RANIA], to: ids[JUAN], cents: 1500, createdAt: daysAgoIso(2) }),
    ]),
    'payments'
  )

  check(
    await db.from('shopping_items').insert([
      rows.shoppingItem({ householdId, name: 'Laundry detergent', addedBy: ids[RANIA] }),
      rows.shoppingItem({ householdId, name: 'Trash bags', addedBy: ids[JUAN] }),
      rows.shoppingItem({ householdId, name: 'Coffee filters', addedBy: ids[MAAZ] }),
      rows.shoppingItem({ householdId, name: 'Dish sponges', addedBy: ids[ANTHONY], boughtBy: ids[ANTHONY], priceCents: 645 }),
    ]),
    'shopping items'
  )

  const bills = check(
    await db
      .from('bills')
      .insert([
        rows.bill({ householdId, name: 'Rent', cents: 300000, dueDate: dayOffset(3), recurrence: 'monthly' }),
        rows.bill({ householdId, name: 'Electric', cents: 13500, dueDate: dayOffset(-2), recurrence: 'monthly' }),
        rows.bill({ householdId, name: 'Internet', cents: 7000, dueDate: dayOffset(9), recurrence: 'monthly' }),
      ])
      .select('id, name'),
    'bills'
  )

  // Who has paid their share of each bill: a mix, so every card shows paid and unpaid roommates.
  const paidBy = { Rent: [RANIA, JUAN, MAAZ], Electric: [JUAN, ANTHONY], Internet: [ANTHONY, JUAN, RANIA, MAAZ] }
  const billPayments = bills.flatMap((bill) =>
    ROOMMATES.map((name) => {
      const paid = (paidBy[bill.name] ?? []).includes(name)
      return rows.billPayment({ billId: bill.id, userId: ids[name], paid })
    })
  )
  check(await db.from('bill_payments').insert(billPayments), 'bill payments')

  const poll = check(
    await db
      .from('polls')
      .insert(
        rows.poll({
          householdId,
          question: 'The washing machine is making a loud noise. What should we do?',
          options: ['Fix it ourselves', 'Call maintenance', 'Leave it for now'],
          createdBy: ids[ANTHONY],
        })
      )
      .select('id')
      .single(),
    'poll'
  )
  check(await db.from('votes').insert(rows.vote({ pollId: poll.id, userId: ids[ANTHONY], optionIndex: 1 })), 'vote')

  check(
    await db.from('fund_plans').insert([
      rows.fundPlan({ householdId, userId: ids[MAAZ], cents: 2500, frequency: 'monthly', nextDue: dayOffset(5) }),
      rows.fundPlan({ householdId, userId: ids[JUAN], cents: 1000, frequency: 'weekly', nextDue: dayOffset(3) }),
    ]),
    'fund plans'
  )
  check(
    await db.from('fund_contributions').insert([
      rows.fundContribution({ householdId, userId: ids[MAAZ], cents: 2500 }),
      rows.fundContribution({ householdId, userId: ids[JUAN], cents: 1000 }),
      rows.fundContribution({ householdId, userId: ids[ABDULLAH], cents: 2000 }),
    ]),
    'fund contributions'
  )
}

try {
  if (reset) await cleanLegacy()
  const ids = await ensureUsers()
  const household = await ensureHousehold()
  if (household.fresh) {
    await seedData(household.id, ids)
    console.log(`Seeded "${HOUSEHOLD_NAME}" with ${ROOMMATES.length} roommates.`)
  } else {
    console.log(`"${HOUSEHOLD_NAME}" already exists. Run "npm run seed:reset" to wipe and reseed.`)
  }
  console.log(`Demo logins: ${ROOMMATES.map(emailFor).join(', ')}`)
} catch (err) {
  console.error('Seed failed:', err.message)
  process.exit(1)
}
