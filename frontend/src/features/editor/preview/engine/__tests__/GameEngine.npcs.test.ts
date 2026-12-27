// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { SpriteState } from '../../../model/sprite'
import type { Facing } from '../../../model/spriteActions'
import type { GameMap, PlacedNpc } from '../../../model/types'
import { npcFigures } from '../NpcFigure'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind, sprite, SWORD } from './harness/enemies'

const SIZE = { width: 7, height: 7 }
const npc = (x: number, y: number, facing: Facing = 'down', spriteId = 5): PlacedNpc => ({ id: `npc-${x}-${y}`, spriteId, x, y, facing })
const image = { name: 'npc' } as unknown as HTMLCanvasElement
const spriteWith = (...states: SpriteState[]) => new Map([[5, { sprite: { ...sprite, states }, image }]])
const SPRITES = spriteWith(makeState('idle', [makeFrame(0, 0)]))

const start = (map: Partial<GameMap>, options: Parameters<typeof createEngine>[0] = {}) => {
  const game = createEngine({ map: makeMap(1, 'Test', { ...SIZE, ...map }), npcSprites: SPRITES, ...options })
  return {
    ...game,
    npcs: () => game.drawn().filter(({ name }) => name === 'npc').map(({ x, y }) => [x, y]),
    /** In quarters of a tile. The player can stop less than a pixel inside of an obstacle. */
    place: () => [game.player.walkingArea.x, game.player.walkingArea.y].map((value) => Math.round((value / TILE) * 4) / 4),
    walk: (key: string, seconds: number) => { game.press(key); game.advance(seconds); game.release(key) },
  }
}

describe('TESS-452: drawing NPCs', () => {
  it('shows each one once in its cell, also after time has passed', () => {
    const { npcs, advance } = start({ npcs: [npc(2, 1), npc(4, 3)] })
    expect(npcs()).toEqual([[32, 16], [64, 48]])
    advance(3)
    expect(npcs()).toEqual([[32, 16], [64, 48]])
  })

  it('puts the feet of a larger sprite on the lower edge of the cell', () => {
    const tall = spriteWith(makeState('idle', [makeFrame(0, 0, { pixelW: 24, pixelH: 32 })]))
    expect(start({ npcs: [npc(2, 2)] }, { npcSprites: tall }).npcs()).toEqual([[28, 16]])
  })

  it('moves with the camera', () => {
    const { npcs, walk, engine } = start({ width: 30, npcs: [npc(8, 1)] }, { spawn: { x: 2, y: 4 } })
    expect(npcs()).toEqual([[128, 16]])
    walk('d', 2)
    expect(engine['camera'].x).toBeGreaterThan(0)
    expect(npcs()).toEqual([[Math.round(128 - engine['camera'].x), 16]])
  })

  it('is behind the player below it and in front of the player above it', () => {
    const order = (y: number) => start({ npcs: [npc(2, 2)] }, { spawn: { x: 2, y } }).drawn().map(({ name }) => name)
    expect(order(3)).toEqual(['npc', 'player'])
    expect(order(1)).toEqual(['player', 'npc'])
  })

  it('skips a sprite that is missing or has no frames, but still blocks', () => {
    const game = start({ npcs: [npc(2, 1, 'down', 99)] }, { spawn: { x: 1, y: 1 } })
    expect(game.npcs()).toEqual([])
    game.walk('d', 1)
    expect(game.place()).toEqual([1, 1])
    expect(start({ npcs: [npc(2, 1)] }, { npcSprites: spriteWith() }).drawn().map(({ name }) => name)).toEqual(['player'])
  })

  it.each<[Facing, number, boolean]>([
    ['down', 0, false],
    ['right', 16, false],
    // Mirrors "right".
    ['left', 16, true],
    // Has no idle state, so it uses the walk state.
    ['up', 48, false],
  ])('looks %s', (facing, sourceX, isMirrored) => {
    const right = makeState('idle_right', [makeFrame(16, 0)])
    const states = [
      makeState('idle', [makeFrame(0, 0)]), right, { ...makeState('idle_left', []), mirrorOf: right.id }, makeState('walk_up', [makeFrame(48, 0)]),
    ]
    const [figure] = npcFigures({ tileWidth: TILE, tileHeight: TILE, npcs: [npc(0, 0, facing)] }, spriteWith(...states))
    const ctx = { save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() }
    figure.drawAt(ctx as unknown as CanvasRenderingContext2D, image, 0, 0)
    expect(ctx.drawImage).toHaveBeenCalledTimes(1)
    expect(ctx.drawImage.mock.calls[0][1]).toBe(sourceX)
    expect(ctx.scale.mock.calls).toEqual(isMirrored ? [[-1, 1]] : [])
  })
})

