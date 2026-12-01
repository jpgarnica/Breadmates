import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase.js'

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
  return { expenses, shares, payments }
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

  return { ...state, reload: run }
}
