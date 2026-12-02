// The ONE place to rename the roommates and the household. Used by the seed script, the quick sign-in
// chips, the profile switcher and the doctor check. Edit this list, then run: npm run seed:reset
export const ROOMMATES = ['Juan', 'Anthony', 'Rania', 'Maaz', 'Abdullah']
export const HOUSEHOLD_NAME = 'Comet Common Apartments'
export const HOUSEHOLD_UNIT = '3301'
export const roommateEmail = (name) => `${name.toLowerCase()}@roommates.test`
