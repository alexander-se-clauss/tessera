import { expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { SpriteDefinition } from '../../../model/sprite'
import { Actor } from '../Actor'
import { CollisionMap } from '../CollisionMap'
import { ObjectCollisionMap } from '../ObjectCollisionMap'

const TILE = 16
const SPRITE: SpriteDefinition = {
  id: '1', projectId: '1', name: 'Slime', imageUrl: '', blockedColors: [], actions: [], baseFrameWidth: TILE, baseFrameHeight: TILE,
  columns: 1, rows: 1, states: [makeState('idle', [makeFrame(0, 0)])], createdAt: '', updatedAt: '',
}
const crateType = makeObjectType('crate', 'Crate', 0)
const TYPES = new Map([['crate', { ...crateType, config: { ...crateType.config, defaultSolid: true } }]])

/** An actor in the cell 1,1 of a map with 7x3 tiles. Its box is smaller than the sprite. */
function setup({ wall, crate }: { wall?: [number, number]; crate?: [number, number] }) {
  const map = makeMap(1, 'Test', { width: 7, height: 3 }, { collision: wall ? [{ x: wall[0], y: wall[1], tilesetId: null, tileIndex: 0 }] : [] })
  const object = crate ? makeObject('crate', 'crate', ...crate) : null
  const actor = new Actor({ sprite: SPRITE, collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 }, tileW: TILE, tileH: TILE })
  actor.placeOnTile(1, 1, TILE, TILE)
  actor.direction = 'right'
  const collision = new CollisionMap(map, new Map())
  const objects = new ObjectCollisionMap(object ? [object] : [], TYPES)
  return { actor, object, walk: (distance: number) => actor.move(distance, collision, objects) }
}

it('walks the distance in its direction', () => {
  const { actor, walk } = setup({})
  expect(walk(20.5)).toBeNull()
  expect([actor.collisionX, actor.collisionY]).toEqual([TILE + 20.5, TILE])
})

it('stops at terrain and reports it', () => {
  const { actor, walk } = setup({ wall: [4, 1] })
  expect(walk(100)).toBe('terrain')
  expect(actor.collisionX).toBe(4 * TILE - 12)
})

it('stops at a solid object and reports it', () => {
  const { actor, object, walk } = setup({ crate: [4, 1] })
  expect(walk(100)).toBe(object)
  expect(actor.collisionX).toBe(4 * TILE - 12)
})

it('leaves an object that became solid where it stands, but does not come back', () => {
  const { actor, object, walk } = setup({ crate: [1, 1] })
  expect(walk(30)).toBeNull()
  actor.direction = 'left'
  expect(walk(30)).toBe(object)
  expect(actor.collisionX).toBe(2 * TILE)
})

it('TESS-423: alternates one crop every 150 ms without moving the off-center collision anchor', () => {
  const frame = makeFrame(0, 0, { pixelW: 13, duration: 150 })
  const sprite = { ...SPRITE, states: [makeState('idle', [frame, { ...frame, flipX: true }])] }
  const actor = new Actor({ sprite, collisionBox: { width: 4, height: 6, offsetX: 1, offsetY: 9 }, tileW: TILE, tileH: TILE })
  actor.placeOnTile(1, 1, TILE, TILE)
  const anchor = { ...actor.collisionBox }
  const ctx = { save: vi.fn(), restore: vi.fn(), scale: vi.fn(), translate: vi.fn(), drawImage: vi.fn() }
  const image = {} as HTMLImageElement
  const draw = (dt: number) => {
    actor.updateAnimation(dt, false)
    actor.draw(ctx as unknown as CanvasRenderingContext2D, image, 0, 0)
    expect(actor.collisionBox).toEqual(anchor)
  }
  draw(0.149)
  expect(ctx.drawImage).toHaveBeenLastCalledWith(image, 0, 0, 13, 16, 15, 7, 13, 16)
  draw(0.001)
  expect(ctx.translate).toHaveBeenCalledWith(28, 7)
  expect(ctx.scale).toHaveBeenCalledWith(-1, 1)
  expect(ctx.drawImage).toHaveBeenLastCalledWith(image, 0, 0, 13, 16, 0, 0, 13, 16)
  draw(0.15)
  expect(ctx.drawImage).toHaveBeenLastCalledWith(image, 0, 0, 13, 16, 15, 7, 13, 16)
})
