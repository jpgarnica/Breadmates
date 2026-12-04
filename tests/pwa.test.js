import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import zlib from 'node:zlib'
import { APP_NAME, APP_TAGLINE, BACKGROUND_COLOR, ICON_INK, THEME_COLOR } from '../src/config/app.js'
import { buildManifest, faviconSvg, GLYPHS, initialOf, renderIcon } from '../scripts/lib/iconmaker.js'

const pub = (f) => new URL('../public/' + f, import.meta.url)

// Reads a PNG back: checks every chunk's CRC and returns size and raw pixel rows.
function readPng(buf) {
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  let pos = 8
  let width, height
  const idat = []
  const crc32 = (b) => {
    let c = 0xffffffff
    for (const byte of b) {
      c ^= byte
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    return (c ^ 0xffffffff) >>> 0
  }
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos)
    const type = buf.toString('ascii', pos + 4, pos + 8)
    const data = buf.subarray(pos + 8, pos + 8 + len)
    assert.equal(buf.readUInt32BE(pos + 8 + len), crc32(buf.subarray(pos + 4, pos + 8 + len)), `bad CRC in ${type}`)
    if (type === 'IHDR') [width, height] = [data.readUInt32BE(0), data.readUInt32BE(4)]
    if (type === 'IDAT') idat.push(data)
    pos += 12 + len
  }
  const raw = zlib.inflateSync(Buffer.concat(idat))
  assert.equal(raw.length, (width * 4 + 1) * height)
  const px = (x, y) => [...raw.subarray(y * (width * 4 + 1) + 1 + x * 4, y * (width * 4 + 1) + 1 + x * 4 + 4)]
  return { width, height, px }
}

test('every letter and digit has a glyph, and the app initial is picked sensibly', () => {
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') assert.ok(GLYPHS[c], c)
  assert.equal(initialOf('Breadmates'), 'B')
  assert.equal(initialOf('  zip pay'), 'Z')
  assert.equal(initialOf('!!x'), 'X')
  assert.equal(initialOf(''), 'B')
})

test('generated icons are valid PNGs of the right size with the right corners', () => {
  const rounded = readPng(renderIcon({ letter: 'P', bg: '#00d64f', ink: ICON_INK, size: 96, rounded: true }))
  assert.equal(rounded.width, 96)
  assert.equal(rounded.px(0, 0)[3], 0, 'rounded icon has transparent corners')
  assert.equal(rounded.px(48, 4)[3], 255)
  const full = readPng(renderIcon({ letter: 'P', bg: '#00d64f', ink: ICON_INK, size: 96, rounded: false }))
  assert.equal(full.px(0, 0)[3], 255, 'full-bleed icon fills the corners')
  assert.deepEqual(full.px(2, 2).slice(0, 3), [0, 214, 79], 'background is the brand green')
  // the letter is drawn: some pixel near the middle is ink-colored
  let ink = 0
  for (let y = 30; y < 66; y++) for (let x = 30; x < 66; x++) if (full.px(x, y)[0] < 20) ink++
  assert.ok(ink > 40, 'letter pixels found')
})

test('the manifest is installable and comes from the app config', () => {
  const m = buildManifest({ name: APP_NAME, tagline: APP_TAGLINE, theme: THEME_COLOR, background: BACKGROUND_COLOR })
  assert.equal(m.name, APP_NAME)
  assert.equal(m.short_name, APP_NAME)
  assert.equal(m.display, 'standalone')
  assert.equal(m.theme_color, THEME_COLOR)
  assert.equal(m.start_url, '/')
  assert.ok(m.icons.some((i) => i.sizes === '192x192'))
  assert.ok(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'))
})

test('committed manifest matches the app name, and the icons and favicon are the Breadmates logo files', () => {
  const manifest = JSON.parse(fs.readFileSync(pub('manifest.webmanifest'), 'utf8'))
  assert.deepEqual(manifest, buildManifest({ name: APP_NAME, tagline: APP_TAGLINE, theme: THEME_COLOR, background: BACKGROUND_COLOR }), 'run: npm run icons')
  assert.equal(APP_NAME, 'Breadmates')
  const favicon = fs.readFileSync(pub('favicon.svg'), 'utf8')
  assert.ok(/<svg/.test(favicon) && /0A5233/i.test(favicon), 'favicon is the emerald logo')
  assert.equal(fs.readFileSync(pub('logo.svg'), 'utf8').includes('0A5233') || fs.readFileSync(pub('logo.svg'), 'utf8').includes('0a5233'), true)
  for (const [file, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512], ['apple-touch-icon.png', 180], ['breadmates_icon_192.png', 192], ['breadmates_icon_512.png', 512], ['breadmates_favicon_32.png', 32]]) {
    const png = readPng(fs.readFileSync(pub(file)))
    assert.equal(png.width, size, file)
    assert.equal(png.height, size, file)
  }
})

test('index.html has the install and iPhone tags, and the app registers no service worker', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  for (const needle of ['rel="manifest"', 'rel="apple-touch-icon"', 'apple-mobile-web-app-capable', 'apple-mobile-web-app-status-bar-style', 'viewport-fit=cover', '%THEME_COLOR%', '%APP_NAME%']) {
    assert.ok(html.includes(needle), needle)
  }
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))
  const srcFiles = walk(new URL('../src', import.meta.url).pathname).filter((f) => /\.(js|jsx)$/.test(f))
  for (const f of srcFiles) assert.ok(!/serviceWorker/.test(fs.readFileSync(f, 'utf8')), `${f} must not use a service worker`)
  assert.ok(!fs.existsSync(pub('sw.js')) && !fs.existsSync(pub('service-worker.js')))
})

import { lanUrls } from '../scripts/dev-phone.js'

test('dev:phone lists only real network addresses, with the Vite port', () => {
  const fake = {
    lo0: [{ family: 'IPv4', address: '127.0.0.1', internal: true }],
    en0: [
      { family: 'IPv6', address: 'fe80::1', internal: false },
      { family: 'IPv4', address: '192.168.1.42', internal: false },
    ],
    utun3: [{ family: 'IPv4', address: '10.8.0.2', internal: false }],
  }
  assert.deepEqual(lanUrls(fake), ['http://192.168.1.42:5173', 'http://10.8.0.2:5173'])
  assert.deepEqual(lanUrls({ lo0: fake.lo0 }), [])
  assert.deepEqual(lanUrls({ en0: [{ family: 4, address: '172.16.0.9', internal: false }] }, 4000), ['http://172.16.0.9:4000'])
})

import { renameInText } from '../scripts/lib/rename.js'

test('renaming the app updates the old name in text, whole word only', () => {
  assert.equal(renameInText('# Breadmates\nBreadmates is great. Breadmatesy and MyBreadmates stay.', 'Breadmates', 'Zap'), '# Zap\nZap is great. Breadmatesy and MyBreadmates stay.')
  assert.equal(renameInText('Open Breadmates. (Breadmates)', 'Breadmates', 'A.B'), 'Open A.B. (A.B)')
  assert.equal(renameInText('same', 'Breadmates', 'Breadmates'), 'same')
  assert.equal(renameInText('x', '', 'Zap'), 'x')
  assert.equal(renameInText('$1 Breadmates', 'Breadmates', '$&'), '$1 $&', 'special characters in the new name are kept literally')
})
