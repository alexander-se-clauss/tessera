import { describe, expect, it } from 'vitest'
import type { Facing } from '../../../model/spriteActions'
import type { EnemyMovement, EnemySenses } from '../../../model/types'
import { directionDelta } from '../directionDelta'
import { EnemyBehavior, type Quarry } from '../EnemyBehavior'
import type { Walker } from '../enemyMovement'

const SENSES: EnemySenses = { range: 3, giveUpRange: 5, needsClearView: false, reaction: 'follow', followSpeed: 2 }
const FRAME = 0.02

/** An enemy at 0,0 in an open field. The player touches it at a distance of one tile. */
function setup({ senses = {}, movement = { type: 'stand' }, facing = 'up', player = { x: 10, y: 0 } }: {
  senses?: Partial<EnemySenses> | null; movement?: EnemyMovement; facing?: Facing; player?: { x: number; y: number }
} = {}) {
  const at = { x: 0, y: 0 }
  let start = { x: 0, y: 0 }
  const world = { player, isHidden: false, blocked: new Set<Facing>() }
  const facings: Facing[] = [facing]
  const turn = (direction: Facing) => { if (facings.at(-1) !== direction) facings.push(direction) }
  const way = () => ({ x: world.player.x - at.x, y: world.player.y - at.y })
  const walker: Walker = {
    offset: () => ({ x: at.x - start.x, y: at.y - start.y }),
    room: (direction, tiles) => (world.blocked.has(direction) ? 0 : tiles),
    face: turn,
    settle: () => { start = { ...at } },
    walk: (direction, tiles) => {
      turn(direction)
      if (world.blocked.has(direction)) return 0
      const delta = directionDelta(direction)
      at.x += delta.x * tiles
      at.y += delta.y * tiles
      return tiles
    },
  }
  const quarry: Quarry = {
    way,
    isTouching: () => Math.abs(way().x) <= 1 && Math.abs(way().y) <= 1,
    side: () => (Math.abs(way().x) >= Math.abs(way().y) ? (way().x < 0 ? 'left' : 'right') : (way().y < 0 ? 'up' : 'down')),
    isInClearView: () => !world.isHidden,
  }
  const behavior = new EnemyBehavior({ movement, senses: senses && { ...SENSES, ...senses }, moveSpeed: 1, facing, random: () => 0.5 })
  const run = (seconds: number, frame = FRAME) => {
    let isWalking = false
    for (let rest = seconds; rest > 1e-9; rest -= frame) isWalking = behavior.update(Math.min(rest, frame), walker, quarry)
    return isWalking
  }
  return { at, world, facings, behavior, run }
}

describe('ranges', () => {
  it('notices the player exactly at the first range and gives up beyond the second', () => {
    const { world, behavior, run } = setup({ senses: { reaction: 'turn' } })
    const noticesAt = (x: number, y = 0) => {
      world.player = { x, y }
      run(FRAME)
      return behavior.hasNoticedPlayer
    }
    expect([3.01, 3, 3.01, 5, 5.01, 5, 3.01].map((x) => noticesAt(x))).toEqual([false, true, true, true, false, false, false])
    // As the crow flies, not by cells.
    expect(noticesAt(2.5, 2.5)).toBe(false)
    expect(noticesAt(1.8, 2.4)).toBe(true)
  })

  it('can be the same', () => {
    const { world, behavior, run } = setup({ senses: { reaction: 'turn', giveUpRange: 3 }, player: { x: 3, y: 0 } })
    run(1)
    expect(behavior.hasNoticedPlayer).toBe(true)
    world.player = { x: 3.1, y: 0 }
    run(FRAME)
    expect(behavior.hasNoticedPlayer).toBe(false)
  })

  it('have no effect without senses', () => {
    const { at, facings, run } = setup({ senses: null, player: { x: 2, y: 0 } })
    expect(run(2)).toBe(false)
    expect([at, facings]).toEqual([{ x: 0, y: 0 }, ['up']])
  })
})

describe('clear view', () => {
  it('is needed to notice the player', () => {
    const { world, behavior, run } = setup({ senses: { needsClearView: true, reaction: 'turn' }, player: { x: 2, y: 0 } })
    world.isHidden = true
    run(2)
    expect(behavior.hasNoticedPlayer).toBe(false)
    world.isHidden = false
    run(FRAME)
    expect(behavior.hasNoticedPlayer).toBe(true)
  })

  it('can be lost for a short time, but not for a second', () => {
    const { world, behavior, run } = setup({ senses: { needsClearView: true, reaction: 'turn' }, player: { x: 2, y: 0 } })
    run(FRAME)
    for (let time = 0; time < 3; time += 1) {
      world.isHidden = true
      run(0.9)
      expect(behavior.hasNoticedPlayer).toBe(true)
      world.isHidden = false
      run(FRAME)
    }
    world.isHidden = true
    run(1)
    expect(behavior.hasNoticedPlayer).toBe(false)
  })

  it('does not matter if it is not needed', () => {
    const { world, behavior, run } = setup({ player: { x: 2, y: 0 } })
    world.isHidden = true
    run(3)
    expect(behavior.hasNoticedPlayer).toBe(true)
  })
})

