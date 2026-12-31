import { expect, it } from 'vitest'
import { makeTileset } from '../../../__tests__/harness/fixtures'
import type { ComposedTileMetadata, Tileset } from '../../../model/types'
import { AnimatedTileTracker } from '../AnimatedTileTracker'

/** Which tile a tracker with one sheet of 4 columns shows after each 100 ms. */
function play(tileMap: Record<string, ComposedTileMetadata>, tileIndex: number, steps: number, overrides: Partial<Tileset> = {}) {
  const tracker = new AnimatedTileTracker([makeTileset(1, 'Sheet', 0, { columns: 4, tileMap, ...overrides })])
  const shown = [tracker.resolveTileIndex(1, tileIndex)]
  for (let step = 0; step < steps; step += 1) {
    tracker.update(100)
    shown.push(tracker.resolveTileIndex(1, tileIndex))
  }
  return shown
}

/** An animation with 100 ms per frame. The first slot is the tile itself. */
const animated = (...slots: Array<[col: number, row: number]>): ComposedTileMetadata => ({
  animated: true, frameCount: slots.length, frameDuration: 100, frameSlots: slots.map(([col, row]) => ({ col, row })),
})

it('shows the slots of the frames in a loop, also in other rows', () => {
  expect(play({ '1,2': animated([1, 2], [2, 2], [3, 2]) }, 9, 4)).toEqual([9, 10, 11, 9, 10])
  expect(play({ '3,0': animated([3, 0], [0, 0], [1, 2]) }, 3, 3)).toEqual([3, 0, 9, 3])
  expect(play({ '0,0': animated([0, 0], [3, 1]) }, 0, 2)).toEqual([0, 7, 0])
})

it.each<[string, ComposedTileMetadata]>([['no animation', { animated: false }], ['one frame', animated([0, 0])]])('stays the same with %s', (_name, metadata) => {
  expect(play({ '0,0': metadata }, 0, 2)).toEqual([0, 0, 0])
})

it('uses the duration of the tile', () => {
  expect(play({ '0,0': { ...animated([0, 0], [1, 0]), frameDuration: 120 } as ComposedTileMetadata }, 0, 3)).toEqual([0, 0, 1, 0])
})

it('does not start a second animation on a frame of another one, row by row', () => {
  const tileMap = { '1,0': animated([1, 0], [2, 0]), '0,0': animated([0, 0], [1, 0]) }
  expect(play(tileMap, 0, 2)).toEqual([0, 1, 0])
  expect(play(tileMap, 1, 2)).toEqual([1, 1, 1])

  // The row counts before the column, and numbers are not compared as text.
  const rows = { '10,0': animated([10, 0], [11, 0]), '9,0': animated([9, 0], [10, 0]), '0,1': animated([0, 1], [9, 0]) }
  expect(play(rows, 10, 1, { columns: 16 })).toEqual([10, 10])
  expect(play(rows, 9, 1, { columns: 16 })).toEqual([9, 10])
  expect(play(rows, 16, 1, { columns: 16 })).toEqual([16, 9])
})

it('keeps other tilesets and tiles without a tileset', () => {
  const tracker = new AnimatedTileTracker([
    makeTileset(1, 'Sheet', 0, { columns: 4, tileMap: { '0,0': animated([0, 0], [1, 0]) } }), makeTileset(2, 'Old', 3),
  ])
  tracker.update(100)
  expect([tracker.resolveTileIndex(1, 0), tracker.resolveTileIndex(2, 0), tracker.resolveTileIndex(9, 0), tracker.resolveTileIndex(null, 0)]).toEqual([1, 0, 0, 0])
})
