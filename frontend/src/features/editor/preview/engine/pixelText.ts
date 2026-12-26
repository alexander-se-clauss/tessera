import { fill, PIXEL_COLORS, type PixelColor } from './pixelArt'

export const TEXT_HEIGHT = 5
const GAP = 1

/** Five rows per character. All digits have the same width, so that numbers stay aligned. */
const GLYPHS: Record<string, string> = {
  0: '.##. #..# #..# #..# .##.',
  1: '..#. .##. ..#. ..#. .###',
  2: '###. ...# .##. #... ####',
  3: '###. ...# .##. ...# ###.',
  4: '#..# #..# #### ...# ...#',
  5: '#### #... ###. ...# ###.',
  6: '.##. #... ###. #..# .##.',
  7: '#### ...# ..#. .#.. .#..',
  8: '.##. #..# .##. #..# .##.',
  9: '.##. #..# .### ...# .##.',
  A: '.##. #..# #### #..# #..#',
  B: '###. #..# ###. #..# ###.',
  C: '.### #... #... #... .###',
  D: '###. #..# #..# #..# ###.',
  E: '#### #... ###. #... ####',
  F: '#### #... ###. #... #...',
  G: '.### #... #.## #..# .###',
  H: '#..# #..# #### #..# #..#',
  I: '### .#. .#. .#. ###',
  J: '..## ...# ...# #..# .##.',
  K: '#..# #.#. ##.. #.#. #..#',
  L: '#... #... #... #... ####',
  M: '#...# ##.## #.#.# #...# #...#',
  N: '#..# ##.# #.## #..# #..#',
  O: '.##. #..# #..# #..# .##.',
  P: '###. #..# ###. #... #...',
  Q: '.##. #..# #..# #.#. .#.#',
  R: '###. #..# ###. #.#. #..#',
  S: '.### #... .##. ...# ###.',
  T: '##### ..#.. ..#.. ..#.. ..#..',
  U: '#..# #..# #..# #..# .##.',
  V: '#...# #...# .#.#. .#.#. ..#..',
  W: '#...# #...# #.#.# ##.## #...#',
  X: '#..# #..# .##. #..# #..#',
  Y: '#...# .#.#. ..#.. ..#.. ..#..',
  Z: '#### ...# .##. #... ####',
  ' ': '.. .. .. .. ..',
  '.': '. . . . #',
  ',': '.. .. .. .# #.',
  ':': '. # . # .',
  '!': '# # # . #',
  '?': '###. ...# .##. .... .#..',
  '/': '..# ..# .#. #.. #..',
  '+': '... .#. ### .#. ...',
  '-': '... ... ### ... ...',
  _: '.... .... .... .... ####',
  '(': '.# #. #. #. .#',
  ')': '#. .# .# .# #.',
  "'": '# # . . .',
  '…': '..... ..... ..... ..... #.#.#',
}

const PARSED = new Map(Object.entries(GLYPHS).map(([char, rows]) => [char, rows.split(' ')]))
/** For names with characters that the bitmap font does not have. */
const FALLBACK_FONT = '7px monospace'

/** Null if a character is missing. */
function glyphsOf(text: string): string[][] | null {
  const glyphs = [...text.toUpperCase()].map((char) => PARSED.get(char))
  return glyphs.every((glyph) => glyph !== undefined) ? glyphs : null
}

/** The width of the visible pixels, without a gap at the end. */
export function textWidth(ctx: CanvasRenderingContext2D, text: string): number {
  const glyphs = glyphsOf(text)
  if (glyphs) return Math.max(0, glyphs.reduce((sum, [row]) => sum + row.length + GAP, -GAP))
  ctx.font = FALLBACK_FONT
  return Math.ceil(ctx.measureText(text).width)
}

/** `x` is the left end, the center or the right end, depending on `align`. Letters are always upper case. */
export function drawText(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: PixelColor = 'ink', align: 'left' | 'center' | 'right' = 'left',
): void {
  const width = textWidth(ctx, text)
  let left = align === 'left' ? x : align === 'right' ? x - width : x - Math.floor(width / 2)
  const glyphs = glyphsOf(text)
  if (!glyphs) {
    ctx.font = FALLBACK_FONT
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = PIXEL_COLORS[color]
    ctx.fillText(text, left, y - 1)
    return
  }
  for (const glyph of glyphs) {
    glyph.forEach((row, rowIndex) => {
      for (const { index, 0: run } of row.matchAll(/#+/g)) fill(ctx, color, left + index, y + rowIndex, run.length, 1)
    })
    left += glyph[0].length + GAP
  }
}

/** Ends with "…" if the text is too wide. */
export function shortenText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (textWidth(ctx, text) <= maxWidth) return text
  const chars = [...text]
  while (chars.length > 0 && textWidth(ctx, `${chars.join('')}…`) > maxWidth) chars.pop()
  return `${chars.join('').trimEnd()}…`
}
