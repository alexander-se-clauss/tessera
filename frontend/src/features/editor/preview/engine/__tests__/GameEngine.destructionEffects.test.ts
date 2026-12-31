// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { ContactReactions } from '../../../model/contactReactions'
import { NO_DROPS } from '../../../model/drops'
import type { ObjectInstanceProperties, ObjectType } from '../../../model/types'
import type { GameEngineApi } from '../types'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { sprite, SWORD } from './harness/enemies'

const PUFF = { spriteId: 7, stateId: 'state-puff', offsetX: 0, offsetY: 0 }
/** With a base frame of 32×24 px. The effect takes 0.4 s. */
const effectSprites = new Map([[7, {
  sprite: { ...sprite, baseFrameWidth: 32, baseFrameHeight: 24, states: [makeState('puff', [makeFrame(0, 0, { duration: 400 })])] },
  image: { name: 'puff' } as unknown as HTMLCanvasElement,
}]])

type Options = { remains?: 'solid' | 'passable' | null; reactions?: Partial<ContactReactions>; span?: { x: number; y: number } }

function bush(id: string, { remains = null, reactions = {}, span = { x: 1, y: 1 } }: Options = {}): ObjectType {
  const type = makeObjectType(id, id, 0)
  const state = (name: string, collision: 'solid' | 'passable') => ({ id: name, name, sprite: { tileIndex: 0 }, collision })
  return { ...type, config: {
    ...type.config, visual: { tileIndex: 0, spanX: span.x, spanY: span.y }, isStateful: true, stateDefs: [state('whole', 'solid'), state('cut', remains ?? 'solid')],
    contactReactions: { destructible: true, hitPoints: 1, defeatStateId: remains && 'cut', responses: [{ contactTag: 'blade', type: 'damage' }], destructionEffect: PUFF, ...reactions },
  } }
}

function setup(objects: Array<[type: ObjectType, x: number, y: number, properties?: Partial<ObjectInstanceProperties>]>, api: Partial<GameEngineApi> = {}) {
  const placed = objects.map(([type, x, y, properties]) => {
    const object = makeObject(`${type.id}-${x}-${y}`, type.id, x, y)
    return { ...object, properties: { ...object.properties, ...properties } }
  })
  const maps = [groupMap(1, 0, 0, { objects: placed }), groupMap(2, 1, 0)]
  const game = createEngine({ map: maps[0], maps, objectTypes: [...new Set(objects.map(([type]) => type))], ...SWORD, spawn: { x: 0, y: 3 }, random: () => 0, effectSprites, api })
  return {
    ...game,
    play: vi.spyOn(game.engine['effects'], 'play'),
    effects: () => game.drawn().filter(({ name }) => name === 'puff').map(({ x, y }) => [x, y]),
    /** Strikes to the right from the cell. */
    strikeFrom(x: number, y: number) {
      game.player.setPosition(x * TILE, y * TILE)
      game.player.direction = 'right'
      game.tap('j')
      game.advance(0.12)
    },
  }
}

