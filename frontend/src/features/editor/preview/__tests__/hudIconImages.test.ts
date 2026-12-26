// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { HudIcon, HudSettings } from '../../model/hudSettings'
import { hudIconImages, hudIconSpriteIds } from '../hudIconImages'
import type { SpriteImages } from '../spriteImages'

const icon = (x: number, y: number, width: number, height: number, spriteId = 30): HudIcon => ({
  spriteId, frame: { col: 0, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, pixelX: x, pixelY: y, pixelW: width, pixelH: height, duration: 100 },
})

/** The prepared icons with what was drawn on them, from a sheet of 64×64 px. */
function prepare(settings: HudSettings | null) {
  const draws = new Map<unknown, { target: number[]; isSmooth: boolean }>()
  const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    const ctx = {
      imageSmoothingEnabled: true,
      drawImage: (_image: unknown, ...numbers: number[]) => { draws.set(this, { target: numbers.slice(4), isSmooth: ctx.imageSmoothingEnabled }) },
    }
    return ctx as unknown as RenderingContext
  } as typeof HTMLCanvasElement.prototype.getContext)
  onTestFinished(() => spy.mockRestore())
  const sheet = document.createElement('canvas')
  sheet.width = 64
  sheet.height = 64
  const images = hudIconImages(settings, new Map([[30, { image: sheet, sprite: { baseFrameWidth: 16, baseFrameHeight: 16 } }]]) as unknown as SpriteImages)
  return Object.fromEntries(Object.entries(images).map(([name, canvas]) => [name, { size: [canvas.width, canvas.height], ...draws.get(canvas)! }]))
}

describe('a custom icon', () => {
  it.each([
    ['the size of the box', [8, 8], [0, 0, 8, 8]],
    ['a normal sprite', [16, 16], [0, 0, 8, 8]],
    ['a tall sprite', [8, 16], [2, 0, 4, 8]],
    ['a wide sprite', [64, 16], [0, 3, 8, 2]],
    ['a line that would disappear', [64, 1], [0, 3, 8, 1]],
    ['a small sprite, which grows by whole pixels', [3, 3], [1, 1, 6, 6]],
    ['a sprite that is too large to grow', [5, 5], [1, 1, 5, 5]],
  ])('keeps its proportions in the middle of the box: %s', (_name, [width, height], target) => {
    expect(prepare({ icons: { rupee: icon(0, 0, width, height) } })).toEqual({ rupee: { size: [8, 8], target, isSmooth: false } })
  })

  it('has less space as a heart', () => {
    expect(prepare({ icons: { halfHeart: icon(16, 0, 16, 16) } })).toEqual({ halfHeart: { size: [7, 7], target: [0, 0, 7, 7], isSmooth: false } })
  })

  it.each([
    ['its sprite is missing', icon(0, 0, 16, 16, 99)],
    ['its frame is next to the sheet', icon(56, 0, 16, 16)],
    ['its frame starts before the sheet', icon(-1, 0, 16, 16)],
    ['its frame is empty', icon(0, 0, 0, 16)],
  ])('is left out if %s, without an effect on the others', (_name, broken) => {
    expect(Object.keys(prepare({ icons: { rupee: broken, bossKey: icon(0, 0, 16, 16) } }))).toEqual(['bossKey'])
  })

  it('is not needed', () => {
    expect([prepare(null), prepare({}), prepare({ icons: null }), prepare({ icons: { rupee: null } })]).toEqual([{}, {}, {}, {}])
  })
})

it('finds each used sprite once', () => {
  expect(hudIconSpriteIds({ icons: { rupee: icon(0, 0, 8, 8, 31), fullHeart: icon(0, 0, 8, 8), halfHeart: icon(8, 0, 8, 8), smallKey: null } })).toEqual([30, 31])
  expect(hudIconSpriteIds(null)).toEqual([])
})
