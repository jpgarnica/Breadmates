import { useEffect, useSyncExternalStore } from 'react'
import { useAuth } from './auth.jsx'
import { fetchAll } from './data.js'
import { store } from './store.js'

const POLL_MS = 10000

// Mount once under the signed-in layout. Connects the store to the household, then keeps it fresh:
// every 10 seconds (changes by other roommates), when the tab becomes visible again, and when another part of the app
// announces a change.
export function HouseholdSync() {
  const { household } = useAuth()
  const id = household?.id
  useEffect(() => {
    if (!id) return undefined
    store.connect(id, () => fetchAll(id))
    const refresh = () => store.refresh()
    const onVisible = () => document.visibilityState === 'visible' && store.refresh()
    const timer = setInterval(() => document.visibilityState !== 'hidden' && store.refresh(), POLL_MS)
    window.addEventListener('focus', refresh)
    window.addEventListener('payup:data', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('payup:data', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [id])
  return null
}

// { data, loading, error, reload } for any screen.
export function useHousehold() {
  const s = useSyncExternalStore(store.subscribe, store.getState)
  return { data: s.data, loading: s.loading, error: s.error, reload: () => store.refresh() }
}
