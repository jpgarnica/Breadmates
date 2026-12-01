// Demo login buttons. The names come from src/lib/roommates.js, the one place to rename them.
import { ROOMMATES, roommateEmail } from './roommates.js'

export const DEMO_NAMES = ROOMMATES
export const demoEmail = roommateEmail

export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'
// eslint-disable-next-line no-undef
export const DEMO_PASSWORD = typeof __DEMO_PASSWORD__ === 'string' ? __DEMO_PASSWORD__ : ''
