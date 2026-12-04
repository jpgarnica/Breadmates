import { useCallback, useEffect, useState } from 'react'
import { demoStamp } from './demoClock.js'
import { titleCase } from './shopping.js'
import { store } from './store.js'
import { supabase } from './supabase.js'
import { newId } from './uuid.js'
import { withBill, withBillPaid, withExpense, withItemBought, withPayments, withShoppingItem, withoutBill, withoutExpense, withoutShoppingItem } from './ledger.js'

// Tells every open page that data changed, so lists and totals refresh after a write (for example from the + sheet).
export const announceChange = () => window.dispatchEvent(new Event('payup:data'))

function check({ data, error }, label) {
  if (error) throw new Error(`${label}: ${error.message}`)
  return data
}

export async function fetchLedger(householdId) {
  const expenses = check(
    await supabase.from('expenses').select('*').eq('household_id', householdId).order('created_at', { ascending: false }),
    'Loading expenses'
  )
  const ids = expenses.map((e) => e.id)
  const shares = ids.length
    ? check(await supabase.from('expense_shares').select('*').in('expense_id', ids), 'Loading shares')
    : []
  const payments = check(
    await supabase.from('payments').select('*').eq('household_id', householdId).order('created_at', { ascending: false }),
    'Loading payments'
  )
  const disputes = check(await supabase.from('expense_disputes').select('expense_id, user_id, reason, status'), 'Loading disputes')
  return { expenses, shares, payments, disputes }
}

// Everything the shared store holds, in one fetch.
export async function fetchAll(householdId) {
  const ledger = await fetchLedger(householdId)
  const bills = await fetchBills(householdId)
  const shopping = (await fetchShopping(householdId)).items
  return { ...ledger, bills, shopping }
}

export async function deleteExpense(expenseId) {
  await store.write((d) => withoutExpense(d, expenseId), async () => check(await supabase.from('expenses').delete().eq('id', expenseId), 'Deleting expense'))
}

// Saves a dispute: the reason, an optional note, and the suggestion that was shown.
export async function submitDispute({ expenseId, userId, reason, note, suggestion }) {
  check(
    await supabase.from('expense_disputes').insert({ expense_id: expenseId, user_id: userId, reason, note: note || null, ai_suggestion: suggestion || null, status: 'open', created_at: demoStamp() }),
    'Saving dispute'
  )
  announceChange()
}

// Builds the rows for one expense (ids made here so the screen can show it before the database answers).
function expenseRows({ householdId, userId, description, amountCents, paidBy, category, source, shares }) {
  const total = shares.reduce((sum, s) => sum + s.cents, 0)
  if (total !== amountCents) throw new Error('The shares do not add up to the total amount.')
  const expense = {
    id: newId(),
    household_id: householdId,
    description,
    amount_cents: amountCents,
    paid_by: paidBy,
    category,
    source: source ?? 'manual',
    created_by: userId,
    created_at: demoStamp(),
  }
  const shareRows = shares.map((s) => ({ id: newId(), expense_id: expense.id, user_id: s.userId, share_cents: s.cents, item_name: s.itemName ?? null }))
  return { expense, shareRows }
}

async function saveExpense({ expense, shareRows }) {
  check(await supabase.from('expenses').insert(expense), 'Saving expense')
  const { error } = await supabase.from('expense_shares').insert(shareRows)
  if (error) {
    await supabase.from('expenses').delete().eq('id', expense.id) // undo the half-saved expense
    throw new Error(`Saving shares: ${error.message}`)
  }
}

// shares: [{ userId, cents, itemName? }]. Shares must add up to amountCents.
export async function addExpense(input) {
  const rows = expenseRows(input)
  await store.write((d) => withExpense(d, rows.expense, rows.shareRows), () => saveExpense(rows))
  return rows.expense
}

// Records settle-ups. Records rows only, no money moves. payments: [{ householdId, fromUser, toUser, amountCents }]
export async function recordPayments(payments) {
  const rows = payments.map((p) => ({ id: newId(), household_id: p.householdId, from_user: p.fromUser, to_user: p.toUser, amount_cents: p.amountCents, created_at: demoStamp() }))
  if (rows.length === 0) return
  await store.write((d) => withPayments(d, rows), async () => check(await supabase.from('payments').insert(rows), 'Recording payment'))
}
export const recordPayment = (p) => recordPayments([p])

