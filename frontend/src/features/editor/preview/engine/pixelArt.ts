/** All colors of the HUD and the pause menu. */
export const PIXEL_COLORS = {
  ink: '#22203a',
  paper: '#f4ecc8',
  shade: '#cdbd8e',
  light: '#fffbea',
  red: '#d8303c',
  darkRed: '#94182c',
  green: '#2a9a5c',
  paleGreen: '#9ae8a8',
  gold: '#d08a18',
  yellow: '#f8d050',
  blue: '#3868c8',
} as const

export type PixelColor = keyof typeof PIXEL_COLORS

/** One letter per pixel. Everything else is transparent. */
const LETTERS: Record<string, PixelColor> = {
  o: 'ink', p: 'paper', s: 'shade', w: 'light', r: 'red', d: 'darkRed', g: 'green', l: 'paleGreen', a: 'gold', y: 'yellow', b: 'blue',
}

export type PixelArt = readonly string[]

/** Draws at whole pixels, so nothing gets blurred. With `silhouette`, the whole picture has this color. */
export function drawPixelArt(ctx: CanvasRenderingContext2D, art: PixelArt, x: number, y: number, silhouette?: PixelColor): void {
  art.forEach((row, rowIndex) => {
    for (let start = 0; start < row.length;) {
      let end = start + 1
      while (end < row.length && row[end] === row[start]) end += 1
      const color = LETTERS[row[start]]
      if (color) fill(ctx, silhouette ?? color, x + start, y + rowIndex, end - start, 1)
      start = end
    }
  })
}

export function fill(ctx: CanvasRenderingContext2D, color: PixelColor, x: number, y: number, width: number, height: number): void {
  ctx.fillStyle = PIXEL_COLORS[color]
  ctx.fillRect(x, y, width, height)
}
