// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { Equipment, Loadout } from '../../../model/equipment'
import type { SpriteAction } from '../../../model/spriteActions'
import type { ObjectType } from '../../../model/types'
import { OVERLAY_COLORS } from '../CombatOverlay'
import { createEngine, groupMap } from './harness/createEngine'

const HUD = 16
const step = (id: string) => ({ id, duration: 100, body: null, held: null })
const SWING: SpriteAction = { id: 'swing', name: 'Swing', sequences: { down: { steps: [step('d1'), step('d2')] }, right: { steps: [step('r1')] }, left: { mirrorOf: 'right' } } }
/** Two cells to the right of the player, but only one below. */
const contactAreas = { d1: { x: 4, y: 16, width: 8, height: 16 }, r1: { x: 16, y: 4, width: 32, height: 8 } }
const EQUIPMENT: Equipment = {
  revision: 1, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: 'slash' }],
  actionSets: [{ id: 'slash', name: 'Slash', behavior: { type: 'directional_contact', contactTag: 'blade', damage: 1, contactAreas } }],
}
const LOADOUT: Loadout = { actionBindings: [{ actionSetId: 'slash', spriteActionId: 'swing' }], ownedItemIds: ['sword'], startingSlots: ['sword', null] }

function objectType(id: string, isSolid: boolean, reacts: boolean): ObjectType {
  const type = makeObjectType(id, id, 0)
  type.config = {
    ...type.config, defaultSolid: isSolid,
    ...(reacts && { contactReactions: { destructible: true, hitPoints: 2, defeatStateId: null, responses: [{ contactTag: 'blade', type: 'damage' as const }] } }),
  }
  return type
}
const TYPES = [objectType('dummy', true, true), objectType('rock', true, false), objectType('flower', false, false)]

type Options = { objects?: Array<[type: string, x: number, y: number]>; spawn?: { x: number; y: number }; size?: { width: number; height: number } }

/** The colored rectangles of the overlay, relative to the playfield. */
function setup({ objects = [], spawn = { x: 4, y: 3 }, size = { width: 10, height: 8 } }: Options = {}) {
  const map = makeMap(1, 'Test', { ...size, objects: objects.map(([type, x, y], index) => makeObject(`o${index}`, type, x, y)) })
  const game = createEngine({ map, spawn, equipment: EQUIPMENT, actions: [SWING], player: { loadout: LOADOUT }, objectTypes: TYPES })
  const { engine } = game
  const rects = (color: keyof typeof OVERLAY_COLORS) => {
    const found: number[][] = []
    const ctx = engine['ctx'] as unknown as { fillStyle: string; fillRect: (...rect: number[]) => void }
    const spy = vi.spyOn(ctx, 'fillRect').mockImplementation((...rect) => { if (ctx.fillStyle === OVERLAY_COLORS[color]) found.push(rect) })
    engine['render']()
    spy.mockRestore()
    return found
  }
  /** The corners around all rectangles of a color: left, top, right, bottom. */
  const bounds = (color: keyof typeof OVERLAY_COLORS) => {
    const all = rects(color)
    if (all.length === 0) return null
    return [Math.min(...all.map(([x]) => x)), Math.min(...all.map(([, y]) => y)), Math.max(...all.map(([x, , w]) => x + w)), Math.max(...all.map(([, y, , h]) => y + h))]
  }
  const face = (key: 'a' | 'd') => {
    game.press(key)
    engine['player'].direction = key === 'a' ? 'left' : 'right'
    game.release(key)
  }
  return { ...game, rects, bounds, face, strike: () => { game.tap('j'); game.advance(0.04) } }
}

it('draws nothing until it is switched on, and nothing after it is switched off', () => {
  const { engine, strike, rects } = setup({ objects: [['dummy', 4, 4]] })
  const all = () => (Object.keys(OVERLAY_COLORS) as Array<keyof typeof OVERLAY_COLORS>).flatMap(rects)
  strike()
  expect(all()).toEqual([])
  engine.showContacts(true)
  expect(rects('area')).toEqual([])
  engine.showContacts(false)
  expect(all()).toEqual([])
})

it('shows the player and all objects that react or block', () => {
  const { engine, bounds, rects } = setup({ objects: [['dummy', 1, 1], ['flower', 6, 6]] })
  engine.showContacts(true)
  expect(bounds('player')).toEqual([64, 48, 80, 64])
  expect(bounds('object')).toEqual([16, 16, 32, 32])
  expect(rects('object')).toHaveLength(4)
})

