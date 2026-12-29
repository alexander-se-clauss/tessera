// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeEvent, makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { ProjectSounds, SoundCue } from '../../../model/soundCues'
import type { MapEvent, MapObject, ObjectInstanceProperties, ObjectStateTransition, ObjectType, TileCell } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const base = makeObjectType('any', 'any', 0)

/** Goes from "a" to "b", and to "c" if there is one. */
function type(id: string, collisions: Array<'solid' | 'passable'>, { condition = 'on_interact', requirement, transition, ...config }: {
  condition?: 'on_interact' | 'on_touched' | 'on_trigger'; requirement?: { item: string; consume: boolean }; transition?: Partial<ObjectStateTransition>
} & Partial<ObjectType['config']> = {}): ObjectType {
  const states = collisions.map((collision, index) => ({ id: 'abc'[index], name: 'abc'[index], sprite: { tileIndex: 0 }, collision }))
  const transitions = states.slice(1).map((state, index) => ({ id: state.id, fromStateId: states[index].id, toStateId: state.id, condition, requirement, ...(index === 0 && transition) }))
  return { ...base, id, name: id, config: { ...base.config, isStateful: true, stateDefs: states, stateTransitions: withRules(transitions), ...config } }
}

const place = (typeId: string, properties: Partial<ObjectInstanceProperties> = {}, x = 2, y = 1): MapObject => {
  const object = makeObject(`${typeId}-${x}-${y}`, typeId, x, y)
  return { ...object, properties: { ...object.properties, ...properties } }
}

const crate = { ...base, id: 'crate', config: { ...base.config, defaultSolid: true } }

/** The player stands at 1,1 and looks to the right. A second map has the ID 2. */
function setup({ types = [], objects = [], events = [], walls = [], cues }: {
  types?: ObjectType[]; objects?: MapObject[]; events?: MapEvent[]; walls?: Array<[number, number]>; cues?: SoundCue[]
} = {}) {
  const heard: SoundCue[] = []
  const own: Array<ProjectSounds | null | undefined> = []
  const collision: TileCell[] = walls.map(([x, y]) => ({ x, y, tilesetId: null, tileIndex: 0 }))
  const map = groupMap(1, 0, 0, { objects }, { collision })
  const game = createEngine({
    map, maps: [map, groupMap(2, 3, 3)], events, spawn: { x: 1, y: 1 }, objectTypes: [crate, ...types],
    api: {
      sounds: {
        play: (cue, sounds) => { if (cue !== 'footstep' || cues?.includes('footstep')) { heard.push(cue); own.push(sounds) } },
        changeFights: () => {}, run: () => {}, finish: () => {}, reset: () => {},
      },
    },
  })
  game.player.direction = 'right'
  return {
    ...game, heard, own,
    hold: (key: string, seconds: number) => { game.press(key); game.advance(seconds); game.release(key); game.advance(0.05) },
    act: () => { game.tap('k'); game.advance(0.02) },
  }
}

describe('TESS-485: walking', () => {
  it('has one footstep per tile that was really walked', () => {
    const { heard, hold, player } = setup({ cues: ['footstep'] })
    hold('d', 0.9)
    const tiles = Math.floor(player.walkingArea.x / TILE - 1 + 1e-6)
    expect(tiles).toBeGreaterThan(1)
    expect(heard).toEqual(Array(tiles).fill('footstep'))
  })

  it('bumps once while the key is held against a wall, without footsteps', () => {
    const { heard, hold } = setup({ walls: [[2, 1]], cues: ['footstep'] })
    hold('d', 2)
    expect(heard).toEqual(['bump'])
  })

  it('bumps again after the player has let go, turned or come back', () => {
    const { heard, hold, press, advance, release } = setup({ walls: [[2, 1], [1, 0]] })
    hold('d', 0.3)
    hold('d', 0.3)
    expect(heard).toEqual(['bump', 'bump'])
    press('w')
    advance(0.3)
    release('w')
    expect(heard).toHaveLength(3)
    hold('a', 0.2)
    expect(heard).toHaveLength(3)
    hold('d', 1)
    expect(heard).toHaveLength(4)
  })

  it('stays quiet when the menu interrupts the contact', () => {
    const { heard, press, tap, advance } = setup({ walls: [[2, 1]] })
    press('d')
    advance(0.3)
    tap('Backspace')
    advance(0.5)
    tap('Backspace')
    advance(0.3)
    expect(heard).toEqual(['bump', 'menuOpen', 'menuClose'])
  })

  it('does not bump against an object that it has just pushed', () => {
    const { heard, hold } = setup({ objects: [place('crate', { movement: { pattern: 'push_once' } })] })
    hold('d', 1)
    expect(heard).toEqual(['push'])
  })
})

