// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { ProjectSounds, SoundCue } from '../../../model/soundCues'
import type { SpriteAction } from '../../../model/spriteActions'
import type { AttackAction, EnemyAttack, EnemySenses, PlacedEnemy, TileCell } from '../../../model/types'
import type { EnemyKind } from '../EnemyEntity'
import { createEngine, TILE } from './harness/createEngine'
import { enemy, kind, sprite } from './harness/enemies'

const step = (id: string, duration = 100) => ({ id, duration, body: null, held: null })
const area = { x: TILE, y: 0, width: 2 * TILE, height: TILE }
/** Reaches two cells to the right, in both steps. */
const SWING: SpriteAction = { id: 'swing', name: 'Swing', sequences: { right: { steps: [step('r1'), step('r2')] } } }
const OWN: ProjectSounds = { swing: 'custom:whoosh' }
const EQUIPMENT = {
  revision: 1, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: 'slash' }],
  actionSets: [{ id: 'slash', name: 'Slash', sounds: OWN, behavior: { type: 'directional_contact' as const, contactTag: 'blade', damage: 1, contactAreas: { r1: area, r2: area } } }],
}
const LOADOUT = { actionBindings: [{ actionSetId: 'slash', spriteActionId: 'swing' }], ownedItemIds: ['sword'], startingSlots: ['sword', null] as [string, null] }

const BITE: SpriteAction = { id: 'bite', name: 'Bite', sequences: { left: { steps: [step('l1', 200)] } } }
const bite: AttackAction = { type: 'action', spriteActionId: 'bite', damage: 1, contactAreas: { l1: { x: -TILE, y: 0, width: TILE, height: TILE } } }
const attack = (...sequence: EnemyAttack['sequence']): EnemyAttack => ({ id: 'a', name: 'Bite', range: 1, cooldown: 60_000, sequence })
const SENSES: EnemySenses = { range: 4, giveUpRange: 6, needsClearView: false, reaction: 'turn', followSpeed: 1 }

const crate = makeObjectType('crate', 'crate', 0)
const TYPES = [{ ...crate, config: { ...crate.config, defaultSolid: true } }, { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' as const }]

type Options = { enemies?: PlacedEnemy[]; changes?: Partial<EnemyKind>; objects?: Array<[type: string, x: number, y: number]>; walls?: Array<[number, number]>; halfHearts?: number }

/** The player stands at 2,2 and looks to the right. */
function setup({ enemies = [], changes = {}, objects = [], walls = [], halfHearts }: Options = {}) {
  const heard: SoundCue[] = []
  const own: Array<ProjectSounds | null | undefined> = []
  const collision: TileCell[] = walls.map(([x, y]) => ({ x, y, tilesetId: null, tileIndex: 0 }))
  const game = createEngine({
    map: makeMap(1, 'Test', { width: 10, height: 6, enemies, objects: objects.map(([type, x, y]) => makeObject(`${type}-${x}-${y}`, type, x, y)) }, { collision }),
    spawn: { x: 2, y: 2 }, objectTypes: TYPES, equipment: EQUIPMENT, actions: [SWING], player: { loadout: LOADOUT },
    enemyKinds: new Map([['slime', kind({ type: 'stand' }, { sprite: { ...sprite, actions: [BITE] }, ...changes })]]),
    api: { onOutcome: () => {}, sounds: { play: (cue, sounds) => { heard.push(cue); own.push(sounds) }, changeFights: () => {}, run: () => {}, finish: () => {}, reset: () => {} } },
  })
  game.player.direction = 'right'
  if (halfHearts) game.state.health.currentHalfHearts = halfHearts
  return { ...game, heard, own, strike: () => { game.tap('j'); game.advance(0.3) } }
}

describe('TESS-483: the attack of the player', () => {
  it('sounds once per swing, also with several contact steps and while the key is pressed again', () => {
    const game = setup()
    game.tap('j')
    game.advance(0.1)
    game.tap('j')
    game.advance(0.3)
    expect(game.heard).toEqual(['swing'])
    expect(game.own).toEqual([OWN])
    game.strike()
    expect(game.heard).toEqual(['swing', 'swing'])
  })

  it('has one other sound at a wall or a solid object', () => {
    for (const options of [{ walls: [[3, 2]] as Array<[number, number]> }, { objects: [['crate', 3, 2]] as Array<[string, number, number]> }]) {
      const game = setup(options)
      game.strike()
      expect(game.heard).toEqual(['swing', 'wallStrike'])
      expect(game.own).toEqual([OWN, OWN])
    }
  })

  it('has no sound of a wall behind an enemy that it hurts', () => {
    const game = setup({ enemies: [enemy('slime', 3, 2)], walls: [[4, 2]] })
    game.strike()
    expect(game.heard).toEqual(['swing', 'enemyDefeat'])
  })

  it('is blocked once by an immune enemy', () => {
    const game = setup({ enemies: [enemy('slime', 3, 2)], changes: { immuneTags: ['blade'] } })
    game.strike()
    expect(game.heard).toEqual(['swing', 'block'])
  })

  it('hurts an enemy first and defeats it with the last strike, never both', () => {
    const sounds: ProjectSounds = { enemyHurt: 'custom:squeak' }
    const game = setup({ enemies: [enemy('slime', 3, 2)], changes: { hitPoints: 2, sounds } })
    game.strike()
    expect(game.heard).toEqual(['swing', 'enemyHurt'])
    expect(game.own.at(-1)).toBe(sounds)
    game.strike()
    expect(game.heard).toEqual(['swing', 'enemyHurt', 'swing', 'enemyDefeat'])
  })

  it('sounds for each enemy that it defeats', () => {
    const game = setup({ enemies: [enemy('slime', 3, 2), enemy('slime', 4, 2)] })
    game.strike()
    expect(game.heard).toEqual(['swing', 'enemyDefeat', 'enemyDefeat'])
  })
})

describe('TESS-483: damage to the player', () => {
  it('sounds for each action of an attack and for the damage, but not while the player is invincible', () => {
    const game = setup({ enemies: [enemy('slime', 3, 2)], changes: { senses: SENSES, attacks: [attack({ type: 'pause', duration: 100 }, bite, { type: 'pause', duration: 100 }, bite)] } })
    game.advance(0.08)
    expect(game.heard).toEqual([])
    game.advance(0.6)
    expect(game.heard).toEqual(['enemyAttack', 'playerHurt', 'enemyAttack'])
  })

  it('sounds once for a hazard until the player is hurt again', () => {
    const game = setup({ objects: [['spikes', 2, 2]] })
    game.advance(0.3)
    expect(game.heard).toEqual(['playerHurt'])
  })

  it('has no sound of a wound if the player dies', () => {
    const game = setup({ enemies: [enemy('slime', 3, 2)], changes: { senses: SENSES, attacks: [attack(bite)] }, halfHearts: 1 })
    game.advance(0.6)
    expect(game.heard).toEqual(['enemyAttack'])
  })
})
