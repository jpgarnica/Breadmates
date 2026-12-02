// Used by "npm run icons": when the app name changes, the docs follow it.
export const DOC_FILES = ['README.md', 'DEMO.md', 'SETUP_MAC.md', 'TEST_CASES.md']

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Replaces the old app name with the new one, whole word only. Returns the text unchanged if nothing matches.
export function renameInText(text, oldName, newName) {
  if (!oldName || !newName || oldName === newName) return text
  return text.replace(new RegExp(`(?<![A-Za-z0-9])${escapeRegex(oldName)}(?![A-Za-z0-9])`, 'g'), () => newName)
}
