// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeEvent } from '../../../__tests__/harness/fixtures'
import type { SoundChoice } from '../../../model/soundCues'
import type { EnemySenses, MapEvent, PlacedEnemy } from '../../../model/types'
import { GameSoundtrack } from '../../audio/GameSoundtrack'
import type { EnemyKind } from '../EnemyEntity'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind, SWORD } from './harness/enemies'

const SENSES: EnemySenses = { range: 3, giveUpRange: 4, needsClearView: false, reaction: 'turn', followSpeed: 1 }
const music = (clip: string) => ({ sound: { action: 'music', clip: `custom:${clip}` } })
const onTrigger = (triggerId: string) => ({ activation: 'on_trigger', listener: { triggerId } })

type Options = { fightMusic?: SoundChoice; enemies?: PlacedEnemy[]; changes?: Partial<EnemyKind>; events?: Array<[x: number, y: number, properties: Record<string, unknown>]>; onOutcome?: () => void }

/** The map 1 with its song "area-1" and, to the right, the map 2. The player is far away from all enemies. */
function setup({ fightMusic, enemies = [], changes = {}, events = [], onOutcome }: Options) {
  const size = { width: 20, height: 10 }
  const maps = [groupMap(1, 0, 0, { ...size, enemies }), groupMap(2, 1, 0, size)]
  const heard: Array<string | null> = []
  const effects: string[] = []
  const soundtrack = new GameSoundtrack({
    sounds: { battleMusic: 'custom:battle', bossMusic: 'custom:boss' },
    audio: { playMusic: (song) => { if (song !== heard.at(-1)) heard.push(song) }, playEffect: (clip) => { effects.push(clip) }, stopEffects: () => {} },
  })
  soundtrack.enterMap('custom:area-1', fightMusic)
  const placed: MapEvent[] = events.map(([x, y, properties], index) => makeEvent(index + 1, x, y, { mapId: 1, type: properties.destination ? 'warp' : 'sound', properties }))
  const game = createEngine({
    map: maps[0], maps, events: placed, ...SWORD, spawn: { x: 10, y: 9 },
    enemyKinds: new Map([['slime', kind({ type: 'stand' }, { senses: SENSES, ...changes })]]),
    api: { sounds: soundtrack, onMapChange: ({ id }) => soundtrack.enterMap(`custom:area-${id}`, id === 1 ? fightMusic : null), ...(onOutcome && { onOutcome }) },
  })
  return {
    ...game, heard, effects,
    song: () => heard.at(-1),
    fire: (id: string) => game.engine['fireTrigger'](id),
    go: (x: number, y: number) => {
      game.player.setPosition(x * TILE, y * TILE)
      game.advance(0.04)
    },
    strike: () => {
      game.player.direction = 'right'
      game.tap('j')
      game.advance(0.3)
    },
  }
}

it('TESS-482: a fight starts when an enemy notices the player and ends when it gives up', () => {
  const game = setup({ enemies: [enemy('slime', 2, 2)] })
  game.advance(1)
  expect(game.song()).toBe('custom:area-1')
  game.go(4, 2)
  expect(game.song()).toBe('custom:battle')
  game.go(10, 9)
  expect(game.heard).toEqual(['custom:area-1', 'custom:battle', 'custom:area-1'])
})

it('TESS-482: with several enemies, only the defeat of the last one ends the music', () => {
  const game = setup({ enemies: [enemy('slime', 5, 2), enemy('slime', 5, 4)] })
  game.go(4, 2)
  game.strike()
  expect(game.engine['livingEnemies']).toHaveLength(1)
  expect(game.song()).toBe('custom:battle')
  game.go(4, 4)
  game.strike()
  expect(game.engine['livingEnemies']).toHaveLength(0)
  expect(game.heard).toEqual(['custom:area-1', 'custom:battle', 'custom:area-1'])
})

it('TESS-482: a boss interrupts the fight with another enemy', () => {
  const game = setup({ enemies: [enemy('slime', 5, 2), { ...enemy('slime', 9, 2), isBoss: true, music: 'custom:dragon' }] })
  for (const x of [3, 6.5, 3]) game.go(x, 2)
  // Since TESS-517, the boss does not have to notice the player.
  expect(game.heard).toEqual(['custom:area-1', 'custom:dragon'])
})

