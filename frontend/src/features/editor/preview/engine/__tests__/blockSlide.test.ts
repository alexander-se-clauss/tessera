import { describe, expect, it, vi } from 'vitest'
import { makeObject } from '../../../__tests__/harness/fixtures'
import type { MapObject, MovementPattern } from '../../../model/types'
import { type BlockSpan, planBlockSlide as planWithDuration, type SlideObstacles } from '../blockSlide'
import type { Direction } from '../PlayerEntity'

const SINGLE = { x: 1, y: 1 }
const HITBOX = { offsetX: 0, offsetY: 0, width: 1, height: 1 }

function block(x: number, y: number, pattern?: MovementPattern) {
  const object = makeObject('block', 'crate', x, y)
  return { ...object, properties: { ...object.properties, movement: pattern ? { pattern } : null } }
}

/** With 0.15 s per tile. */
function planBlockSlide(object: MapObject, span: BlockSpan, direction: Direction, cells: SlideObstacles) {
  return planWithDuration(object, span, direction, cells, 0.15)
}

/** A map with 5x3 cells. The obstacles are cells like "3,1". */
function obstacles({ hitboxes = [] as string[], objects = [] as string[], playerCells = Infinity } = {}) {
  return {
    map: { width: 5, height: 3 },
    collision: { getHitbox: (x: number, y: number) => (hitboxes.includes(`${x},${y}`) ? HITBOX : null) },
    objectCollisionWithout: vi.fn(() => ({ isSolid: (x: number, y: number) => objects.includes(`${x},${y}`) })),
    canPlayerFollow: (cells: number) => cells <= playerCells,
  }
}

describe('planBlockSlide', () => {
  it.each([
    ['left', 1, 1],
    ['right', 3, 1],
    ['up', 2, 0],
    ['down', 2, 2],
  ] as const)('moves a block that can be pushed once by one tile %s', (direction, toX, toY) => {
    expect(planBlockSlide(block(2, 1, 'push_once'), SINGLE, direction, obstacles())).toEqual({ toX, toY, duration: 0.15 })
  })

  it('moves a block that can be pushed again to the border, 0.15 s per tile', () => {
    expect(planBlockSlide(block(0, 1, 'push_infinite'), SINGLE, 'right', obstacles())).toEqual({ toX: 4, toY: 1, duration: 4 * 0.15 })
    expect(planBlockSlide(block(0, 2, 'push_infinite'), SINGLE, 'up', obstacles())).toEqual({ toX: 0, toY: 0, duration: 2 * 0.15 })
  })

  it.each([['a hitbox', { hitboxes: ['3,1'] }], ['a solid object', { objects: ['3,1'] }]])('stops before %s', (_name, cells) => {
    expect(planBlockSlide(block(0, 1, 'push_infinite'), SINGLE, 'right', obstacles(cells))).toMatchObject({ toX: 2, toY: 1 })
  })

  it.each(['push_once', 'push_infinite'] as const)('does not move %s against an obstacle or the border', (pattern) => {
    expect(planBlockSlide(block(2, 1, pattern), SINGLE, 'right', obstacles({ hitboxes: ['3,1'] }))).toBeNull()
    expect(planBlockSlide(block(2, 1, pattern), SINGLE, 'right', obstacles({ objects: ['3,1'] }))).toBeNull()
    expect(planBlockSlide(block(4, 1, pattern), SINGLE, 'right', obstacles())).toBeNull()
    expect(planBlockSlide(block(2, 0, pattern), SINGLE, 'up', obstacles())).toBeNull()
  })

  it('TESS-399: moves only as far as the player can follow', () => {
    const plan = (pattern: MovementPattern, playerCells: number) => planBlockSlide(block(0, 1, pattern), SINGLE, 'right', obstacles({ playerCells }))
    expect(plan('push_infinite', 2)).toEqual({ toX: 2, toY: 1, duration: 2 * 0.15 })
    expect(plan('push_once', 2)).toMatchObject({ toX: 1 })
    expect([plan('push_infinite', 0), plan('push_once', 0)]).toEqual([null, null])
  })

  it('leaves out the block itself and does not change it', () => {
    const cells = obstacles()
    const pushed = block(2, 1, 'push_once')
    const before = structuredClone(pushed)
    planBlockSlide(pushed, SINGLE, 'right', cells)
    expect(cells.objectCollisionWithout).toHaveBeenCalledExactlyOnceWith('block')
    expect(pushed).toEqual(before)
  })

  it.each([undefined, 'patrol', 'bounce'] as const)('does not look for obstacles with the movement %s', (pattern) => {
    const cells = obstacles()
    expect(planBlockSlide(block(2, 1, pattern), SINGLE, 'right', cells)).toBeNull()
    expect(cells.objectCollisionWithout).not.toHaveBeenCalled()
  })

  const WIDE = { x: 2, y: 1 }
  const TALL = { x: 1, y: 2 }

  it.each([
    ['right', WIDE, [1, 1], '3,1'],
    ['down', WIDE, [1, 0], '2,1'],
    ['up', WIDE, [1, 2], '2,1'],
    ['left', WIDE, [1, 1], '0,1'],
    ['down', TALL, [1, 0], '1,2'],
    ['right', TALL, [1, 0], '2,1'],
    ['left', TALL, [2, 0], '1,1'],
    ['up', TALL, [1, 1], '1,0'],
  ] as const)('checks every cell when it moves %s with the size %o', (direction, span, [x, y], obstacle) => {
    for (const pattern of ['push_once', 'push_infinite'] as const) {
      expect(planBlockSlide(block(x, y, pattern), span, direction, obstacles())).not.toBeNull()
      expect(planBlockSlide(block(x, y, pattern), span, direction, obstacles({ hitboxes: [obstacle] }))).toBeNull()
      expect(planBlockSlide(block(x, y, pattern), span, direction, obstacles({ objects: [obstacle] }))).toBeNull()
    }
  })

  it('keeps all cells on the map', () => {
    expect(planBlockSlide(block(3, 1, 'push_once'), WIDE, 'right', obstacles())).toBeNull()
    expect(planBlockSlide(block(1, 1, 'push_once'), TALL, 'down', obstacles())).toBeNull()
    expect(planBlockSlide(block(0, 1, 'push_infinite'), WIDE, 'right', obstacles())).toMatchObject({ toX: 3, toY: 1 })
    expect(planBlockSlide(block(1, 0, 'push_infinite'), TALL, 'down', obstacles())).toMatchObject({ toX: 1, toY: 1 })
  })

  it('stops a long slide before an obstacle that only one cell would hit', () => {
    expect(planBlockSlide(block(0, 0, 'push_infinite'), TALL, 'right', obstacles({ hitboxes: ['3,1'] }))).toMatchObject({ toX: 2, toY: 0 })
  })
})
