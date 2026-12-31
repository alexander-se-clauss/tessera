// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeEvent, makeKeyDoorType, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { Dialog, DialogNode } from '../../../model/dialog'
import type { ProjectSounds, SoundCue } from '../../../model/soundCues'
import type { MapEvent, MapObject } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const FRAME = 0.02
const GROUP = 1
const OWN: ProjectSounds = { treasure: 'custom:fanfare' }
const SWORD = { itemType: 'equipment', itemId: 'sword', amount: 1 }
const RUPEES = { itemType: 'rupee', amount: 20 }
const HERB = { itemType: 'custom', itemId: 'herb', amount: 1 }

function loot(lootType: string, lootAmount = 1, itemId?: string): MapObject {
  const object = makeObject('loot', 'plain', 2, 1)
  object.properties = { ...object.properties, interaction: { type: 'collect', lootType, lootAmount, itemId } }
  return object
}

/** The player stands at 1,1 and looks at the cell 2,1. The sound for the pages of dialogs is left out. */
function setup({ objects = [], events = [], needs = 'small_key' }: { objects?: MapObject[]; events?: MapEvent[]; needs?: string } = {}) {
  const heard: SoundCue[] = []
  const own: Array<ProjectSounds | null | undefined> = []
  const game = createEngine({
    map: groupMap(1, 0, 0, { objects }), events, spawn: { x: 1, y: 1 },
    objectTypes: [makeObjectType('plain', 'plain', 0), makeKeyDoorType('door', needs, true)],
    equipment: { revision: 1, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: null, sounds: OWN }], actionSets: [] },
    api: { sounds: { play: (cue, sounds) => { if (cue !== 'dialogAdvance') { heard.push(cue); own.push(sounds) } }, changeFights: () => {}, run: () => {}, finish: () => {}, reset: () => {} } },
  })
  game.player.direction = 'right'
  return {
    ...game, heard, own, inventory: game.state.inventory,
    act: () => { game.tap('k'); game.advance(FRAME) },
    walkOver: () => { game.player.setPosition(2 * TILE, TILE); game.advance(0.5) },
  }
}

const talk = (...nodes: DialogNode[]) => {
  const dialog: Dialog = { entryId: nodes[0].id, nodes }
  return setup({ events: [makeEvent(1, 2, 1, { type: 'message', properties: { dialog } })] })
}

describe('TESS-484: things on the ground', () => {
  it.each<[string, number, string | undefined, SoundCue]>([
    ['rupee', 20, undefined, 'rupee'], ['small_key', 1, undefined, 'key'], ['custom', 1, 'herb', 'item'],
    ['equipment', 1, 'sword', 'treasure'], ['heart_container', 1, undefined, 'treasure'], ['boss_key', 1, undefined, 'treasure'], ['map', 1, undefined, 'treasure'],
  ])('%s (%i) sounds once, also while the player stays there', (type, amount, itemId, cue) => {
    const game = setup({ objects: [loot(type, amount, itemId)] })
    game.walkOver()
    game.advance(1)
    expect(game.heard).toEqual([cue])
    expect(game.own).toEqual([itemId === 'sword' ? OWN : undefined])
  })

  it('a heart sounds only if it heals', () => {
    const healthy = setup({ objects: [loot('heart')] })
    healthy.walkOver()
    expect(healthy.heard).toEqual([])
    const hurt = setup({ objects: [loot('heart')] })
    hurt.state.takeDamage(2)
    hurt.walkOver()
    expect(hurt.heard).toEqual(['heart'])
  })

  it('is silent if the player cannot take more or owns it already', () => {
    const rich = setup({ objects: [loot('rupee')] })
    rich.state.addRupees(100_000)
    rich.walkOver()
    expect(rich.heard).toEqual([])
    const armed = setup({ objects: [loot('equipment', 1, 'sword')] })
    armed.inventory.ownedItems.add('sword')
    armed.walkOver()
    expect(armed.heard).toEqual([])
  })
})

it('TESS-484: a chest sounds once, and not again when it is empty', () => {
  const chest = { ...loot('rupee', 50), objectTypeId: 'door' }
  const game = setup({ objects: [chest] })
  game.act()
  expect(game.heard).toEqual(['locked'])
  game.state.addSmallKey(GROUP)
  game.act()
  game.advance(1)
  game.act()
  expect(game.inventory.rupees).toBe(50)
  expect(game.heard).toEqual(['locked', 'unlock', 'rupee'])
})

describe('TESS-484: dialogs', () => {
  it('a gift of several things has the sound of the most important one', () => {
    const game = talk({ id: 'a', text: 'Take this', rewards: [RUPEES, SWORD, HERB] })
    game.act()
    game.act()
    expect(game.heard).toEqual(['treasure'])
    expect(game.own).toEqual([OWN])
  })

  it('a trade sounds only if it succeeds, and like its reward', () => {
    const game = talk(
      { id: 'a', text: 'A sword for 10 rupees?', requests: [{ ...RUPEES, amount: 10, action: 'handover' }], rewards: [SWORD], nextId: 'yes', failureId: 'no' },
      { id: 'yes', text: 'Thanks' }, { id: 'no', text: 'No' },
    )
    const answer = () => { game.act(); game.act(); game.act() }
    answer()
    expect(game.heard).toEqual([])
    game.state.addRupees(10)
    answer()
    expect([game.inventory.rupees, game.heard]).toEqual([0, ['treasure']])
  })

  it.each<[string, DialogNode['requests'], SoundCue[]]>([
    ['paying rupees', [{ ...RUPEES, action: 'handover' }], []],
    ['showing an item', [{ ...SWORD, action: 'check' }], []],
    ['handing over an item', [{ ...SWORD, action: 'handover' }], ['itemUse']],
  ])('%s without a reward', (_name, requests, expected) => {
    const game = talk({ id: 'a', text: 'Please', requests, nextId: 'b' }, { id: 'b', text: 'Thanks' })
    game.state.addRupees(20)
    game.inventory.ownedItems.add('sword')
    game.act()
    game.act()
    expect(game.engine['dialogue'].view).toMatchObject({ lines: ['Thanks'] })
    expect(game.heard).toEqual(expected)
  })
})

describe('TESS-484: using items', () => {
  it.each<[string, SoundCue[]]>([['small_key', ['unlock']], ['custom', ['itemUse']]])('a door that needs "%s" plays %j once', (needs, expected) => {
    const game = setup({ objects: [makeObject('door', 'door', 2, 1)], needs })
    game.act()
    expect(game.heard.splice(0)).toEqual(['locked'])
    game.state.addSmallKey(GROUP)
    game.inventory.customItems.set('custom', 1)
    game.act()
    game.advance(1)
    expect(game.find('door').properties.currentState).toBe('open')
    expect(game.heard).toEqual(expected)
  })

  it.each<[string, SoundCue[]]>([['rupee', []], ['custom', ['itemUse']]])('an event that takes "%s" plays %j', (itemType, expected) => {
    const game = setup({ events: [makeEvent(1, 2, 1, { type: 'trigger', properties: { interaction: { type: 'item', itemType, itemId: itemType === 'custom' ? 'herb' : undefined, triggerId: 'go' } } })] })
    game.act()
    expect(game.heard.splice(0)).toEqual(['locked'])
    game.state.addRupees(1)
    game.inventory.customItems.set('herb', 1)
    game.act()
    expect(game.heard).toEqual(expected)
  })
})
