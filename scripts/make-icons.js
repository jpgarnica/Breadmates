// npm run icons: regenerates the app icons, favicon and install manifest from src/config/app.js.
// Run it after changing APP_NAME. Writes into /public. No libraries needed.
import fs from 'node:fs'
import { APP_NAME, APP_TAGLINE, BACKGROUND_COLOR, THEME_COLOR } from '../src/config/app.js'
import { buildManifest } from './lib/iconmaker.js'
import { DOC_FILES, renameInText } from './lib/rename.js'

// The name used last time, so the docs can be updated if it changed.
let previousName = null
try {
  previousName = JSON.parse(fs.readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8')).name
} catch {
  // first run: nothing to rename
}

const pub = new URL('../public/', import.meta.url)
const write = (file, data) => {
  fs.writeFileSync(new URL(file, pub), data)
  console.log('wrote public/' + file)
}
// The logo files in /public (logo.svg, favicon.svg and the PNG icons) come from the Breadmates logo set.
// They are NOT drawn by this script any more, so a rename can never replace the logo with a letter.
write('manifest.webmanifest', JSON.stringify(buildManifest({ name: APP_NAME, tagline: APP_TAGLINE, theme: THEME_COLOR, background: BACKGROUND_COLOR }), null, 2) + '\n')
console.log(`Manifest and docs updated for "${APP_NAME}". The logo files were left alone.`)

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
