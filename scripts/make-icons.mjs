// Gera os ícones PNG do PWA em public/icons, sem dependências: `npm run icons`.
//
// O desenho é o mesmo de public/favicon.svg: a boca do cavaquinho com as quatro
// cordas passando por cima. Se mudar aqui, mude lá também.

import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const SIZE = 512 // sistema de coordenadas do desenho
const CENTER = SIZE / 2

const AMBER = [0xe3, 0xa5, 0x2a]
const RING = [0xbd, 0x80, 0x14]
const DARK = [0x1d, 0x1a, 0x16]
const CREAM = [0xff, 0xf6, 0xdf]

const CORNER_RADIUS = 112
const HOLE_RADIUS = 122
const RING_RADIUS = 160
const RING_WIDTH = 12
const STRING_X = [190, 234, 278, 322]
const STRING_WIDTH = 14

function insideRoundedSquare(x, y) {
  const dx = Math.max(CORNER_RADIUS - x, x - (SIZE - CORNER_RADIUS), 0)
  const dy = Math.max(CORNER_RADIUS - y, y - (SIZE - CORNER_RADIUS), 0)
  return dx * dx + dy * dy <= CORNER_RADIUS * CORNER_RADIUS
}

/** Cor do desenho no ponto (x, y), ou `null` onde é transparente. */
function colorAt(x, y, { rounded, scale }) {
  if (rounded && !insideRoundedSquare(x, y)) return null
  // O motivo encolhe em volta do centro; o fundo não.
  const mx = CENTER + (x - CENTER) / scale
  const my = CENTER + (y - CENTER) / scale
  const distance = Math.hypot(mx - CENTER, my - CENTER)
  const onString = STRING_X.some((sx) => Math.abs(mx - sx) <= STRING_WIDTH / 2)
  if (distance <= HOLE_RADIUS) return onString ? CREAM : DARK
  if (onString) return DARK
  if (Math.abs(distance - RING_RADIUS) <= RING_WIDTH / 2) return RING
  return AMBER
}

/** Rasteriza com 4×4 amostras por pixel. Devolve RGBA. */
function render(pixels, options) {
  const SAMPLES = 4
  const data = Buffer.alloc(pixels * pixels * 4)
  const step = SIZE / pixels
  for (let py = 0; py < pixels; py++) {
    for (let px = 0; px < pixels; px++) {
      let r = 0
      let g = 0
      let b = 0
      let covered = 0
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const color = colorAt((px + (sx + 0.5) / SAMPLES) * step, (py + (sy + 0.5) / SAMPLES) * step, options)
          if (!color) continue
          r += color[0]
          g += color[1]
          b += color[2]
          covered++
        }
      }
      const offset = (py * pixels + px) * 4
      if (covered > 0) {
        data[offset] = Math.round(r / covered)
        data[offset + 1] = Math.round(g / covered)
        data[offset + 2] = Math.round(b / covered)
        data[offset + 3] = Math.round((covered / (SAMPLES * SAMPLES)) * 255)
      }
    }
  }
  return data
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, body) {
  const head = Buffer.alloc(4)
  head.writeUInt32BE(body.length)
  const typed = Buffer.concat([Buffer.from(type, 'ascii'), body])
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(typed))
  return Buffer.concat([head, typed, tail])
}

function encodePng(pixels, rgba) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(pixels, 0)
  header.writeUInt32BE(pixels, 4)
  header[8] = 8 // bits por canal
  header[9] = 6 // RGBA
  const stride = pixels * 4
  const raw = Buffer.alloc((stride + 1) * pixels) // cada linha começa com o byte de filtro 0
  for (let y = 0; y < pixels; y++) {
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const outDir = new URL('../public/icons/', import.meta.url)
mkdirSync(outDir, { recursive: true })

const ICONS = [
  // Ícones comuns: cantos arredondados, com transparência.
  { file: 'icon-192.png', pixels: 192, rounded: true, scale: 1 },
  { file: 'icon-512.png', pixels: 512, rounded: true, scale: 1 },
  // Mascarável (Android recorta em círculo ou "squircle"): fundo até a borda,
  // desenho dentro da zona segura central.
  { file: 'icon-maskable-512.png', pixels: 512, rounded: false, scale: 0.8 },
  // iOS arredonda sozinho e não aceita transparência.
  { file: 'apple-touch-icon.png', pixels: 180, rounded: false, scale: 0.9 },
]

for (const { file, pixels, ...options } of ICONS) {
  writeFileSync(new URL(file, outDir), encodePng(pixels, render(pixels, options)))
  console.log(`public/icons/${file} (${pixels}×${pixels})`)
}