describe('TESS-452: blocking', () => {
  it.each([
    ['d', { x: 1, y: 3 }],
    ['a', { x: 5, y: 3 }],
    ['s', { x: 3, y: 1 }],
    ['w', { x: 3, y: 5 }],
  ])('stops the player who walks with "%s" next to it', (key, spawn) => {
    const { walk, place, npcs } = start({ npcs: [npc(3, 3)] }, { spawn })
    walk(key, 2)
    const delta = { d: [-1, 0], a: [1, 0], s: [0, -1], w: [0, 1] }[key]!
    expect(place()).toEqual([3 + delta[0], 3 + delta[1]])
    expect(npcs()).toEqual([[48, 48]])
  })

  it('leaves the cells around it free', () => {
    const { walk, place } = start({ npcs: [npc(3, 3)] }, { spawn: { x: 2, y: 3 } })
    walk('w', 0.25)
    walk('d', 0.5)
    walk('s', 0.5)
    walk('a', 0.5)
    walk('w', 0.25)
    expect(place()).toEqual([2, 3])
  })

  it.each([['moved', [npc(3, 5)]], ['removed', []]])('frees the cell of an NPC that was %s', (_, npcs) => {
    const { walk, place } = start({ npcs }, { spawn: { x: 1, y: 3 } })
    walk('d', 0.75)
    expect(place()).toEqual([4, 3])
  })

  it('stops a pushed block', () => {
    const crate = makeObjectType('crate', 'crate', 0)
    const block = makeObject('block', 'crate', 2, 1)
    block.properties = { ...block.properties, movement: { pattern: 'push_infinite' } as never }
    const { walk, find } = start(
      { npcs: [npc(5, 1)], objects: [block] },
      { spawn: { x: 1, y: 1 }, objectTypes: [{ ...crate, config: { ...crate.config, defaultSolid: true } }] },
    )
    walk('d', 2)
    expect(find('block').x).toBe(4)
  })

  it('starts the player next to an NPC instead of inside of it', () => {
    const { place } = start({ npcs: [npc(3, 3)] }, { spawn: { x: 3, y: 3 } })
    expect(place()).not.toEqual([3, 3])
  })
})

describe('TESS-452: other maps and new runs', () => {
  const left = groupMap(1, 0, 0, { width: 10, height: 8, npcs: [npc(7, 0)] })
  const right = groupMap(2, 1, 0, { width: 10, height: 8, npcs: [npc(3, 4), npc(5, 7)] })

  it('shows the NPCs of both maps during the change, and blocks with those of the current map', async () => {
    const game = start({}, { map: left, maps: [left, right], spawn: { x: 9, y: 4 } })
    expect(game.npcs()).toEqual([[112, 0]])
    game.press('d')
    game.advance(0.1)
    await game.settle()
    game.advance(0.1)
    expect(game.npcs()).toHaveLength(3)
    game.advance(3)
    expect(game.mapId()).toBe(2)
    expect(game.npcs()).toEqual([[48, 64], [80, 112]])
    expect(game.place()).toEqual([2, 4])
    game.release('d')

    game.press('a')
    game.advance(1)
    await game.settle()
    game.advance(3)
    game.release('a')
    expect(game.mapId()).toBe(1)
    expect(game.npcs()).toEqual([[112, 0]])
    expect(game.place()[0]).toBeLessThan(3)
  })

  it('does not let the player in where an NPC stands', async () => {
    const blocked = { ...right, npcs: [npc(0, 4)] }
    const game = start({}, { map: left, maps: [left, blocked], spawn: { x: 9, y: 4 } })
    game.press('d')
    game.advance(0.1)
    await game.settle()
    game.advance(1)
    expect(game.mapId()).toBe(1)
  })

  it('stays in place when the player respawns', () => {
    const { engine, npcs, walk, place } = start({ npcs: [npc(3, 3)] }, { spawn: { x: 1, y: 3 } })
    engine.finishRun({ kind: 'death' })
    expect(npcs()).toEqual([[48, 48]])
    walk('d', 2)
    expect(place()).toEqual([2, 3])
  })
})

describe('TESS-452: combat and triggers', () => {
  const door = () => makeEvent(1, 6, 6, { type: 'message', properties: { text: 'Won', activation: 'on_trigger', listener: { triggerId: 'won' } } })
  const strike = (game: ReturnType<typeof start>) => {
    game.player.direction = 'right'
    game.tap('j')
    game.advance(0.4)
  }

  it('is not hit by a strike, and does not cover the enemy behind it', () => {
    const slime = { ...enemy('slime', 3, 1), triggerId: 'won' }
    const game = start({ npcs: [npc(2, 1)], enemies: [slime] }, {
      ...SWORD, spawn: { x: 1, y: 1 }, enemyKinds: new Map([['slime', kind({ type: 'stand' })]]), events: [door()],
    })
    strike(game)
    expect(game.engine['livingEnemies']).toEqual([])
    expect(game.engine['dialogue'].isOpen).toBe(true)
    expect(game.npcs()).toEqual([[32, 16]])
  })

  it('does not count for the trigger of defeated enemies', () => {
    const game = start({ npcs: [npc(2, 1)] }, { ...SWORD, spawn: { x: 1, y: 1 }, events: [door()] })
    strike(game)
    expect(game.engine['dialogue'].isOpen).toBe(false)
    expect(game.engine['cues'].isEmpty).toBe(true)
  })

  it('leaves a saved "npc" event in the same cell usable', () => {
    const event = makeEvent(1, 2, 1, { type: 'npc', name: 'npc', properties: { interaction: { type: 'trigger', triggerId: 'talked' } } })
    const game = start({ npcs: [npc(2, 1)] }, { spawn: { x: 1, y: 1 }, events: [event] })
    const received = vi.spyOn(game.engine as unknown as { fireTrigger: (id: string) => void }, 'fireTrigger')
    game.player.direction = 'right'
    game.tap('k')
    game.advance(0.04)
    expect(received).toHaveBeenCalledWith('talked', expect.anything())
  })
})
