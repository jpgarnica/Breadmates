export const CATEGORIES = ['groceries', 'utilities', 'rent', 'dining', 'household', 'other']

export const SOURCE_LABELS = {
  manual: null,
  seed: null,
  'nl-ai': 'AI',
  'nl-basic': 'Basic parser',
  receipt: 'Receipt',
  shopping: 'From shopping list',
}

// Keyword map for the no-AI fallback. First matching category wins.
const KEYWORDS = [
  ['rent', ['rent', 'lease']],
  ['utilities', ['electric', 'electricity', 'power', 'water', 'gas bill', 'internet', 'wifi', 'wi-fi', 'spectrum', 'xfinity', 'utility', 'utilities', 'trash service']],
  ['groceries', ['kroger', 'heb', 'h-e-b', 'walmart', 'costco', 'aldi', 'trader joe', 'whole foods', 'tom thumb', 'safeway', 'publix', 'grocery', 'groceries', 'produce', 'milk', 'eggs']],
  ['household', ['target', 'paper towel', 'paper towels', 'dish soap', 'detergent', 'cleaning', 'trash bag', 'trash bags', 'toilet paper', 'supplies', 'ikea', 'lightbulb', 'sponges']],
  ['dining', ['restaurant', 'dinner', 'lunch', 'brunch', 'breakfast', 'pizza', 'takeout', 'take-out', 'doordash', 'uber eats', 'chipotle', 'taco', 'tacos', 'sushi', 'burger', 'cafe', 'coffee', 'starbucks', 'bar', 'drinks']],
]

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function guessCategory(text) {
  const t = String(text ?? '').toLowerCase()
  for (const [category, words] of KEYWORDS) {
    if (words.some((w) => new RegExp(`(^|[^a-z])${escapeRegex(w)}([^a-z]|$)`).test(t))) return category
  }
  return 'other'
}

// Chart colors per category (match the category icon tints).
export const CATEGORY_COLORS = {
  groceries: '#00b844',
  utilities: '#f0b429',
  rent: '#3d6bff',
  dining: '#ff7a45',
  household: '#8b5cf6',
  other: '#8a919b',
}
export const categoryLabel = (c) => c.charAt(0).toUpperCase() + c.slice(1)
