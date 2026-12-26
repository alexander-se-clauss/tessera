import { describe, expect, it } from 'vitest'
import type { Facing } from '../../../model/spriteActions'
import type { EnemyMovement } from '../../../model/types'
import { directionDelta } from '../directionDelta'
import { createMovement, type Walker } from '../enemyMovement'

type Limits = Partial<Record<Facing, number>>

/** An enemy that can go up to the limits, in tiles from its start. */
function makeWalker(limits: Limits = {}) {
  const at = { x: 0, y: 0 }
  const facings: Facing[] = []
  const room = (direction: Facing, tiles: number) => {
    const delta = directionDelta(direction)
    return Math.max(0, Math.min(tiles, (limits[direction] ?? Infinity) - (at.x * delta.x + at.y * delta.y)))
  }
  const walker: Walker = {
    offset: () => ({ ...at }),
    room,
    face: (direction) => { if (facings.at(-1) !== direction) facings.push(direction) },
    settle: () => {},
    walk: (direction, tiles) => {
      const walked = room(direction, tiles)
      const delta = directionDelta(direction)
      if (facings.at(-1) !== direction) facings.push(direction)
      at.x += delta.x * walked
      at.y += delta.y * walked
      return walked
    },
  }
  return { at, facings, walker, limits }
}

/** The same numbers in every run. */
function makeRandom(seed = 1) {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

const FRAME = 0.02
function run(movement: EnemyMovement, { facing = 'down' as Facing, limits = {} as Limits, seconds = 60, speed = 2, frame = FRAME, seed = 1 } = {}) {
  const enemy = makeWalker(limits)
  const mover = createMovement(movement, facing, makeRandom(seed))
  const path: Array<{ x: number; y: number; isWalking: boolean }> = []
  for (let time = 0; time < seconds; time += frame) {
    const isWalking = mover.update(frame, speed, enemy.walker)
    path.push({ ...enemy.at, isWalking })
  }
  return { ...enemy, mover, path, range: (axis: 'x' | 'y') => [Math.min(...path.map((point) => point[axis])), Math.max(...path.map((point) => point[axis]))] }
}

it('stands', () => {
  const { path, facings } = run({ type: 'stand' })
  expect(path.every(({ x, y, isWalking }) => x === 0 && y === 0 && !isWalking)).toBe(true)
  expect(facings).toEqual(['down'])
})

describe('patrol', () => {
  const horizontal: EnemyMovement = { type: 'patrol', axis: 'horizontal', distance: 3 }

  it.each([
    ['right', 'horizontal', [0, 3], [0, 0]], ['left', 'horizontal', [-3, 0], [0, 0]], ['up', 'horizontal', [0, 3], [0, 0]],
    ['up', 'vertical', [0, 0], [-3, 0]], ['down', 'vertical', [0, 0], [0, 3]], ['left', 'vertical', [0, 0], [0, 3]],
  ] as const)('looking %s, %s: goes the distance and back', (facing, axis, x, y) => {
    const { range, path } = run({ type: 'patrol', axis, distance: 3 }, { facing })
    range('x').forEach((value, index) => expect(value).toBeCloseTo(x[index], 1))
    range('y').forEach((value, index) => expect(value).toBeCloseTo(y[index], 1))
    expect(path.every(({ isWalking }) => isWalking)).toBe(true)
  })

  it('turns around at an obstacle', () => {
    const { range, facings } = run(horizontal, { limits: { right: 1.5 } })
    expect(range('x')[1]).toBeCloseTo(1.5, 1)
    expect(range('x')[1]).toBeLessThanOrEqual(1.5)
    expect(range('x')[0]).toBeCloseTo(0, 1)
    expect(facings.slice(0, 3)).toEqual(['right', 'left', 'right'])
  })

  it('is at the same place after the same time, whatever the frames are', () => {
    // 2 tiles per second for 3 seconds: 3 tiles out and 3 back.
    for (const frame of [0.01, 0.1, 0.5, 3]) expect(run(horizontal, { seconds: 2.999, frame }).at.x).toBeCloseTo(0, 5)
  })

  it('stands without trembling while there is no room, and goes on when there is', () => {
    const { facings, path, limits, mover, walker, at } = run(horizontal, { limits: { right: 0, left: 0 } })
    expect(facings).toEqual([])
    expect(path.some(({ isWalking }) => isWalking)).toBe(false)
    limits.right = Infinity
    expect(mover.update(0.5, 2, walker)).toBe(true)
    expect(at.x).toBeCloseTo(1)
  })

  it('goes back when something appears on its way out, and stays if it is closed in', () => {
    const { facings, path } = run(horizontal, { limits: { right: 0.1 } })
    expect(facings).toEqual(['right'])
    expect(path.at(-1)).toEqual({ x: 0.1, y: 0, isWalking: false })
  })
})

describe('wander', () => {
  const wander: EnemyMovement = { type: 'wander', radius: 2 }

  it('stays within the radius, and goes in all directions with pauses', () => {
    for (const seed of [1, 2, 3]) {
      const { path, facings } = run(wander, { seconds: 300, seed })
      expect(Math.max(...path.map(({ x, y }) => Math.hypot(x, y)))).toBeLessThanOrEqual(2 + 1e-6)
      expect(new Set(facings).size).toBe(4)
      const walking = path.filter(({ isWalking }) => isWalking).length / path.length
      expect(walking).toBeGreaterThan(0.2)
      expect(walking).toBeLessThan(0.8)
    }
  })

  it('starts with a pause of at least half a second', () => {
    expect(run(wander, { seconds: 0.5 }).at).toEqual({ x: 0, y: 0 })
  })

  it('uses only the way that is free, and none in a cell without an exit', () => {
    const corridor = run(wander, { seconds: 200, limits: { up: 0, down: 0.1 } })
    expect(corridor.range('y')).toEqual([0, 0])
    expect(new Set(corridor.facings)).toEqual(new Set(['left', 'right']))
    expect(run(wander, { limits: { up: 0, down: 0, left: 0, right: 0 } }).facings).toEqual([])
  })

  it('pauses when something gets in its way', () => {
    const enemy = makeWalker()
    const mover = createMovement(wander, 'down', makeRandom())
    while (!mover.update(FRAME, 2, enemy.walker));
    const { x, y } = enemy.at
    Object.assign(enemy.limits, { up: -y, down: y, left: -x, right: x })
    mover.update(FRAME, 2, enemy.walker)
    expect(mover.update(FRAME, 2, enemy.walker)).toBe(false)
    expect(enemy.at).toEqual({ x, y })
  })

  it('stays within the radius with long frames and a high speed', () => {
    const { path } = run(wander, { seconds: 600, frame: 5, speed: 20 })
    expect(Math.max(...path.map(({ x, y }) => Math.hypot(x, y)))).toBeLessThanOrEqual(2 + 1e-6)
  })
})