// Small loading hook: const { data, loading, error, reload } = useAsync(fn, deps)
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: '' })

  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }))
    try {
      const data = await fn()
      setState({ data, loading: false, error: '' })
    } catch (err) {
      setState({ data: null, loading: false, error: err.message || 'Something went wrong.' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    run()
  }, [run])

  // Refresh when another part of the app saves something.
  useEffect(() => {
    window.addEventListener('payup:data', run)
    return () => window.removeEventListener('payup:data', run)
  }, [run])

  return { ...state, reload: run }
}

// ---- Shopping list (no shared pool: we removed it on purpose, expenses already cover shared money) ----

export async function fetchShopping(householdId) {
  const items = check(
    await supabase.from('shopping_items').select('*').eq('household_id', householdId).order('created_at', { ascending: true }),
    'Loading shopping list'
  )
  return { items }
}

export async function addShoppingItem({ householdId, userId, name, forUserIds }) {
  const item = { id: newId(), household_id: householdId, name: titleCase(name), added_by: userId, for_user_ids: forUserIds ?? null, bought: false, bought_by: null, price_cents: null, expense_id: null, created_at: demoStamp() }
  await store.write((d) => withShoppingItem(d, item), async () => check(await supabase.from('shopping_items').insert(item), 'Adding item'))
}

export async function removeShoppingItem(itemId) {
  await store.write((d) => withoutShoppingItem(d, itemId), async () => check(await supabase.from('shopping_items').delete().eq('id', itemId), 'Removing item'))
}

// Buying an item makes a normal expense through the same addExpense path as every other expense (so every balance,
// the Activity list and Insights update), split equally between the item's people, then marks the item bought.
export async function buyShoppingItem({ householdId, userId, item, buyerId, amountCents, shares, category }) {
  const rows = expenseRows({ householdId, userId, description: item.name, amountCents, paidBy: buyerId, category, source: 'shopping', shares })
  const patch = { bought_by: buyerId, price_cents: amountCents, expense_id: rows.expense.id }
  await store.write(
    (d) => withItemBought(withExpense(d, rows.expense, rows.shareRows), item.id, patch),
    async () => {
      await saveExpense(rows)
      check(await supabase.from('shopping_items').update({ bought: true, ...patch }).eq('id', item.id), 'Marking bought')
    }
  )
  return rows.expense
}

// ---- Bills and reminders ----

// Bills, each with `paidIds`: the roommates who have paid their share.
export async function fetchBills(householdId) {
  const bills = check(
    await supabase.from('bills').select('*').eq('household_id', householdId).order('due_date', { ascending: true }),
    'Loading bills'
  )
  if (bills.length === 0) return bills
  const rows = check(
    await supabase.from('bill_payments').select('*').in('bill_id', bills.map((b) => b.id)),
    'Loading who has paid'
  )
  return bills.map((b) => {
    const paid = rows.filter((r) => r.bill_id === b.id && r.status === 'paid')
    return { ...b, paidIds: paid.map((r) => r.user_id), paidAt: Object.fromEntries(paid.filter((r) => r.paid_at).map((r) => [r.user_id, r.paid_at])) }
  })
}

// Records that one roommate has paid their share of a bill (inserts or updates their row). Stamped with today's (demo clock) time.
export async function markBillSharePaid(billId, userId) {
  const paid = { status: 'paid', paid_at: demoStamp() }
  await store.write(
    (d) => withBillPaid(d, billId, userId, paid.paid_at),
    async () => {
      const existing = check(await supabase.from('bill_payments').select('id').eq('bill_id', billId).eq('user_id', userId), 'Checking bill')
      if (existing.length) check(await supabase.from('bill_payments').update(paid).eq('id', existing[0].id), 'Marking your share paid')
      else check(await supabase.from('bill_payments').insert({ bill_id: billId, user_id: userId, ...paid }), 'Marking your share paid')
    }
  )
}

export async function addBill({ householdId, name, amountCents, dueDate, recurrence }) {
  const bill = { id: newId(), household_id: householdId, name, amount_cents: amountCents, due_date: dueDate, recurrence, created_at: demoStamp() }
  await store.write((d) => withBill(d, bill), async () => check(await supabase.from('bills').insert(bill), 'Adding bill'))
}