describe('TESS-485: objects', () => {
  it.each<[string, SoundCue, ObjectType, Partial<ObjectInstanceProperties>]>([
    ['a door', 'door', type('t', ['solid', 'passable']), {}],
    ['a lever', 'switch', type('t', ['solid', 'solid']), {}],
    ['a chest', 'chest', type('t', ['solid', 'solid']), { interaction: { type: 'collect', lootType: 'map' } }],
    ['an object that only sends a trigger', 'switch', crate, { interaction: { type: 'trigger', triggerId: 'go' } }],
  ])('%s plays "%s" once', (_name, cue, objectType, properties) => {
    const { act, advance, heard } = setup({ types: [objectType], objects: [place(objectType.id, properties)] })
    act()
    advance(1)
    expect(heard.filter((sound) => sound !== 'treasure')).toEqual([cue])
  })

  it('a locked door answers each touch once instead of a bump, and a key opens it with one sound', () => {
    const door = type('door', ['solid', 'solid', 'passable'], { condition: 'on_touched', requirement: { item: 'small_key', consume: true } })
    const { heard, hold, player, state } = setup({ types: [door], objects: [place('door')] })
    hold('d', 1)
    expect(heard).toEqual(['locked'])
    player.setPosition(0, TILE)
    hold('d', 1)
    expect(heard).toEqual(['locked', 'locked'])
    player.setPosition(0, TILE)
    state.addSmallKey(1)
    hold('d', 1)
    expect(heard).toEqual(['locked', 'locked', 'unlock'])
  })

  it('a transition can have an own sound or none, also when it needs a key', () => {
    const own = (sound: string) => type('t', ['solid', 'passable'], { requirement: { item: 'small_key', consume: true }, transition: { sound: sound as never } })
    for (const sound of ['custom:creak', 'off']) {
      const game = setup({ types: [own(sound)], objects: [place('t')] })
      game.state.addSmallKey(1)
      game.act()
      expect([game.heard, game.own]).toEqual([['door'], [{ door: sound }]])
      game.engine.stop()
    }
  })

  it('several doors that a switch opens at once are heard once', () => {
    const door = type('door', ['solid', 'passable'], { condition: 'on_trigger' })
    const doors = [4, 5].map((x) => place('door', { listener: { triggerId: 'go' } }, x, 3))
    const { act, heard } = setup({ types: [door], objects: [place('crate', { interaction: { type: 'trigger', triggerId: 'go' } }), ...doors] })
    act()
    expect(heard).toEqual(['switch', 'door'])
  })
})

describe('TESS-485: warps and checkpoints', () => {
  const warp = (x: number) => makeEvent(1, x, 1, { type: 'warp', properties: { activation: 'on_enter', destination: { mapId: 2, x: 2, y: 2 } } })

  it('a warp sounds once, and not again on arrival', async () => {
    const { advance, heard, mapId, player, settle } = setup({ events: [warp(2)] })
    player.setPosition(2 * TILE, TILE)
    advance(0.02)
    await settle()
    advance(1)
    expect(mapId()).toBe(2)
    expect(heard).toEqual(['warp'])
  })

  it('a checkpoint sounds once while the player stays there', () => {
    const { advance, heard, player } = setup({ events: [makeEvent(1, 2, 1, { type: 'checkpoint', properties: { activation: 'on_enter' } })] })
    player.setPosition(2 * TILE, TILE)
    advance(1)
    expect(heard).toEqual(['checkpoint'])
  })
})