describe('turning', () => {
  it('looks at the player without walking, and in the start direction afterwards', () => {
    const { at, world, facings, run } = setup({ senses: { reaction: 'turn' }, player: { x: 2, y: 0 } })
    expect(run(1)).toBe(false)
    world.player = { x: 0, y: 2 }
    run(1)
    world.player = { x: 0, y: 9 }
    run(1)
    expect([at, facings]).toEqual([{ x: 0, y: 0 }, ['up', 'right', 'down', 'up']])
  })

  it('interrupts a patrol, which then goes on from there', () => {
    const { at, world, run } = setup({ senses: { reaction: 'turn' }, movement: { type: 'patrol', axis: 'horizontal', distance: 4 } })
    run(1.5)
    world.player = { x: 1.5, y: 2 }
    run(3)
    expect(at.x).toBeCloseTo(1.5)
    world.player = { x: 20, y: 20 }
    run(1)
    expect(at.x).toBeCloseTo(2.5)
  })
})

describe('following', () => {
  it('goes along the longer distance first, stops at the player and faces it', () => {
    const { at, facings, run } = setup({ senses: { range: 9, giveUpRange: 9 }, player: { x: 6, y: 0.5 } })
    run(1)
    expect(at).toEqual({ x: expect.closeTo(2), y: 0 })
    expect(run(5)).toBe(false)
    expect(at.x).toBeCloseTo(5, 1)
    expect(facings).toEqual(['up', 'right'])
  })

  it('takes the other axis if the first one is blocked, and stands when both are of no use', () => {
    const { at, world, facings, run } = setup({ player: { x: 2.5, y: 1.5 } })
    world.blocked.add('right')
    expect(run(3)).toBe(false)
    expect(at).toEqual({ x: 0, y: expect.closeTo(1.5, 1) })
    expect(facings).toEqual(['up', 'down', 'right'])
    world.blocked.clear()
    run(1)
    expect(at.x).toBeCloseTo(1.5, 1)
  })

  it('does not tremble on a diagonal way or near a corner', () => {
    const diagonal = setup({ senses: { range: 9, giveUpRange: 9 }, player: { x: 5, y: 5 } })
    diagonal.run(10)
    expect(diagonal.facings.length).toBeLessThanOrEqual(12)
    const corner = setup({ player: { x: 2, y: 2 } })
    corner.world.blocked.add('right').add('down')
    corner.run(3)
    expect(corner.facings).toEqual(['up', 'right'])
  })

  it('goes as far in long frames', () => {
    const { at, run } = setup({ player: { x: 2.5, y: 0 } })
    run(0.6, 0.1)
    expect(at.x).toBeCloseTo(1.2)
  })
})

describe('the way back', () => {
  const patrol: EnemyMovement = { type: 'patrol', axis: 'horizontal', distance: 2 }

  it('leads to the start, and the own movement starts again', () => {
    const { at, world, run } = setup({ movement: patrol, facing: 'right' })
    world.player = { x: 0, y: 3 }
    run(1)
    world.player = { x: 20, y: 20 }
    let isBack = false
    for (let time = 0; time < 3 && !isBack; time += FRAME) {
      run(FRAME)
      isBack = Math.hypot(at.x, at.y) < 1e-6
    }
    expect(isBack).toBe(true)
    run(1)
    expect(at).toEqual({ x: expect.closeTo(1), y: expect.closeTo(0) })
  })

  it('ends after a second without progress, and the place becomes the new start', () => {
    const { at, world, run } = setup({ movement: patrol, facing: 'right' })
    world.player = { x: 0, y: 3 }
    run(1)
    world.player = { x: 20, y: 20 }
    world.blocked.add('up')
    run(1 + FRAME)
    const { x, y } = at
    expect(y).toBeCloseTo(2)
    run(1)
    expect(at).toEqual({ x: expect.closeTo(x + 1, 1), y })
    run(2)
    expect(at.x).toBeLessThan(x + 2)
    expect(at.y).toBe(y)
  })

  it('goes on after a short obstacle, and is left when the player is noticed again', () => {
    const { at, world, behavior, run } = setup({ player: { x: 0, y: 3 } })
    run(1)
    world.player = { x: 20, y: 20 }
    world.blocked.add('up')
    run(0.8)
    world.blocked.clear()
    run(0.5)
    expect(at.y).toBeCloseTo(1)
    world.player = { x: 2, y: at.y }
    run(FRAME)
    expect(behavior.hasNoticedPlayer).toBe(true)
    world.player = { x: -20, y: 0 }
    run(3)
    expect([at.x, at.y]).toEqual([expect.closeTo(0), expect.closeTo(0)])
  })
})