export async function deleteBill(billId) {
  await store.write((d) => withoutBill(d, billId), async () => check(await supabase.from('bills').delete().eq('id', billId), 'Deleting bill'))
}

// ---- Voting ----

export async function fetchPolls(householdId) {
  const polls = check(
    await supabase.from('polls').select('*').eq('household_id', householdId).order('created_at', { ascending: false }),
    'Loading polls'
  )
  const ids = polls.map((p) => p.id)
  const votes = ids.length ? check(await supabase.from('votes').select('*').in('poll_id', ids), 'Loading votes') : []
  return { polls, votes }
}

export async function createPoll({ householdId, userId, question, options }) {
  check(await supabase.from('polls').insert({ household_id: householdId, question, options, created_by: userId, created_at: demoStamp() }), 'Creating poll')
}

// One vote per person per poll. Voting again changes the vote.
export async function castVote({ pollId, userId, optionIndex }) {
  const { error } = await supabase
    .from('votes')
    .upsert({ poll_id: pollId, user_id: userId, option_index: optionIndex, created_at: demoStamp() }, { onConflict: 'poll_id,user_id' })
  if (error) {
    if (/row-level security/i.test(error.message)) throw new Error('This poll is closed, so votes can no longer change.')
    throw new Error(`Saving vote: ${error.message}`)
  }
}

export async function deletePoll(pollId) {
  check(await supabase.from('polls').delete().eq('id', pollId), 'Deleting poll')
  announceChange()
}

export async function closePoll(pollId) {
  check(await supabase.from('polls').update({ status: 'closed' }).eq('id', pollId), 'Closing poll')
}

// ---- Emergency fund (all contributions are simulated) ----

export async function fetchFund(householdId) {
  const household = check(
    await supabase.from('households').select('id, name, fund_goal_cents').eq('id', householdId).single(),
    'Loading fund goal'
  )
  const plans = check(await supabase.from('fund_plans').select('*').eq('household_id', householdId), 'Loading plans')
  const contributions = check(
    await supabase.from('fund_contributions').select('*').eq('household_id', householdId).order('created_at', { ascending: false }),
    'Loading contributions'
  )
  return { goalCents: household.fund_goal_cents, plans, contributions }
}

export async function setFundGoal(householdId, goalCents) {
  check(await supabase.from('households').update({ fund_goal_cents: goalCents }).eq('id', householdId), 'Saving goal')
}

export async function savePlan({ householdId, userId, amountCents, frequency, nextDue }) {
  check(
    await supabase
      .from('fund_plans')
      .upsert({ household_id: householdId, user_id: userId, amount_cents: amountCents, frequency, next_due: nextDue }, { onConflict: 'household_id,user_id' }),
    'Saving plan'
  )
}

export async function removePlan(householdId, userId) {
  check(await supabase.from('fund_plans').delete().eq('household_id', householdId).eq('user_id', userId), 'Removing plan')
}

// Records a simulated contribution. If the person has a plan, it moves to the next due date.
export async function contributeToFund({ householdId, userId, amountCents, plan, nextDue }) {
  check(
    await supabase.from('fund_contributions').insert({ household_id: householdId, user_id: userId, amount_cents: amountCents, created_at: demoStamp() }),
    'Recording contribution'
  )
  if (plan && nextDue) {
    check(
      await supabase.from('fund_plans').update({ next_due: nextDue }).eq('household_id', householdId).eq('user_id', userId),
      'Updating plan'
    )
  }
}

// ---- Direct messages ----

// Every message I sent or received (the database only returns my own).
export async function fetchMessages(userId) {
  const rows = check(await supabase.from('messages').select('*').order('created_at', { ascending: true }), 'Loading messages')
  return rows.filter((m) => m.sender_id === userId || m.recipient_id === userId)
}

export async function sendMessage({ senderId, recipientId, body }) {
  check(await supabase.from('messages').insert({ sender_id: senderId, recipient_id: recipientId, body, created_at: demoStamp(), read_at: null }), 'Sending message')
  announceChange()
}

// Marks every unread message from one person to me as read.
export async function markThreadRead({ userId, otherId, messages }) {
  const ids = messages.filter((m) => m.recipient_id === userId && m.sender_id === otherId && !m.read_at).map((m) => m.id)
  if (ids.length === 0) return
  check(await supabase.from('messages').update({ read_at: demoStamp() }).in('id', ids), 'Marking messages read')
  announceChange()
}
