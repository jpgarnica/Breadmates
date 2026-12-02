// npm run icons: regenerates the app icons, favicon and install manifest from src/config/app.js.
// Run it after changing APP_NAME. Writes into /public. No libraries needed.
import fs from 'node:fs'
import { APP_NAME, APP_TAGLINE, BACKGROUND_COLOR, ICON_INK, THEME_COLOR } from '../src/config/app.js'
import { buildManifest, faviconSvg, initialOf, renderIcon } from './lib/iconmaker.js'
import { DOC_FILES, renameInText } from './lib/rename.js'

// The name used last time, so the docs can be updated if it changed.
let previousName = null
try {
  previousName = JSON.parse(fs.readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8')).name
} catch {
  // first run: nothing to rename
}

const letter = initialOf(APP_NAME)
const pub = new URL('../public/', import.meta.url)
const write = (file, data) => {
  fs.writeFileSync(new URL(file, pub), data)
  console.log('wrote public/' + file)
}

const base = { letter, bg: THEME_COLOR, ink: ICON_INK }
write('icon-192.png', renderIcon({ ...base, size: 192, rounded: true }))
write('icon-512.png', renderIcon({ ...base, size: 512, rounded: true }))
write('icon-maskable-512.png', renderIcon({ ...base, size: 512, rounded: false })) // the phone applies its own shape
write('apple-touch-icon.png', renderIcon({ ...base, size: 180, rounded: false })) // iOS rounds the corners itself
write('favicon.svg', faviconSvg(base))
write('manifest.webmanifest', JSON.stringify(buildManifest({ name: APP_NAME, tagline: APP_TAGLINE, theme: THEME_COLOR, background: BACKGROUND_COLOR }), null, 2) + '\n')
console.log(`Icons for "${APP_NAME}" use the letter ${letter}.`)

// Keep the docs in step with the name.
if (previousName && previousName !== APP_NAME) {
  for (const file of DOC_FILES) {
    const url = new URL('../' + file, import.meta.url)
    if (!fs.existsSync(url)) continue
    const before = fs.readFileSync(url, 'utf8')
    const after = renameInText(before, previousName, APP_NAME)
    if (after !== before) {
      fs.writeFileSync(url, after)
      console.log(`updated ${file}: "${previousName}" is now "${APP_NAME}"`)
    }
  }
}
