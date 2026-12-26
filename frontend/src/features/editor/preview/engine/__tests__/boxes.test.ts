import { expect, it } from 'vitest'
import { areOverlapping, areTouching, directionAway, distanceToBorder } from '../boxes'

const box = (x: number, y: number, width = 10, height = 10) => ({ x, y, width, height })
const BASE = box(20, 20)

it.each([
  ['an overlap', box(29, 20), true, true],
  ['the same edge', box(30, 20), false, true],
  ['a gap of less than a pixel', box(30.9, 20), false, true],
  ['a gap of one pixel', box(31, 20), false, false],
  ['a gap below', box(20, 30.5), false, true],
  ['two corners', box(30, 30), false, false],
  ['a rounding error', box(30 - 1e-9, 20), false, true],
])('%s', (_name, other, isOverlap, isTouch) => {
  expect([areOverlapping(BASE, other), areOverlapping(other, BASE)]).toEqual([isOverlap, isOverlap])
  expect([areTouching(BASE, other), areTouching(other, BASE)]).toEqual([isTouch, isTouch])
})

it.each([['left', box(10, 24)], ['right', box(30, 16)], ['up', box(22, 10)], ['down', box(16, 30)], ['left', box(12, 22)]] as const)('leaves to the %s', (direction, other) => {
  expect(directionAway(other, BASE)).toBe(direction)
})

it('measures the way to the border, which is never negative', () => {
  const size = { width: 100, height: 50 }
  expect((['left', 'right', 'up', 'down'] as const).map((direction) => distanceToBorder(BASE, direction, size))).toEqual([20, 70, 20, 20])
  expect(distanceToBorder(box(-3, 0), 'left', size)).toBe(0)
})