describe('the result of a use', () => {
  it('has a hit on the object, and the part behind it is covered', () => {
    const { engine, face, strike, bounds } = setup({ objects: [['dummy', 5, 3]] })
    engine.showContacts(true)
    face('d')
    strike()
    expect(bounds('area')).toEqual([80, 52, 112, 60])
    expect(bounds('reachable')).toBeNull()
    expect(bounds('covered')).toEqual([80, 52, 112, 60])
    expect(bounds('hit')).toEqual([78, 54, 82, 58])
    expect(bounds('blocked')).toBeNull()
  })

  it('has a block on something solid that does not react', () => {
    const { engine, face, strike, bounds } = setup({ objects: [['rock', 6, 3], ['dummy', 7, 3]] })
    engine.showContacts(true)
    face('d')
    strike()
    expect(bounds('reachable')).toEqual([80, 52, 96, 60])
    expect(bounds('covered')).toEqual([96, 52, 112, 60])
    expect(bounds('hit')).toBeNull()
    expect(bounds('blocked')).toEqual([94, 54, 99, 59])
  })

  it('is mirrored like in the game', () => {
    const { engine, face, strike, bounds } = setup({ objects: [['rock', 2, 3]] })
    engine.showContacts(true)
    face('a')
    strike()
    expect(bounds('area')).toEqual([32, 52, 64, 60])
    expect(bounds('reachable')).toEqual([48, 52, 64, 60])
    expect(bounds('covered')).toEqual([32, 52, 48, 60])
  })

  it('stays after the step for a while, but not until the next use', () => {
    const { engine, strike, advance, bounds } = setup()
    engine.showContacts(true)
    strike()
    advance(1)
    expect(bounds('area')).toEqual([68, 64, 76, 80])
    advance(0.6)
    expect(bounds('area')).toBeNull()
  })

  it('stays while the game is paused, and is drawn above the dark layer', () => {
    const { engine, strike, bounds } = setup()
    engine.showContacts(true)
    strike()
    engine.pause()
    engine['running'] = true
    vi.stubGlobal('requestAnimationFrame', () => 0)
    engine['loop'](performance.now() + 60_000)
    expect(bounds('area')).toEqual([68, 64, 76, 80])

    const styles: string[] = []
    const ctx = engine['ctx'] as unknown as { fillStyle: string; fillRect: () => void }
    vi.spyOn(ctx, 'fillRect').mockImplementation(() => { styles.push(ctx.fillStyle) })
    engine['render']()
    expect(styles.lastIndexOf('rgba(0,0,0,0.55)')).toBeLessThan(styles.indexOf(OVERLAY_COLORS.player))
  })

  it('moves with the camera', () => {
    const { engine, strike, bounds, player } = setup({ size: { width: 30, height: 30 }, spawn: { x: 15, y: 15 } })
    engine.showContacts(true)
    strike()
    const before = bounds('area')!
    engine['camera'].follow(player.centerX + 5, player.centerY, 480, 480)
    expect(bounds('area')).toEqual([before[0] - 5, before[1], before[2] - 5, before[3]])
  })

  it('disappears after a game over', () => {
    const { engine, strike, bounds } = setup()
    engine.showContacts(true)
    strike()
    engine['handleGameOver']()
    expect(bounds('area')).toBeNull()
    expect(bounds('player')).not.toBeNull()
  })
})

it('is cut off at the HUD', () => {
  const { engine } = setup()
  engine.showContacts(true)
  const ctx = engine['ctx']
  const calls: string[] = []
  for (const name of ['translate', 'rect', 'clip'] as const) vi.spyOn(ctx, name).mockImplementation((...args: unknown[]) => { calls.push(`${name} ${args.join(',')}`.trim()) })
  engine['renderOverlay']()
  expect(calls).toEqual([`translate 0,${HUD}`, 'rect 0,0,160,128', 'clip'])
})

it('is hidden during a change of the map, and starts there without old results', async () => {
  const east = groupMap(2, 1, 0)
  const map = groupMap(1, 0, 0)
  const game = createEngine({ map, maps: [map, east], spawn: { x: map.width - 1, y: 3 }, equipment: EQUIPMENT, actions: [SWING], player: { loadout: LOADOUT } })
  game.engine.showContacts(true)
  game.tap('j')
  game.advance(0.24)
  expect(game.engine['overlay']['uses'].size).toBe(1)
  game.press('d')
  game.advance(0.04)
  await game.settle()
  const draw = vi.spyOn(game.engine['overlay'], 'draw')
  game.engine['render']()
  expect(game.engine['activeTransition']).not.toBeNull()
  expect(draw).not.toHaveBeenCalled()
  expect(game.engine['overlay']['uses'].size).toBe(0)
})

it('does not change the game', () => {
  const play = (isOn: boolean) => {
    const { engine, strike, advance, state, player } = setup({ objects: [['dummy', 4, 4], ['rock', 5, 3]] })
    engine.showContacts(isOn)
    const log: unknown[] = []
    for (let round = 0; round < 3; round++) {
      strike()
      engine['render']()
      advance(0.3)
      log.push(structuredClone([engine['map'].objects, state.health, player.pixelX, player.pixelY, engine['actions'].isRunning]))
    }
    return log
  }
  expect(play(true)).toEqual(play(false))
})
