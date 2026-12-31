import { describe, expect, it } from 'vitest'
import { makeComposedTileset, PROPS_ID } from '../../__tests__/harness/fixtures'
import { defaultHitboxForType, deriveHitboxFromMask, emptyMask, presetCollisionMask } from '../../assets/components/collisionMask'
import { buildTileHitboxMap } from '../../preview/collisionMetadata'
import { solidTileResult } from '../solidity'
import { maskFromHitbox, type SavedCollision } from '../tileCollision'
import type { TileHitbox } from '../types'

const SIZES = [8, 16, 32, 64]
const box = (offsetX: number, offsetY: number, width: number, height: number): TileHitbox => ({ offsetX, offsetY, width, height })

/** The hitbox of a solid tile on the map and in the preview, in pixels. */
function read(size: number, settings: SavedCollision, tileWidth = size) {
  const tileset = makeComposedTileset(PROPS_ID, 'Sheet', ['0,0'], [
    { id: 'g', name: 'Group', type: 'floor', tiles: ['0,0'], metadata: { tileOverrides: { 1: { solid: true, ...settings } } } },
  ], { tileWidth, tileHeight: size })
  const map = solidTileResult([tileset], PROPS_ID, 0)?.tile?.metadata?.hitbox
  const preview = buildTileHitboxMap([tileset]).get(`${PROPS_ID}:0`)
  expect(map).toEqual(preview)
  return preview
}

const custom = emptyMask()
for (let y = 3; y <= 8; y += 1) for (let x = 5; x <= 9; x += 1) custom[y][x] = true

describe.each(SIZES)('TESS-310: hitboxes of tiles with %i px', (size) => {
  const pixels = (value: number) => (value * size) / 16

  it.each([
    ['floor', box(0, 0, 16, 16)], ['wall', box(0, 0, 16, 16)], ['water', box(0, 12, 16, 4)], ['object', box(2, 6, 12, 10)],
  ] as const)('the default of the type "%s", as the dialog saves it', (type, cells) => {
    const expected = box(pixels(cells.offsetX), pixels(cells.offsetY), pixels(cells.width), pixels(cells.height))
    expect(read(size, { hitbox: defaultHitboxForType(type, true, size, size) })).toEqual(expected)
  })

  it.each([
    ['a half', presetCollisionMask('right'), box(8, 0, 8, 16)], ['the center', presetCollisionMask('center'), box(2, 2, 12, 12)], ['a custom mask', custom, box(5, 3, 5, 6)],
  ])('%s, as the dialog saves it', (_name, collisionMask, cells) => {
    const left = Math.floor(pixels(cells.offsetX))
    const top = Math.floor(pixels(cells.offsetY))
    const expected = box(left, top, Math.ceil(pixels(cells.offsetX + cells.width)) - left, Math.ceil(pixels(cells.offsetY + cells.height)) - top)
    expect(read(size, { collisionMask, hitbox: deriveHitboxFromMask(collisionMask, size, size) })).toEqual(expected)
    expect(read(size, { collisionMask })).toEqual(expected)
  })
})

it('keeps other saved hitboxes and an empty one', () => {
  expect(read(32, { hitbox: box(3, 4, 5, 6) })).toEqual(box(3, 4, 5, 6))
  expect(read(32, { collisionMask: custom, hitbox: box(3, 4, 5, 6) })).toEqual(box(3, 4, 5, 6))
  expect(read(32, { collisionMask: emptyMask(), hitbox: box(0, 0, 0, 0) })).toEqual(box(0, 0, 0, 0))
})

it.each([box(0, 0, 16, 16), box(0, 12, 16, 4), box(2, 6, 12, 10)])('TESS-555: takes a saved hitbox as pixels, whatever its size is', (hitbox) => {
  expect(read(32, { hitbox })).toEqual(hitbox)
  expect(read(32, { collisionMask: presetCollisionMask('full'), hitbox })).toEqual(hitbox)
})

it('supports tiles that are not square', () => {
  expect(read(8, { hitbox: defaultHitboxForType('water', true, 32, 8) }, 32)).toEqual(box(0, 6, 32, 2))
})

it.each(SIZES)('shows the hitbox of water with %i px in the cells of the dialog', (size) => {
  const mask = maskFromHitbox(defaultHitboxForType('water', true, size, size), size, size)
  expect(mask.map((row) => row.every(Boolean))).toEqual(Array.from({ length: 16 }, (_, y) => y >= 12))
  expect(mask[11].some(Boolean)).toBe(false)
})
