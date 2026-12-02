import 'dotenv/config'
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
    await db.from('households').insert({ name: HOUSEHOLD_NAME, unit: HOUSEHOLD_UNIT, fund_goal_cents: 100000 }).select('id').single(),
    'create household'
  )
  return { id: row.id, fresh: true }
}

async function seedData(householdId, ids) {
  const everyone = ROOMMATES
  check(
    await db.from('members').upsert(
      ROOMMATES.map((name) => ({ user_id: ids[name], household_id: householdId, display_name: name }))
    ),
    'members'
  )

  async function addExpense({ description, cents, payer, category, people, daysAgo }) {
    const exp = check(
      await db
        .from('expenses')
        .insert({
          household_id: householdId,
          description,
          amount_cents: cents,
          paid_by: ids[payer],
          category,
          source: 'seed',
          created_by: ids[payer],
          created_at: daysAgoIso(daysAgo),
        })
        .select('id')
        .single(),
      `expense ${description}`
    )
    const shares = splitEvenly(cents, people.map((n) => ids[n])).map((s) => ({
      expense_id: exp.id,
      user_id: s.userId,
      share_cents: s.cents,
    }))
    check(await db.from('expense_shares').insert(shares), `shares ${description}`)
  }

  await addExpense({ description: 'Kroger groceries', cents: 8743, payer: MAAZ, category: 'groceries', people: everyone, daysAgo: 12 })
  await addExpense({ description: 'Electric bill (October)', cents: 13250, payer: JUAN, category: 'utilities', people: everyone, daysAgo: 10 })
  await addExpense({ description: 'Internet (Fiber)', cents: 7000, payer: ANTHONY, category: 'utilities', people: everyone, daysAgo: 9 })
  await addExpense({ description: 'Pizza night', cents: 5640, payer: ABDULLAH, category: 'dining', people: [ABDULLAH, RANIA, MAAZ, ANTHONY], daysAgo: 7 })
  await addExpense({ description: 'Paper towels and dish soap', cents: 2389, payer: RANIA, category: 'household', people: everyone, daysAgo: 6 })
  await addExpense({ description: 'HEB weekly groceries', cents: 11476, payer: ANTHONY, category: 'groceries', people: everyone, daysAgo: 4 })
  await addExpense({ description: 'Water bill', cents: 4820, payer: RANIA, category: 'utilities', people: everyone, daysAgo: 3 })
  await addExpense({ description: 'Taco Tuesday', cents: 4210, payer: JUAN, category: 'dining', people: [JUAN, MAAZ, ABDULLAH], daysAgo: 1 })

  check(
    await db.from('payments').insert([
      { household_id: householdId, from_user: ids[ABDULLAH], to_user: ids[MAAZ], amount_cents: 2000, created_at: daysAgoIso(5) },
      { household_id: householdId, from_user: ids[RANIA], to_user: ids[JUAN], amount_cents: 1500, created_at: daysAgoIso(2) },
    ]),
    'payments'
  )

  check(
    await db.from('shopping_items').insert([
      { household_id: householdId, name: 'Laundry detergent', added_by: ids[RANIA] },
      { household_id: householdId, name: 'Trash bags', added_by: ids[JUAN] },
      { household_id: householdId, name: 'Coffee filters', added_by: ids[MAAZ] },
    ]),
    'shopping items'
  )
  check(
    await db.from('pool_ledger').insert([
      { household_id: householdId, user_id: ids[MAAZ], amount_cents: 4000, note: 'Contribution' },
      { household_id: householdId, user_id: ids[ABDULLAH], amount_cents: 2000, note: 'Contribution' },
    ]),
    'pool ledger'
  )

  check(
    await db.from('bills').insert([
      { household_id: householdId, name: 'Rent', amount_cents: 300000, due_date: dayOffset(2), recurrence: 'monthly' },
      { household_id: householdId, name: 'Electric', amount_cents: 13500, due_date: dayOffset(-1), recurrence: 'monthly' },
      { household_id: householdId, name: 'Internet', amount_cents: 7000, due_date: dayOffset(9), recurrence: 'monthly' },
    ]),
    'bills'
  )

  const poll = check(
    await db
      .from('polls')
      .insert({
        household_id: householdId,
        question: 'The washing machine is making a loud noise. What should we do?',
        options: ['Fix it ourselves', 'Call maintenance', 'Leave it for now'],
        created_by: ids[ANTHONY],
      })
      .select('id')
      .single(),
    'poll'
  )
  check(await db.from('votes').insert({ poll_id: poll.id, user_id: ids[ANTHONY], option_index: 1 }), 'vote')

  check(
    await db.from('fund_plans').insert([
      { household_id: householdId, user_id: ids[MAAZ], amount_cents: 2500, frequency: 'monthly', next_due: dayOffset(5) },
      { household_id: householdId, user_id: ids[JUAN], amount_cents: 1000, frequency: 'weekly', next_due: dayOffset(3) },
    ]),
    'fund plans'
  )
  check(
    await db.from('fund_contributions').insert([
      { household_id: householdId, user_id: ids[MAAZ], amount_cents: 2500 },
      { household_id: householdId, user_id: ids[JUAN], amount_cents: 1000 },
      { household_id: householdId, user_id: ids[ABDULLAH], amount_cents: 2000 },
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
