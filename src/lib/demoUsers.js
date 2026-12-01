// Fictional demo roommates. Keep this list in sync with ROOMMATES in scripts/seed.js.
export const DEMO_NAMES = ['Juan', 'Anthony', 'Rania', 'Maya', 'Dev']

export const demoEmail = (name) => `${name.toLowerCase()}@roommates.test`

export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'
// eslint-disable-next-line no-undef
export const DEMO_PASSWORD = typeof __DEMO_PASSWORD__ === 'string' ? __DEMO_PASSWORD__ : ''
