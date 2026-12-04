// Pure helpers for the shopping list: who an item is for, how that reads, and what buying it does.
import { guessCategory } from './categories.js'
import { formatCents, splitEvenly } from './money.js'
import { ROOMMATES } from './roommates.js'

// The people an item is for. An empty or missing list means everyone.
export function itemPeople(item, memberIds) {
  const ids = (item.for_user_ids ?? []).filter((id) => memberIds.includes(id))
  return ids.length ? ids : [...memberIds]
}

export const isForEveryone = (people, memberIds) => memberIds.length > 0 && memberIds.every((id) => people.includes(id))

const joinNames = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

// The live label above the profile pictures in the add step: "Just for you", "You and Maaz", "You, Maaz and Abdullah", "Everyone".
export function whoLabel({ selectedIds, meId, memberIds, nameOf }) {
  if (isForEveryone(selectedIds, memberIds)) return 'Everyone'
  const others = selectedIds.filter((id) => id !== meId).map((id) => nameOf(id))
  if (others.length === 0) return 'Just for you'
  return joinNames(['You', ...others])
}

// The "for ___" text on a card: "for Anthony", "for Maaz, Abdullah", "for everyone". Names, in a stable order.
export function forText({ people, memberIds, nameOf }) {
  if (isForEveryone(people, memberIds)) return 'for everyone'
  return `for ${inRoommateOrder(people.filter((id) => memberIds.includes(id)), nameOf).map((id) => nameOf(id)).join(', ')}`
}

// Roommates in the household's usual order (Juan, Anthony, Rania, Maaz, Abdullah), so "for Maaz, Abdullah" always reads the same.
export function inRoommateOrder(ids, nameOf) {
  const rank = (id) => {
    const i = ROOMMATES.indexOf(nameOf(id))
    return i < 0 ? 99 : i
  }
  return [...ids].sort((a, b) => rank(a) - rank(b))
}

// What buying means for the money. shares = an equal split between the item's people (remainder cents by the existing rule).
// Returns the shares and who owes the buyer what. The buyer is never charged for their own share.
export function buyShares({ amountCents, buyerId, forIds }) {
  const shares = splitEvenly(amountCents, forIds).map((s) => ({ userId: s.userId, cents: s.cents }))
  const owes = shares.filter((s) => s.userId !== buyerId && s.cents > 0)
  return { shares, owes }
}

// "Maaz owes you $2.00", "You owe Rania $2.00", "Nobody owes anyone."
export function buyPreview({ amountCents, buyerId, forIds, meId, nameOf }) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) return 'Enter an amount to see who owes what.'
  const { owes } = buyShares({ amountCents, buyerId, forIds })
  if (owes.length === 0) return 'Nobody owes anyone.'
  const buyer = buyerId === meId ? 'you' : nameOf(buyerId)
  return owes
    .map((o) => {
      const debtor = o.userId === meId ? 'You' : nameOf(o.userId)
      const verb = debtor === 'You' ? 'owe' : 'owes'
      return `${debtor} ${verb} ${buyer} ${formatCents(o.cents)}`
    })
    .join('. ') + '.'
}

// Household for anything that is not clearly food or a meal. Groceries for food items the app already recognizes.
export function shoppingCategory(name) {
  const guess = guessCategory(name)
  // A shopping item is never rent or a utility bill ("Water" is bottled water, not the water bill).
  return ['groceries', 'dining', 'household'].includes(guess) ? guess : 'household'
}

// Title Case for item names: the first letter of every word is uppercase ("baby oil" -> "Baby Oil", "peanut m&ms" -> "Peanut M&Ms").
// The rest of each word is left as typed.
export const titleCase = (text) => String(text ?? '').trim().replace(/\s+/g, ' ').replace(/(^|[\s&/(-])(\p{Ll})/gu, (_, pre, ch) => pre + ch.toUpperCase())