describe('TESS-524', () => {
  it.each([['nothing', null], ['a passable state', 'passable'], ['a solid state', 'solid']] as const)('shows the effect once in the middle of what was destroyed, which leaves %s', (_name, remains) => {
    const game = setup([[bush('bush', { remains }), 2, 1]])
    game.strikeFrom(1, 1)
    expect(game.effects()).toEqual([[2 * TILE - 8, TILE - 4]])
    game.strikeFrom(1, 1)
    game.advance(0.5)
    expect(game.effects()).toEqual([])
    expect(game.play).toHaveBeenCalledTimes(1)
  })

  it('uses all cells of a larger object, and the own offset of each tile', () => {
    const large = bush('large', { span: { x: 2, y: 2 } })
    const moved = bush('moved', { reactions: { destructionEffect: { ...PUFF, offsetX: 5, offsetY: -6 } } })
    const game = setup([[large, 2, 0], [moved, 2, 3]])
    game.strikeFrom(1, 1)
    game.strikeFrom(1, 3)
    expect(game.effects()).toEqual([[2 * TILE, 4], [2 * TILE - 8 + 5, 3 * TILE - 4 - 6]])
  })

  it('is shown at once with a response that destroys, but not for damage that leaves hit points', () => {
    const instant = bush('instant', { reactions: { hitPoints: 9, responses: [{ contactTag: 'blade', type: 'destroy' }] } })
    const game = setup([[instant, 2, 0], [bush('tough', { reactions: { hitPoints: 2 } }), 2, 2]])
    game.strikeFrom(1, 0)
    expect(game.play).toHaveBeenCalledTimes(1)
    game.strikeFrom(1, 2)
    expect(game.play).toHaveBeenCalledTimes(1)
    game.strikeFrom(1, 2)
    expect(game.play).toHaveBeenCalledTimes(2)
  })

  it('is shown for a switch to the outcome only after a reset', () => {
    const switching = bush('switching', { remains: 'passable', reactions: { responses: [{ contactTag: 'blade', type: 'switch_state', stateId: 'cut' }] } })
    const game = setup([[switching, 2, 1]])
    game.strikeFrom(1, 1)
    expect(game.find('switching-2-1').properties.currentState).toBe('cut')
    expect(game.play).not.toHaveBeenCalled()
  })

  it('is shown again only after the object was reset', () => {
    const type = bush('bush', { remains: 'passable' })
    const game = setup([[type, 2, 0, { resetOverride: 'on_respawn' }], [type, 2, 2, { resetOverride: 'never' }]])
    const strikeBoth = () => { for (const y of [0, 2]) game.strikeFrom(1, y) }
    strikeBoth()
    strikeBoth()
    expect(game.play).toHaveBeenCalledTimes(2)
    // Something else has brought it back.
    game.find('bush-2-0').properties.currentState = 'whole'
    strikeBoth()
    expect(game.play).toHaveBeenCalledTimes(2)
    game.engine['handleGameOver']()
    strikeBoth()
    expect(game.play).toHaveBeenCalledTimes(3)
  })

  it.each<[string, ContactReactions['destructionEffect']]>([
    ['no effect', undefined], ['a removed effect', null], ['a missing sprite', { ...PUFF, spriteId: 99 }], ['a missing state', { ...PUFF, stateId: 'gone' }],
  ])('%s changes nothing else', (_name, destructionEffect) => {
    const run = (effect: ContactReactions['destructionEffect']) => {
      const calls: unknown[] = []
      const type = bush('bush', { reactions: { destructionEffect: effect } })
      const game = setup([[{ ...type, config: { ...type.config, drops: { ...NO_DROPS, heart: 100 } } }, 2, 1, { emitter: { triggerId: 'gate', condition: 'on_state_change' } }]], {
        sounds: { play: (cue: string) => calls.push(cue) } as unknown as GameEngineApi['sounds'],
        onObjectDestroyed: ({ object, position }) => calls.push([object.id, position]),
      })
      game.strikeFrom(1, 1)
      return { calls, isSolid: game.engine['objectCollision'].isSolid(2, 1), objects: game.engine['map'].objects, loot: game.engine['loot'].all, count: game.effects().length }
    }
    const [plain, expected] = [run(destructionEffect), run(PUFF)]
    expect([plain.count, expected.count]).toEqual([0, 1])
    expect({ ...plain, count: 1 }).toEqual(expected)
  })
})

it('TESS-528: one older sprite is still the player and the effect at the same time', () => {
  const states = [makeState('idle', [makeFrame(0, 0)]), makeState('puff', [makeFrame(16, 0, { duration: 400 })])]
  const image = { name: 'puff' } as unknown as HTMLCanvasElement
  const map = groupMap(1, 0, 0, { objects: [makeObject('bush', 'bush', 2, 1)] })
  const game = createEngine({
    map, objectTypes: [bush('bush', { reactions: { destructionEffect: { ...PUFF, spriteId: 1 } } })], ...SWORD, states,
    spawn: { x: 1, y: 1 }, effectSprites: new Map([[1, { sprite: { ...sprite, id: '1', states }, image }]]),
  })
  game.player.direction = 'right'
  game.tap('j')
  game.advance(0.12)
  const drawn = game.drawn().map(({ name }) => name)
  expect([drawn.filter((name) => name === 'puff').length, drawn.includes('player')]).toEqual([1, true])
})
