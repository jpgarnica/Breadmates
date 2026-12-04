import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { secretKeyProblem } from '../src/lib/keys.js'
import { todayISO } from '../src/lib/bills.js'
import { demoStamp } from '../src/lib/demoClock.js'
import { homeNumbers } from '../src/lib/home.js'
import { buildSeedPlan, rows } from './seedPlan.js'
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

// Earlier versions used these roommates and this household. seed:reset removes them and their data.
const LEGACY_ROOMMATES = ['Maya', 'Dev']
const LEGACY_HOUSEHOLDS = ['Maple Street Apartment', 'Comet Common Apartments']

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
    await db.from('households').insert(rows.household({ name: HOUSEHOLD_NAME, unit: HOUSEHOLD_UNIT, fundGoalCents: 100000, createdAt: demoStamp() })).select('id').single(),
    'create household'
  )
  return { id: row.id, fresh: true }
}

async function seedData(householdId, ids) {
  check(
    await db.from('members').upsert(ROOMMATES.map((name) => rows.member({ userId: ids[name], householdId, displayName: name, createdAt: demoStamp() }))),
    'members'
  )
  const plan = buildSeedPlan({ householdId, ids, householdName: HOUSEHOLD_NAME, householdUnit: HOUSEHOLD_UNIT })
  check(await db.from('expenses').insert(plan.expenses), 'expenses')
  check(await db.from('expense_shares').insert(plan.shares), 'expense shares')
  check(await db.from('payments').insert(plan.payments), 'settlement payments')
  check(await db.from('shopping_items').insert(plan.shopping), 'shopping items')
  check(await db.from('bills').insert(plan.bills), 'bills')
  check(await db.from('bill_payments').insert(plan.billPayments), 'bill payments')
  check(await db.from('polls').insert(plan.polls), 'polls')
  check(await db.from('votes').insert(plan.votes), 'votes')
  check(await db.from('fund_plans').insert(plan.fundPlans), 'fund plans')
  check(await db.from('fund_contributions').insert(plan.fundContributions), 'fund contributions')
  check(await db.from('messages').insert(plan.messages), 'messages')
  return { plan, ids }
}

// What Home shows for Juan, from the app's own functions and the rows just inserted.
function printHome({ plan, ids }) {
  const memberIds = ROOMMATES.map((n) => ids[n])
  const nameOf = (id) => ROOMMATES.find((n) => ids[n] === id)
  const n = homeNumbers({ meId: ids[JUAN], memberIds, expenses: plan.expenses, shares: plan.shares, payments: plan.payments, bills: plan.billsWithPaid, today: todayISO() })
  const d = (c) => `$${(Math.abs(c) / 100).toFixed(2)}`
  console.log(`Home for ${JUAN}: You owe ${d(n.owe)}, Owed to you ${d(n.owed)}, Overdue bills ${d(n.overdue)}, Big number ${n.total < 0 ? '-' : ''}${d(n.total)}`)
  console.log(`Who pays: ${JUAN} owes ${n.iOwe.map((p) => `${nameOf(p.userId)} ${d(p.cents)}`).join(', ') || 'nobody'}. Owed to ${JUAN}: ${Object.entries(n.balances).filter(([, c]) => c > 0).map(([id, c]) => `${nameOf(id)} ${d(c)}`).join(', ') || 'nobody'}`)
}

try {
  if (reset) await cleanLegacy()
  const ids = await ensureUsers()
  // Messages belong to people, not to the household, so deleting the household does not clear them. Clear them on a reset.
  if (reset) check(await db.from('messages').delete().in('sender_id', Object.values(ids)), 'clear old messages')
  const household = await ensureHousehold()
  if (household.fresh) {
    printHome(await seedData(household.id, ids))
    console.log(`Seeded "${HOUSEHOLD_NAME}" with ${ROOMMATES.length} roommates.`)
  } else {
    console.log(`"${HOUSEHOLD_NAME}" already exists. Run "npm run seed:reset" to wipe and reseed.`)
  }
  console.log(`Demo logins: ${ROOMMATES.map(emailFor).join(', ')}`)
} catch (err) {
  console.error('Seed failed:', err.message)
  process.exit(1)
}
