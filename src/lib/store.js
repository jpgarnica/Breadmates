// ONE shared store for the household's data. Home, Expenses, Bills, Insights, Shopping and the Settle up sheet all read from
// here, so a change shows everywhere at the same moment.
//  - write(): update the screen right away (optimistic), save to the database, then fetch again to confirm.
//    If the save fails the screen goes back to what it was.
//  - A fetch that started before a save finished is thrown away and run again, so it can never undo a newer change.
//  - The provider (household.jsx) also refetches every 10 seconds and when the tab comes back into view.
import { emptyData } from './ledger.js'

let state = { data: null, loading: true, error: '', householdId: null }
let fetcher = null
let pending = 0
let version = 0
let inflight = null
const listeners = new Set()

const emit = () => listeners.forEach((l) => l())
const set = (next) => {
  state = { ...state, ...next }
  emit()
}

export const store = {
  subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
  getState: () => state,

  // Point the store at a household. fetch: async () => data
  connect(householdId, fetch) {
    if (state.householdId === householdId && fetcher) {
      fetcher = fetch
      return
    }
    fetcher = fetch
    version++
    state = { data: null, loading: true, error: '', householdId }
    emit()
    store.refresh()
  },
  disconnect() {
    fetcher = null
    version++
    state = { data: null, loading: true, error: '', householdId: null }
    emit()
  },

  // Fetch the latest from the database.
  async refresh() {
    if (!fetcher) return
    if (inflight) return inflight
    const run = async () => {
      const started = version
      try {
        const data = await fetcher()
        if (pending > 0 || started !== version) return run() // a save happened meanwhile: ask again
        set({ data, loading: false, error: '' })
      } catch (err) {
        if (started === version) set({ loading: false, error: state.data ? '' : err.message || 'Something went wrong.' })
      }
      return undefined
    }
    inflight = run().finally(() => {
      inflight = null
    })
    return inflight
  },

  // Change what is on screen now. fn: (data) => newData
  patch(fn) {
    version++
    set({ data: fn(state.data ?? emptyData()) })
  },

  // Optimistic write: show `optimistic` now, run `save()` against the database, then confirm with a fetch.
  async write(optimistic, save) {
    const before = state.data
    pending++
    if (optimistic) store.patch(optimistic)
    try {
      const result = await save()
      return result
    } catch (err) {
      version++
      set({ data: before })
      throw err
    } finally {
      pending--
      store.refresh()
    }
  },
}
