import { expect, it } from 'vitest'
import { clampSingleRect, fitScale, framesMatch, makeDragRect, makeFrame } from '../frameGeometry'

it('rounds reversed drags outward', () => {
  const a = { x: 8.3, y: 7.8 }
  const b = { x: 2.9, y: 1.1 }
  expect(makeDragRect(a, b, 16, 16)).toEqual({ x: 2, y: 1, w: 7, h: 7 })
  expect(makeDragRect(b, a, 16, 16)).toEqual(makeDragRect(a, b, 16, 16))
})

it('keeps a border click and a zero-length drag inside the image', () => {
  const edge = { x: 32, y: 24 }
  expect(clampSingleRect(edge, 32, 24, 16, 8)).toEqual({ x: 16, y: 16, w: 16, h: 8 })
  expect(makeDragRect(edge, edge, 32, 24)).toEqual({ x: 31, y: 23, w: 1, h: 1 })
})

it('clips a single frame to a smaller image', () => {
  expect(clampSingleRect({ x: 4, y: 3 }, 7, 5, 16, 16)).toEqual({ x: 0, y: 0, w: 7, h: 5 })
})

it('matches pixel frames by geometry and offsets regardless of duration', () => {
  const frame = makeFrame({ x: 2, y: 4, w: 8, h: 6 })
  expect(frame).toMatchObject({ pixelX: 2, pixelY: 4, pixelW: 8, pixelH: 6, duration: 150 })
  expect(framesMatch(frame, { ...frame, duration: 20 })).toBe(true)
  expect(framesMatch(frame, { ...frame, offsetY: 1 })).toBe(false)
  expect(framesMatch(frame, { ...frame, pixelW: 9 })).toBe(false)
})

it.each([
  [16, 16, 2, [32, 32]],
  [16, 32, 1, [16, 32]],
  [32, 32, 1, [32, 32]],
  [48, 24, 2 / 3, [32, 16]],
])('fits a %ix%i frame into a box and keeps its proportions', (width, height, scale, shown) => {
  const fitted = fitScale({ width, height }, { width: 32, height: 32 })
  expect(fitted).toBeCloseTo(scale)
  expect([width * fitted, height * fitted].map(Math.round)).toEqual(shown)
})

it('does not enlarge a frame beyond the maximum', () => {
  const box = { width: 240, height: 128 }
  expect(fitScale({ width: 16, height: 16 }, box, 2)).toBe(2)
  expect(fitScale({ width: 16, height: 128 }, box, 2)).toBe(1)
})
