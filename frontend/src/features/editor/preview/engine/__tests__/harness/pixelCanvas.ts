import { PIXEL_COLORS, type PixelColor } from '../../pixelArt'
import { drawText } from '../../pixelText'

type Area = { x: number; y: number; width: number; height: number }

/** A 2D context that keeps the color of every pixel. Only whole pixels can be drawn. */
export function pixelCanvas(width = 160, height = 144) {
  const pixels: string[] = Array(width * height).fill('')
  const fallbackTexts: string[] = []
  const images: Array<Area & { image: unknown; alpha?: number }> = []
  const context = {
    font: '', textAlign: 'left', textBaseline: 'top', fillStyle: '', strokeStyle: '', imageSmoothingEnabled: true, globalAlpha: 1,
    measureText: (text: string) => ({ width: text.length * 4.2 }),
    fillText: (text: string) => { fallbackTexts.push(text) },
    drawImage: (image: unknown, ...numbers: number[]) => {
      // Without a size, an image keeps its own.
      const own = image as { width: number; height: number }
      const [x, y, w, h] = numbers.length === 2 ? [...numbers, own.width, own.height] : numbers.slice(-4)
      images.push({ image, x, y, width: w, height: h, ...(context.globalAlpha !== 1 && { alpha: context.globalAlpha }) })
    },
    fillRect: (x: number, y: number, w: number, h: number) => {
      if (![x, y, w, h].every(Number.isInteger)) throw new Error(`Not on whole pixels: ${x}, ${y}, ${w}, ${h}`)
      for (let row = Math.max(0, y); row < Math.min(height, y + h); row += 1) {
        for (let col = Math.max(0, x); col < Math.min(width, x + w); col += 1) pixels[row * width + col] = context.fillStyle
      }
    },
  }
  const ctx = context as unknown as CanvasRenderingContext2D
  const at = (x: number, y: number) => (x >= 0 && x < width && y >= 0 && y < height ? pixels[y * width + x] : '')
  const count = (color: PixelColor, area: Area = { x: 0, y: 0, width, height }) => {
    let found = 0
    for (let y = area.y; y < area.y + area.height; y += 1) {
      for (let x = area.x; x < area.x + area.width; x += 1) if (at(x, y) === PIXEL_COLORS[color]) found += 1
    }
    return found
  }

  return {
    ctx,
    at,
    count,
    images,
    /** Texts that the bitmap font cannot show. */
    fallbackTexts,
    /** Where in the area this text can be read in the pixels, in one color that its surroundings do not have. */
    findText: (text: string, area: Area = { x: 0, y: 0, width, height }): Area | null => findText(text, at, area),
    /** Every pixel of the color, as a box around them. */
    bounds: (isPart: (color: string, x: number, y: number) => boolean) => {
      let box: { left: number; top: number; right: number; bottom: number } | null = null
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          if (!isPart(at(x, y), x, y)) continue
          box = box === null ? { left: x, top: y, right: x, bottom: y } : {
            left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x), bottom: Math.max(box.bottom, y),
          }
        }
      }
      return box
    },
    pixels,
  }
}

function findText(text: string, at: (x: number, y: number) => string, area: Area): Area | null {
  const points: Array<[number, number]> = []
  drawText({
    fillRect: (x: number, y: number, w: number) => { for (let col = 0; col < w; col += 1) points.push([x + col, y]) },
  } as unknown as CanvasRenderingContext2D, text, 0, 0)
  const isPart = new Set(points.map(([x, y]) => `${x},${y}`))
  const textWidth = Math.max(...points.map(([x]) => x)) + 1
  for (let y = area.y; y <= area.y + area.height - 5; y += 1) {
    for (let x = area.x; x <= area.x + area.width - textWidth; x += 1) {
      const color = at(x + points[0][0], y + points[0][1])
      if (!points.every(([px, py]) => at(x + px, y + py) === color)) continue
      // Two columns around the text, too. Otherwise, "9" would be found in "99".
      let isAlone = true
      for (let row = 0; row < 5 && isAlone; row += 1) {
        for (let col = -2; col <= textWidth + 1; col += 1) {
          if (!isPart.has(`${col},${row}`) && at(x + col, y + row) === color) { isAlone = false; break }
        }
      }
      if (isAlone) return { x, y, width: textWidth, height: 5 }
    }
  }
  return null
}
