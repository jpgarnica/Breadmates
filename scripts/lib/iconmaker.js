// Draws the app icons with no libraries: a green tile with the first letter of the app name in bold strokes.
// Pure functions, so they can be tested. scripts/make-icons.js writes the files.
import zlib from 'node:zlib'

// Letters as strokes on a 4 wide by 6 tall grid. Each entry is a list of polylines.
const O = [[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]
const P = [[0, 6], [0, 0], [3, 0], [4, 1], [4, 2.5], [3, 3.5], [0, 3.5]]
const S = [[4, 1], [3, 0], [1, 0], [0, 1], [0, 2.2], [1, 3], [3, 3], [4, 3.8], [4, 5], [3, 6], [1, 6], [0, 5]]
export const GLYPHS = {
  A: [[[0, 6], [2, 0], [4, 6]], [[0.9, 4], [3.1, 4]]],
  B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
  C: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]],
  D: [[[0, 0], [0, 6], [2.5, 6], [4, 4.5], [4, 1.5], [2.5, 0], [0, 0]]],
  E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]],
  F: [[[4, 0], [0, 0], [0, 6]], [[0, 3], [3, 3]]],
  G: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3], [2.2, 3]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[1, 0], [3, 0]], [[2, 0], [2, 6]], [[1, 6], [3, 6]]],
  J: [[[4, 0], [4, 5], [3, 6], [1, 6], [0, 5]]],
  K: [[[0, 0], [0, 6]], [[4, 0], [0, 3.5]], [[1.5, 2.5], [4, 6]]],
  L: [[[0, 0], [0, 6], [4, 6]]],
  M: [[[0, 6], [0, 0], [2, 3.5], [4, 0], [4, 6]]],
  N: [[[0, 6], [0, 0], [4, 6], [4, 0]]],
  O: [O],
  P: [P],
  Q: [O, [[2.5, 4.5], [4, 6.3]]],
  R: [P, [[2, 3.5], [4, 6]]],
  S: [S],
  T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]],
  U: [[[0, 0], [0, 5], [1, 6], [3, 6], [4, 5], [4, 0]]],
  V: [[[0, 0], [2, 6], [4, 0]]],
  W: [[[0, 0], [1, 6], [2, 2.5], [3, 6], [4, 0]]],
  X: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]],
  Y: [[[0, 0], [2, 3], [4, 0]], [[2, 3], [2, 6]]],
  Z: [[[0, 0], [4, 0], [0, 6], [4, 6]]],
  0: [O],
  1: [[[1, 1.2], [2.2, 0], [2.2, 6]], [[1, 6], [3.4, 6]]],
  2: [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2.2], [0, 6], [4, 6]]],
  3: [[[0, 0.5], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1.5, 3]], [[3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5.5]]],
  4: [[[3, 6], [3, 0], [0, 4.2], [4, 4.2]]],
  5: [[[4, 0], [0, 0], [0, 2.8], [3, 2.8], [4, 3.8], [4, 5], [3, 6], [1, 6], [0, 5]]],
  6: [[[4, 0.6], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.8], [3, 3], [0, 3]]],
  7: [[[0, 0], [4, 0], [1.5, 6]]],
  8: [[[1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3]]],
  9: [[[0, 5.4], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0], [0, 1], [0, 2.2], [1, 3], [4, 3]]],
}

// First usable letter or digit of the name, upper case. Falls back to "P" if there is none.
export function initialOf(name) {
  const ch = [...String(name ?? '').toUpperCase()].find((c) => GLYPHS[c])
  return ch ?? 'B'
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

// Distance from point (px,py) to the segment a-b.
function distToSegment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

// Returns raw RGBA pixels (size x size). `rounded` makes the tile corners transparent.
export function renderPixels({ size, letter, bg, ink, rounded }) {
  const strokes = GLYPHS[letter] ?? GLYPHS.P
  const scale = (size * 0.46) / 6 // the letter is 46% of the tile tall, which stays inside the maskable safe zone
  const ox = size / 2 - 2 * scale
  const oy = size / 2 - 3 * scale
  const half = 0.5 * scale // half of the stroke width: the letter is drawn bold
  const radius = rounded ? size * 0.22 : 0
  const bgc = hex(bg)
  const inkc = hex(ink)
  const out = Buffer.alloc(size * size * 4)
  const sub = [0.17, 0.5, 0.83] // 3 x 3 samples per pixel for smooth edges
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let tile = 0
      let glyph = 0
      for (const sy of sub) {
        for (const sx of sub) {
          const px = x + sx
          const py = y + sy
          // tile coverage (rounded corners)
          let inside = 1
          if (radius > 0) {
            const cx = px < radius ? radius : px > size - radius ? size - radius : px
            const cy = py < radius ? radius : py > size - radius ? size - radius : py
            inside = Math.hypot(px - cx, py - cy) <= radius ? 1 : 0
          }
          tile += inside
          if (inside) {
            const gx = (px - ox) / 1
            const gy = (py - oy) / 1
            let hit = 0
            for (const line of strokes) {
              for (let i = 0; i < line.length - 1 && !hit; i++) {
                const a = [line[i][0] * scale, line[i][1] * scale]
                const b = [line[i + 1][0] * scale, line[i + 1][1] * scale]
                if (distToSegment(gx, gy, a, b) <= half) hit = 1
              }
              if (hit) break
            }
            glyph += hit
          }
        }
      }
      const o = (y * size + x) * 4
      const alpha = tile / 9
      const g = tile ? glyph / tile : 0
      out[o] = Math.round(bgc[0] * (1 - g) + inkc[0] * g)
      out[o + 1] = Math.round(bgc[1] * (1 - g) + inkc[1] * g)
      out[o + 2] = Math.round(bgc[2] * (1 - g) + inkc[2] * g)
      out[o + 3] = Math.round(alpha * 255)
    }
  }
  return out
}

let crcTable
function crc32(buf) {
  if (!crcTable) {
    crcTable = Array.from({ length: 256 }, (_, n) => {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      return c >>> 0
    })
  }
  let c = 0xffffffff
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

// PNG file bytes for RGBA pixels.
export function encodePng(pixels, size) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0 // filter: none
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export const renderIcon = (opts) => encodePng(renderPixels(opts), opts.size)

// SVG favicon with the same letter, drawn as round-capped strokes.
export function faviconSvg({ letter, bg, ink }) {
  const strokes = GLYPHS[letter] ?? GLYPHS.P
  const scale = (64 * 0.5) / 6
  const ox = 32 - 2 * scale
  const oy = 32 - 3 * scale
  const d = strokes
    .map((line) => line.map(([x, y], i) => `${i ? 'L' : 'M'}${(ox + x * scale).toFixed(2)} ${(oy + y * scale).toFixed(2)}`).join(' '))
    .join(' ')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${bg}"/><path d="${d}" fill="none" stroke="${ink}" stroke-width="${(scale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`
}

// The install manifest. Everything comes from the app config, so renaming the app renames it here too.
export function buildManifest({ name, tagline, theme, background }) {
  return {
    name,
    short_name: name,
    description: tagline,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: background,
    theme_color: theme,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
