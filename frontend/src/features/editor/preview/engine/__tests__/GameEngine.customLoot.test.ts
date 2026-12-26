// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeKeyDoorType, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { Equipment } from '../../../model/equipment'
import type { MapObject, ObjectType } from '../../../model/types'
import { createEngine, groupMap } from './harness/createEngine'

type Item = { type: string; id?: string }

const TYPES = [makeObjectType('item', 'item', 0), makeKeyDoorType('door', 'custom', true)]

function loot(id: string, x: number, { type, id: itemId }: Item): MapObject {
  const base = makeObject(id, 'item', x, 0)
  return { ...base, properties: { ...base.properties, interaction: { type: 'collect', lootType: type, itemId } } }
}

/** The player starts at 0,0 and the item is at 1,0. A door is at 3,1, and the next map to the east. */
function setup(item: Item, required: Item, equipment?: Equipment) {
  const [type, door] = TYPES as [ObjectType, ObjectType]
  const locked = makeObject('door', 'door', 3, 1)
  const rules = Object.fromEntries((door.config.stateTransitions ?? []).map(({ id }) => [
    id, { condition: 'on_interact' as const, requirement: { item: required.type, itemId: required.id, consume: true } },
  ]))
  locked.properties.transitionRules = rules
  const maps = [groupMap(1, 0, 0, { objects: [loot('loot', 1, item), locked] }), groupMap(2, 1, 0)]
  const game = createEngine({ map: maps[0], maps, objectTypes: [type, door], equipment })
  return {
    ...game,
    hold: (key: string, seconds: number) => { game.press(key); game.advance(seconds); game.release(key) },
    /** Uses the door from above. */
    useDoor: () => {
      game.player.setCollisionPosition(48, 0)
      game.player.direction = 'down'
      game.tap('k')
      game.advance(0.02)
      return game.find('door').properties.currentState
    },
  }
}

it.each<[string, Item, Item, boolean]>([
  ['a dungeon map', { type: 'map' }, { type: 'map' }, true],
  ['a compass', { type: 'compass' }, { type: 'compass' }, true],
  ['a custom item', { type: 'custom', id: 'gem' }, { type: 'custom', id: 'gem' }, true],
  ['a custom item with another ID', { type: 'custom', id: 'gem' }, { type: 'custom', id: 'rope' }, false],
])('TESS-221: %s is collected, and the door that needs an item opens only if it matches', (_name, item, required, opens) => {
  const { engine, hold, useDoor } = setup(item, required)
  expect(useDoor()).not.toBe('open')
  engine['player'].setCollisionPosition(0, 0)
  hold('d', 0.3)
  expect(engine['map'].objects.map(({ id }) => id)).toEqual(['door'])
  expect(useDoor() === 'open').toBe(opens)
})

it('TESS-221: a collected item is still there after a visit to another map, and cannot be collected again', async () => {
  const { advance, engine, find, hold, mapId, press, release, settle, useDoor } = setup({ type: 'custom', id: 'gem' }, { type: 'custom', id: 'gem' })
  hold('d', 0.3)
  for (const [key, x, target] of [['d', 64, 2], ['a', 0, 1]] as const) {
    engine['player'].setCollisionPosition(x, 32)
    press(key)
    advance(0.02)
    await settle()
    release(key)
    advance(1)
    expect(mapId()).toBe(target)
  }
  expect(find('loot')).toBeUndefined()
  expect(useDoor()).toBe('open')
  expect(engine['playerState'].inventory.customItems.get('gem')).toBe(0)
})

it.each(['custom', 'equipment'])('TESS-422: a project item in a chest saved as "custom" is in the menu, fits a slot and opens the door that needs it as "%s"', (required) => {
  const sword = { id: 'sword', name: 'Iron sword', icon: null, actionSetId: null }
  const { engine, find, tap, advance, useDoor } = setup({ type: 'custom', id: 'sword' }, { type: required, id: 'sword' }, { revision: 1, items: [sword], actionSets: [] })
  // What a chest does when it opens. The workflow test opens one with the key.
  const chest = find('loot')
  engine['lootObject'](chest)
  engine['lootObject'](chest)
  expect(find('loot')).toBeDefined()
  const { items } = engine['menu']
  expect([items.entries.map(({ name }) => name), items.slots.map((item) => item?.name)]).toEqual([['Iron sword'], ['Iron sword', undefined]])
  for (const key of ['Backspace', '2', 'Backspace']) {
    tap(key)
    advance(0.02)
  }
  expect(items.slots.map((item) => item?.name)).toEqual([undefined, 'Iron sword'])
  expect(useDoor()).toBe('open')
  expect(items.entries).toEqual([])
})
