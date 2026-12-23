import { expect, it } from 'vitest'
import { playerPreviewArea } from '../playerPreviewFrames'

function source(srcW: number, srcH: number, frameW = 16, frameH = 16) {
  return { imageUrl: '', blockedColors: [], srcX: 0, srcY: 0, srcW, srcH, frameW, frameH }
}

it.each([
  [16, 16, { width: 144, height: 144, scale: 9 }],
  [16, 32, { width: 64, height: 128, scale: 4 }],
  [32, 32, { width: 128, height: 128, scale: 4 }],
  [48, 24, { width: 144, height: 72, scale: 3 }],
])('contains the complete frame of %ix%i px', (width, height, area) => {
  expect(playerPreviewArea(source(width, height))).toEqual(area)
})

it('contains the base frame when the frame is smaller', () => {
  expect(playerPreviewArea(source(8, 8, 16, 24))).toEqual({ width: 96, height: 144, scale: 6 })
})

it('scales very large frames down', () => {
  expect(playerPreviewArea(source(256, 128))).toEqual({ width: 144, height: 72, scale: 144 / 256 })
})

it('has the default frame size without a sprite', () => {
  expect(playerPreviewArea(null)).toEqual({ width: 144, height: 144, scale: 9 })
})
