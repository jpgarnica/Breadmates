import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase.js'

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

export async function deleteExpense(expenseId) {
  check(await supabase.from('expenses').delete().eq('id', expenseId), 'Deleting expense')
  announceChange()
}

// Saves a dispute: the reason, an optional note, and the suggestion that was shown.
export async function submitDispute({ expenseId, userId, reason, note, suggestion }) {
  check(
    await supabase.from('expense_disputes').insert({ expense_id: expenseId, user_id: userId, reason, note: note || null, ai_suggestion: suggestion || null, status: 'open' }),
    'Saving dispute'
  )
  announceChange()
}

// shares: [{ userId, cents, itemName? }]. Shares must add up to amountCents.
export async function addExpense({ householdId, userId, description, amountCents, paidBy, category, source, shares }) {
  const total = shares.reduce((sum, s) => sum + s.cents, 0)
  if (total !== amountCents) throw new Error('The shares do not add up to the total amount.')

  const expense = check(
    await supabase
      .from('expenses')
      .insert({
        household_id: householdId,
        description,
        amount_cents: amountCents,
        paid_by: paidBy,
        category,
        source: source ?? 'manual',
        created_by: userId,
      })
      .select('*')
      .single(),
    'Saving expense'
  )
  const rows = shares.map((s) => ({
    expense_id: expense.id,
    user_id: s.userId,
    share_cents: s.cents,
    item_name: s.itemName ?? null,
  }))
  const { error } = await supabase.from('expense_shares').insert(rows)
  if (error) {
    await supabase.from('expenses').delete().eq('id', expense.id) // undo the half-saved expense
    throw new Error(`Saving shares: ${error.message}`)
  }
  announceChange()
  return expense
}

// Simulated settle-up. Records a row only. No money moves.
export async function recordPayment({ householdId, fromUser, toUser, amountCents }) {
  check(
    await supabase
      .from('payments')
      .insert({ household_id: householdId, from_user: fromUser, to_user: toUser, amount_cents: amountCents }),
    'Recording payment'
  )
  announceChange()
}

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

export async function addShoppingItem({ householdId, userId, name }) {
  check(await supabase.from('shopping_items').insert({ household_id: householdId, name, added_by: userId }), 'Adding item')
}

export async function removeShoppingItem(itemId) {
  check(await supabase.from('shopping_items').delete().eq('id', itemId), 'Removing item')
}

// Check an item off (bought) or put it back on the list.
export async function setItemBought(item, bought, userId) {
  const patch = bought ? { bought: true, bought_by: userId } : { bought: false, bought_by: null, price_cents: null }
  check(await supabase.from('shopping_items').update(patch).eq('id', item.id), 'Updating item')
  announceChange()
}

// Turn a bought item into a normal expense in the shared list, and remember which expense it became.
export async function convertItemToExpense({ householdId, userId, item, description, amountCents, paidBy, category, shares }) {
  const expense = await addExpense({ householdId, userId, description, amountCents, paidBy, category, source: 'manual', shares })
  check(await supabase.from('shopping_items').update({ price_cents: amountCents, expense_id: expense.id }).eq('id', item.id), 'Linking item to its expense')
  announceChange()
  return expense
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
  return bills.map((b) => ({ ...b, paidIds: rows.filter((r) => r.bill_id === b.id && r.status === 'paid').map((r) => r.user_id) }))
}

// Records that one roommate has paid their share of a bill (inserts or updates their row).
export async function markBillSharePaid(billId, userId) {
  const existing = check(await supabase.from('bill_payments').select('id').eq('bill_id', billId).eq('user_id', userId), 'Checking bill')
  const paid = { status: 'paid', paid_at: new Date().toISOString() }
  if (existing.length) check(await supabase.from('bill_payments').update(paid).eq('id', existing[0].id), 'Marking your share paid')
  else check(await supabase.from('bill_payments').insert({ bill_id: billId, user_id: userId, ...paid }), 'Marking your share paid')
  announceChange()
}

export async function addBill({ householdId, name, amountCents, dueDate, recurrence }) {
  check(
    await supabase
      .from('bills')
      .insert({ household_id: householdId, name, amount_cents: amountCents, due_date: dueDate, recurrence }),
    'Adding bill'
  )
}

export async function deleteBill(billId) {
  check(await supabase.from('bills').delete().eq('id', billId), 'Deleting bill')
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
  check(await supabase.from('polls').insert({ household_id: householdId, question, options, created_by: userId }), 'Creating poll')
}

// One vote per person per poll. Voting again changes the vote.
export async function castVote({ pollId, userId, optionIndex }) {
  const { error } = await supabase
    .from('votes')
    .upsert({ poll_id: pollId, user_id: userId, option_index: optionIndex }, { onConflict: 'poll_id,user_id' })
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
    await supabase.from('fund_contributions').insert({ household_id: householdId, user_id: userId, amount_cents: amountCents }),
    'Recording contribution'
  )
  if (plan && nextDue) {
    check(
      await supabase.from('fund_plans').update({ next_due: nextDue }).eq('household_id', householdId).eq('user_id', userId),
      'Updating plan'
    )
  }
}
