// Small per-device settings (kept in this browser only). Smart add is the AI on/off switch for typed expenses.
const get = (key, fallback) => {
  try {
    const v = localStorage.getItem(key)
    return v === null ? fallback : v === 'on'
  } catch {
    return fallback
  }
}
const set = (key, on) => {
  try {
    localStorage.setItem(key, on ? 'on' : 'off')
  } catch {
    /* private mode: the setting just lasts until reload */
  }
}
export const smartAddEnabled = () => get('payup.smartAdd', true)
export const setSmartAdd = (on) => set('payup.smartAdd', on)
export const remindersEnabled = () => get('payup.reminders', true)
export const setReminders = (on) => set('payup.reminders', on)