describe('TESS-517: the music of a boss', () => {
  const boss = (x: number, y: number, changes: Partial<PlacedEnemy> = {}): PlacedEnemy => ({ ...enemy('slime', x, y), isBoss: true, ...changes })
  const WARP: [number, number, Record<string, unknown>] = [4, 9, { activation: 'on_enter', destination: { mapId: 2, x: 5, y: 5 } }]

  it('starts far away from the boss and goes on when the boss gives up', () => {
    const game = setup({ enemies: [boss(2, 2)] })
    game.advance(0.04)
    expect(game.song()).toBe('custom:boss')
    game.go(4, 2)
    game.go(10, 9)
    game.advance(6)
    expect(game.heard).toEqual(['custom:area-1', 'custom:boss'])
  })

  it('ends with the defeat of the last boss, before the fight of another enemy', () => {
    const game = setup({ enemies: [boss(5, 2), boss(5, 4), enemy('slime', 7, 4)] })
    game.go(4, 2)
    game.strike()
    expect(game.song()).toBe('custom:boss')
    game.go(4, 4)
    game.strike()
    expect(game.heard).toEqual(['custom:area-1', 'custom:boss', 'custom:battle'])
  })

  it('starts with each arrival, but not for a boss that stays defeated', async () => {
    const game = setup({ enemies: [boss(5, 2, { returns: 'never' })], events: [WARP] })
    game.go(4, 9)
    await game.settle()
    game.advance(1)
    expect(game.song()).toBe('custom:area-2')
    await game.engine['warp']({ mapId: 1, x: 10, y: 9 })
    game.advance(1)
    expect(game.song()).toBe('custom:boss')
    game.go(4, 2)
    game.strike()
    expect(game.song()).toBe('custom:area-1')
    game.go(4, 9)
    await game.settle()
    game.advance(1)
    await game.engine['warp']({ mapId: 1, x: 10, y: 9 })
    game.advance(1)
    expect(game.heard.slice(-2)).toEqual(['custom:area-2', 'custom:area-1'])
  })

  it('starts again after a respawn', () => {
    const game = setup({ enemies: [boss(2, 2)], onOutcome: () => {} })
    game.advance(0.04)
    game.engine.finishRun({ kind: 'death' })
    expect(game.song()).toBeNull()
    game.engine.respawn()
    game.advance(0.04)
    expect(game.song()).toBe('custom:boss')
  })

  it('leaves the room music alone if the boss keeps it', () => {
    const game = setup({ enemies: [boss(5, 2, { music: 'off' })] })
    game.go(4, 2)
    expect(game.heard).toEqual(['custom:area-1'])
  })
})

it('TESS-482: damage starts a fight with an enemy that has no senses, for a while', () => {
  const game = setup({ enemies: [enemy('slime', 5, 2)], changes: { senses: null, hitPoints: 9 } })
  game.go(4, 2)
  expect(game.song()).toBe('custom:area-1')
  game.strike()
  expect(game.song()).toBe('custom:battle')
  game.advance(4)
  expect(game.song()).toBe('custom:battle')
  game.advance(2)
  expect(game.song()).toBe('custom:area-1')
})

it('TESS-482: a sound event can be triggered again and again, and restores the music of the fight', () => {
  const game = setup({ enemies: [enemy('slime', 2, 2)], events: [
    [0, 9, { ...onTrigger('ritual'), ...music('ritual') }],
    [1, 9, { ...onTrigger('end'), sound: { action: 'restore' } }],
    [2, 9, { ...onTrigger('bell'), oneTime: true, sound: { action: 'effect', clip: 'custom:bell' } }],
  ] })
  game.fire('ritual')
  game.fire('ritual')
  game.go(4, 2)
  expect(game.heard).toEqual(['custom:area-1', 'custom:ritual'])
  game.fire('end')
  game.fire('end')
  expect(game.song()).toBe('custom:battle')
  game.fire('ritual')
  expect(game.song()).toBe('custom:ritual')
  game.fire('bell')
  game.fire('bell')
  expect(game.effects).toEqual(['custom:bell'])
})

