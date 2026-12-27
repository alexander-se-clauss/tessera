import { expect, it } from 'vitest'
import { makeMap } from '../../../__tests__/harness/fixtures'
import { advanceTransition, startTransition, transitionCamera, transitionPlayerPosition } from '../screenTransition'
import type { ScreenTransitionDirection } from '../types'

const LARGE = { width: 20, height: 16 }
const SMALL = { width: 5, height: 4 }

/** The player leaves a map of 320x256 px. The walking area is 2 px right of the sprite and 6 px below its top. */
function start(direction: ScreenTransitionDirection, size = LARGE) {
  const player = { walkingArea: { x: 300, y: 200, width: 12, height: 10 }, centerX: 306, centerY: 202 }
  const camera = { x: 160, y: 128, viewportW: 160, viewportH: 128 }
  return startTransition({ direction, fromMap: makeMap(1, 'From', LARGE), toMap: makeMap(2, 'To', size), entry: { x: 100, y: 90 }, player, camera })
}

it.each<[ScreenTransitionDirection, typeof LARGE, { x: number; y: number }]>([
  ['east', LARGE, { x: 320, y: 0 }], ['west', LARGE, { x: -320, y: 0 }], ['south', LARGE, { x: 0, y: 256 }], ['north', LARGE, { x: 0, y: -256 }],
  // At least one viewport away.
  ['west', SMALL, { x: -160, y: 0 }], ['north', SMALL, { x: 0, y: -128 }],
])('places the map in the %s with the size %j at %j', (direction, size, expected) => {
  expect(start(direction, size).origin).toEqual(expected)
})

it('moves camera and player from the old map to the new one', () => {
  const transition = start('east')
  expect([transitionCamera(transition), transitionPlayerPosition(transition)]).toEqual([{ x: 160, y: 128 }, { x: 300, y: 200 }])

  expect(advanceTransition(transition, 0.16)).toBe(false)
  expect(transition.progress).toBe(0.5)
  expect([transitionCamera(transition), transitionPlayerPosition(transition)]).toEqual([{ x: 253, y: 78 }, { x: 360, y: 145 }])

  expect(advanceTransition(transition, 5)).toBe(true)
  expect(transition.progress).toBe(1)
  // The camera follows the center of the player, which is at 106,92 on the new map.
  expect([transitionCamera(transition), transitionPlayerPosition(transition)]).toEqual([{ x: 320 + 26, y: 28 }, { x: 320 + 100, y: 90 }])
})

it('is slower at the beginning and at the end', () => {
  const transition = start('east')
  const positions = Array.from({ length: 5 }, (_, index) => {
    if (index > 0) advanceTransition(transition, 0.08)
    return transitionPlayerPosition(transition).x
  })
  expect(positions).toEqual([300, 315, 360, 405, 420])
})
