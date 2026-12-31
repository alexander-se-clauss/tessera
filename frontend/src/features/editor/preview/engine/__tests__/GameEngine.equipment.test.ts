// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeMap, makeObject } from '../../../__tests__/harness/fixtures'
import type { Equipment, Loadout } from '../../../model/equipment'
import { FACINGS, type SpriteAction } from '../../../model/spriteActions'
import { createEngine } from './harness/createEngine'

const EQUIPMENT: Equipment = {
  revision: 1,
  items: ['Sword', 'Hammer', 'Bow'].map((name, index) => ({ id: `i${index + 1}`, name, icon: null, actionSetId: `a${index + 1}` })),
  actionSets: [1, 2, 3].map((number) => ({ id: `a${number}`, name: '', behavior: { type: 'directional_contact', contactTag: 'blade', damage: 1, contactAreas: {} } })),
}
/** One short step without art in every direction. */
const ACTION: SpriteAction = {
  id: 'use', name: '', sequences: Object.fromEntries(FACINGS.map((facing) => [facing, { steps: [{ id: facing, duration: 10, body: null, parts: [] }] }])),
}
const LOADOUT: Loadout = { actionBindings: ['a1', 'a2', 'a3'].map((actionSetId) => ({ actionSetId, spriteActionId: 'use' })), ownedItemIds: ['i1', 'i2', 'i3'], startingSlots: ['i1', 'i2'] }

function setup(options: Parameters<typeof createEngine>[0] = {}) {
  const game = createEngine({ equipment: EQUIPMENT, actions: [ACTION], player: { loadout: LOADOUT }, ...options })
  const usedItem = () => EQUIPMENT.items.find(({ id }) => id === game.engine['actions'].action?.itemId)?.name ?? null
  return {
    ...game,
    usedItem,
    slots: () => game.state.inventory.equipment,
    /** Presses a key and returns the name of the item that it uses. */
    use(key: string) {
      game.tap(key)
      game.advance(0.001)
      const used = usedItem()
      game.advance(0.04)
      return used
    },
    menu(...keys: string[]) {
      for (const key of ['Backspace', ...keys, 'Backspace']) {
        game.tap(key)
        game.advance(0.02)
      }
    },
  }
}

it('uses the slots with J and L, and nothing with K', () => {
  const { use } = setup()
  expect([use('j'), use('l'), use('J'), use('k')]).toEqual(['Sword', 'Hammer', 'Sword', null])
})

it('does nothing in a project without items', () => {
  const { use, slots } = setup({ equipment: undefined, player: {} })
  expect([use('j'), use('l'), ...slots()]).toEqual([null, null, null, null])
})

describe('the menu', () => {
  it('swaps both slots, and the buttons follow at once', () => {
    const { menu, use } = setup()
    menu('2')
    expect([use('j'), use('l')]).toEqual(['Hammer', 'Sword'])
  })

  it('keeps the slots visible after a change of the page and after it was closed', () => {
    const { menu, engine } = setup()
    menu('2', 'e', 'q')
    menu()
    expect(engine['menu'].items.slots.map((item) => item?.name)).toEqual(['Hammer', 'Sword'])
  })

  it('selects with A and D around the end, and assigns with 1 and 2', () => {
    const { menu, use, slots } = setup()
    menu('a', '1')
    expect(slots()).toEqual(['i3', 'i2'])
    menu('d', '2')
    expect(slots()).toEqual(['i3', 'i1'])
    expect(use('l')).toBe('Sword')
  })

  it('clears a slot with the same item', () => {
    const { menu, use } = setup()
    menu('1')
    expect([use('j'), use('l')]).toEqual([null, 'Hammer'])
  })

  it('assigns only while it is open, and uses nothing that was pressed in it', () => {
    const { menu, use, slots, usedItem } = setup()
    use('2')
    expect(slots()).toEqual(['i1', 'i2'])
    menu('j', 'l')
    expect(usedItem()).toBeNull()
  })
})

it('uses no demo item, although it is in a slot of the menu', () => {
  const { menu, use, slots, engine, state } = setup({ equipment: undefined, player: {} })
  menu('1', 'd', '2')
  expect(engine['menu'].items.slots.map((item) => item?.name)).toEqual(['Bow', 'Bomb'])
  expect([use('j'), use('l'), ...slots(), state.inventory.ownedItems.size]).toEqual([null, null, null, null, 0])
})

it('forgets a press while a block slides', () => {
  const { engine, tap, advance, usedItem } = setup()
  engine['activeSlide'] = { object: makeObject('a', 'b', 5, 5), direction: 'right', hasPlayer: false, fromX: 5, fromY: 5, toX: 5, toY: 5, progress: 0, duration: 0.1 }
  tap('j')
  advance(0.12)
  expect(usedItem()).toBeNull()
})

it('forgets a press during a pause', () => {
  const { engine, tap, advance, usedItem } = setup()
  engine.start()
  engine.pause()
  tap('j')
  engine.resume()
  advance(0.02)
  expect(usedItem()).toBeNull()
})

it('stops using an item that was consumed, until it is picked up again', () => {
  const pickup = makeObject('p', 'loot', 5, 5)
  pickup.properties.interaction = { type: 'collect', lootType: 'equipment', itemId: 'i1' } as never
  const { engine, use, state } = setup({ map: makeMap(1, 'Test', { objects: [pickup] }) })
  engine['useItem']({ item: 'equipment', itemId: 'i1', consume: true })
  expect([use('j'), use('l'), state.inventory.ownedItems.has('i3')]).toEqual([null, 'Hammer', true])
  engine['collectObject'](pickup)
  expect(use('j')).toBe('Sword')
})

it.each(['equipment', 'custom'])('TESS-554: a pickup of the type "%s" without an ID gives nothing, but disappears', (lootType) => {
  const pickup = makeObject('p', 'loot', 5, 5)
  pickup.properties.interaction = { type: 'collect', lootType } as never
  const { engine, state } = setup({ map: makeMap(1, 'Test', { objects: [pickup] }) })
  const owned = [...state.inventory.ownedItems]
  engine['collectObject'](pickup)
  expect([[...state.inventory.ownedItems], state.inventory.customItems.size, engine['map'].objects]).toEqual([owned, 0, []])
})

it('starts a new preview with the settings of the project', () => {
  setup().menu('1')
  expect(setup().slots()).toEqual(['i1', 'i2'])
  expect(LOADOUT.startingSlots).toEqual(['i1', 'i2'])
})
