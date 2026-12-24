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

const animated = (frameCount: number, more: Partial<ComposedTileMetadata> = {}): ComposedTileMetadata => ({ animated: true, frameCount, frameDuration: 100, ...more })

it('shows the next tiles of the row in a loop', () => {
  expect(play({ '1,2': animated(3) }, 9, 4)).toEqual([9, 10, 11, 9, 10])
})

it('shows the given slots, also in another row', () => {
  const frameSlots = [{ col: 0, row: 0 }, { col: 3, row: 1 }]
  expect(play({ '0,0': animated(2, { frameSlots }) }, 0, 2)).toEqual([0, 7, 0])
  // The slots win over the position of the tile.
  expect(play({ '2,0': animated(2, { frameSlots }) }, 2, 1)).toEqual([0, 7])
})

it('shows the first frame for frames without a slot', () => {
  expect(play({ '2,0': animated(4) }, 2, 4)).toEqual([2, 3, 2, 2, 2])
  expect(play({ '0,0': animated(3, { frameSlots: [{ col: 0, row: 0 }, { col: 1, row: 0 }] }) }, 0, 3)).toEqual([0, 1, 0, 0])
})

it.each<[string, ComposedTileMetadata]>([
  ['not animated', { frameCount: 2, frameDuration: 100 }], ['one frame', animated(1)], ['no frame count', { animated: true, frameDuration: 100 }],
])('stays the same with %s', (_name, metadata) => {
  expect(play({ '0,0': metadata }, 0, 2)).toEqual([0, 0, 0])
})

it.each([[undefined], [0], [-5]])('uses 120 ms for the duration %s', (frameDuration) => {
  expect(play({ '0,0': animated(2, { frameDuration }) }, 0, 3)).toEqual([0, 0, 1, 0])
})

it('does not start a second animation on a frame of another one, row by row', () => {
  const tileMap = { '1,0': animated(2), '0,0': animated(2) }
  expect(play(tileMap, 0, 2)).toEqual([0, 1, 0])
  expect(play(tileMap, 1, 2)).toEqual([1, 1, 1])

  // The row counts before the column, and numbers are not compared as text.
  const rows = { '10,0': animated(2), '9,0': animated(2), '0,1': animated(2, { frameSlots: [{ col: 0, row: 1 }, { col: 9, row: 0 }] }) }
  expect(play(rows, 10, 1, { columns: 16 })).toEqual([10, 10])
  expect(play(rows, 9, 1, { columns: 16 })).toEqual([9, 10])
  expect(play(rows, 16, 1, { columns: 16 })).toEqual([16, 9])
})

it('ignores slots that are not two numbers', () => {
  expect(play({ 'x,0': animated(2), '0': animated(2), '0,y': animated(2) }, 0, 2)).toEqual([0, 0, 0])
})

it('counts a sheet without columns as one column', () => {
  expect(play({ '0,1': animated(2, { frameSlots: [{ col: 0, row: 1 }, { col: 0, row: 3 }] }) }, 1, 1, { columns: 0 })).toEqual([1, 3])
})

it('keeps other tilesets and tiles without a tileset', () => {
  const tracker = new AnimatedTileTracker([
    makeTileset(1, 'Sheet', 0, { columns: 4, tileMap: { '0,0': animated(2) } }), makeTileset(2, 'Old', 3),
  ])
  tracker.update(100)
  expect([tracker.resolveTileIndex(1, 0), tracker.resolveTileIndex(2, 0), tracker.resolveTileIndex(9, 0), tracker.resolveTileIndex(null, 0)]).toEqual([1, 0, 0, 0])
})
