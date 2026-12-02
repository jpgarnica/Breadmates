// npm run icons: regenerates the app icons, favicon and install manifest from src/config/app.js.
// Run it after changing APP_NAME. Writes into /public. No libraries needed.
import fs from 'node:fs'
import { APP_NAME, APP_TAGLINE, BACKGROUND_COLOR, ICON_INK, THEME_COLOR } from '../src/config/app.js'
import { buildManifest, faviconSvg, initialOf, renderIcon } from './lib/iconmaker.js'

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
