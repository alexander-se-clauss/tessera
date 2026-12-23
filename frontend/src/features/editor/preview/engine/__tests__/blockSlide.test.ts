import { describe, expect, it, vi } from 'vitest'
import { makeObject } from '../../../__tests__/harness/fixtures'
import type { MovementPattern } from '../../../model/types'
import { planBlockSlide } from '../blockSlide'

const HITBOX = { offsetX: 0, offsetY: 0, width: 1, height: 1 }

function block(x: number, y: number, pattern?: MovementPattern) {
  const object = makeObject('block', 'crate', x, y)
  return { ...object, properties: { ...object.properties, movement: pattern ? { pattern } : null } }
}

/** A map with 5x3 cells. The obstacles are cells like "3,1". */
function obstacles({ hitboxes = [] as string[], objects = [] as string[] } = {}) {
  return {
    map: { width: 5, height: 3 },
    collision: { getHitbox: (x: number, y: number) => (hitboxes.includes(`${x},${y}`) ? HITBOX : null) },
    objectCollisionWithout: vi.fn(() => ({ isSolid: (x: number, y: number) => objects.includes(`${x},${y}`) })),
  }
}

describe('planBlockSlide', () => {
  it.each([
    ['left', 1, 1],
    ['right', 3, 1],
    ['up', 2, 0],
    ['down', 2, 2],
  ] as const)('moves a block that can be pushed once by one tile %s', (direction, toX, toY) => {
    expect(planBlockSlide(block(2, 1, 'push_once'), direction, obstacles())).toEqual({ toX, toY, duration: 0.15 })
  })

  it('moves a block that can be pushed again to the border, 0.15 s per tile', () => {
    expect(planBlockSlide(block(0, 1, 'push_infinite'), 'right', obstacles())).toEqual({ toX: 4, toY: 1, duration: 4 * 0.15 })
    expect(planBlockSlide(block(0, 2, 'push_infinite'), 'up', obstacles())).toEqual({ toX: 0, toY: 0, duration: 2 * 0.15 })
  })

  it.each([['a hitbox', { hitboxes: ['3,1'] }], ['a solid object', { objects: ['3,1'] }]])('stops before %s', (_name, cells) => {
    expect(planBlockSlide(block(0, 1, 'push_infinite'), 'right', obstacles(cells))).toMatchObject({ toX: 2, toY: 1 })
  })

  it.each(['push_once', 'push_infinite'] as const)('does not move %s against an obstacle or the border', (pattern) => {
    expect(planBlockSlide(block(2, 1, pattern), 'right', obstacles({ hitboxes: ['3,1'] }))).toBeNull()
    expect(planBlockSlide(block(2, 1, pattern), 'right', obstacles({ objects: ['3,1'] }))).toBeNull()
    expect(planBlockSlide(block(4, 1, pattern), 'right', obstacles())).toBeNull()
    expect(planBlockSlide(block(2, 0, pattern), 'up', obstacles())).toBeNull()
  })

  it('leaves out the block itself and does not change it', () => {
    const cells = obstacles()
    const pushed = block(2, 1, 'push_once')
    const before = structuredClone(pushed)
    planBlockSlide(pushed, 'right', cells)
    expect(cells.objectCollisionWithout).toHaveBeenCalledExactlyOnceWith('block')
    expect(pushed).toEqual(before)
  })

  it.each([undefined, 'patrol', 'bounce'] as const)('does not look for obstacles with the movement %s', (pattern) => {
    const cells = obstacles()
    expect(planBlockSlide(block(2, 1, pattern), 'right', cells)).toBeNull()
    expect(cells.objectCollisionWithout).not.toHaveBeenCalled()
  })
})
