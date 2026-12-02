import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase, supabaseConfigured } from './supabase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [household, setHousehold] = useState(null) // { id, name, fund_goal_cents }
  const [members, setMembers] = useState([]) // [{ user_id, display_name }]
  const [profileError, setProfileError] = useState('')

  const loadProfile = useCallback(async (userId) => {
    setProfileError('')
    const query = (cols) => supabase.from('members').select(`household_id, households(${cols})`).eq('user_id', userId).limit(1)
    let { data: mine, error } = await query('id, name, unit, fund_goal_cents')
    // If the database was not updated with the unit column yet, still sign in (without the unit).
    if (error && /unit/i.test(error.message)) ({ data: mine, error } = await query('id, name, fund_goal_cents'))
    if (error) {
      setProfileError(error.message)
      return
    }
    if (!mine || mine.length === 0) {
      setHousehold(null)
      setMembers([])
      setProfileError('This account is not in a household yet. Run "npm run seed".')
      return
    }
    setHousehold(mine[0].households)
    const { data: all, error: membersError } = await supabase
      .from('members')
      .select('user_id, display_name')
      .eq('household_id', mine[0].household_id)
      .order('display_name')
    if (membersError) setProfileError(membersError.message)
    else setMembers(all)
  }, [])

  useEffect(() => {
    if (!supabaseConfigured) {
      setLoading(false)
      return undefined
    }
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      if (data.session) await loadProfile(data.session.user.id)
      if (active) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (!next) {
        setHousehold(null)
        setMembers([])
      }
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  async function signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error(error.message)
    setSession(data.session)
    await loadProfile(data.user.id)
  }

  async function signOut() {
    await supabase.auth.signOut()
    setSession(null)
    setHousehold(null)
    setMembers([])
  }

  const userId = session?.user?.id ?? null
  const me = members.find((m) => m.user_id === userId) ?? null
  const nameOf = (id) => members.find((m) => m.user_id === id)?.display_name ?? 'Unknown'

  const value = { session, userId, loading, household, members, me, nameOf, profileError, signIn, signOut }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