it('TESS-482: a warp out of the fight ends its music and the scripted one', async () => {
  const game = setup({ enemies: [enemy('slime', 2, 2)], events: [
    [3, 2, { activation: 'on_enter', ...music('ritual') }],
    [4, 2, { activation: 'on_enter', destination: { mapId: 2, x: 5, y: 5 } }],
  ] })
  game.go(3, 2)
  expect(game.song()).toBe('custom:ritual')
  game.go(4, 2)
  await game.settle()
  game.advance(1)
  expect(game.mapId()).toBe(2)
  expect(game.heard).toEqual(['custom:area-1', 'custom:ritual', 'custom:area-2'])
})

it('TESS-482: the end of a run and a respawn end the fight and the scripted music', () => {
  const game = setup({ enemies: [enemy('slime', 2, 2)], events: [[0, 9, { ...onTrigger('ritual'), ...music('ritual') }]], onOutcome: () => {} })
  game.go(4, 2)
  game.fire('ritual')
  game.engine.finishRun({ kind: 'death' })
  // Since TESS-487, an ending has no music.
  expect(game.song()).toBeNull()
  game.engine.respawn()
  game.advance(0.5)
  expect(game.song()).toBe('custom:area-1')
  game.go(4, 2)
  expect(game.song()).toBe('custom:battle')
})

it('TESS-509: a fight that keeps the room music never touches it', () => {
  const game = setup({ fightMusic: 'off', enemies: [enemy('slime', 5, 2), enemy('slime', 5, 4)] })
  for (const y of [2, 4]) {
    game.go(4, y)
    game.strike()
  }
  expect(game.engine['livingEnemies']).toHaveLength(0)
  expect(game.heard).toEqual(['custom:area-1'])
})

describe('TESS-509: a sound event for the defeat of all enemies', () => {
  const CALM: [number, number, Record<string, unknown>] = [0, 0, { activation: 'on_all_defeated', ...music('calm') }]
  const DOOR: [number, number, Record<string, unknown>] = [1, 0, { ...onTrigger('door'), sound: { action: 'effect', clip: 'custom:door' } }]

  it('waits for the last enemy, with and without a trigger ID, and leaves the triggers alone', () => {
    const game = setup({ enemies: [{ ...enemy('slime', 5, 2), triggerId: 'door' }, enemy('slime', 5, 4), { ...enemy('slime', 5, 6), triggerId: 'other' }], events: [CALM, DOOR] })
    game.go(4, 2)
    game.strike()
    expect(game.effects).toEqual(['custom:door'])
    game.go(4, 4)
    game.strike()
    expect(game.song()).not.toBe('custom:calm')
    game.go(4, 6)
    game.strike()
    expect(game.song()).toBe('custom:calm')
    game.advance(6)
    expect(game.heard.filter((song) => song === 'custom:calm')).toHaveLength(1)
    expect(game.effects).toEqual(['custom:door'])
  })

  it('ends with the map, and plays again only after another victory', async () => {
    const game = setup({ enemies: [enemy('slime', 5, 2)], events: [CALM, [4, 9, { activation: 'on_enter', destination: { mapId: 2, x: 5, y: 5 } }]] })
    game.go(4, 2)
    game.strike()
    expect(game.song()).toBe('custom:calm')
    game.go(4, 9)
    await game.settle()
    game.advance(1)
    expect(game.song()).toBe('custom:area-2')
    await game.engine['warp']({ mapId: 1, x: 10, y: 9 })
    game.advance(1)
    expect(game.song()).toBe('custom:area-1')
    game.go(4, 2)
    game.strike()
    expect(game.song()).toBe('custom:calm')
  })

  it('ends with a respawn, also if the enemies stay defeated', () => {
    const game = setup({ enemies: [{ ...enemy('slime', 5, 2), returns: 'never' }], events: [CALM], onOutcome: () => {} })
    game.go(4, 2)
    game.strike()
    expect(game.song()).toBe('custom:calm')
    game.engine.finishRun({ kind: 'death' })
    game.engine.respawn()
    game.advance(0.5)
    expect(game.song()).toBe('custom:area-1')
  })
})
