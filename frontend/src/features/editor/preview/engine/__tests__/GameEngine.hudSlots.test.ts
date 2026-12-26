// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { Equipment, Loadout } from '../../../model/equipment'
import { HUD_REGIONS } from '../hud'
import { PIXEL_COLORS } from '../pixelArt'
import { createEngine } from './harness/createEngine'

const EQUIPMENT: Equipment = {
  revision: 1,
  items: ['Axe', 'Bow', 'Cane'].map((name) => ({ id: name.toLowerCase(), name, icon: null, actionSetId: null })),
  actionSets: [],
}
const loadout = (ownedItemIds: string[], startingSlots: Loadout['startingSlots']): Loadout => ({ actionBindings: [], ownedItemIds, startingSlots })
/** The area of the icon in each slot. */
const ICONS = [6, 30].map((x) => ({ x, y: 0, width: 16, height: 16 }))

function setup(start: Loadout, options: Parameters<typeof createEngine>[0] = {}) {
  const game = createEngine({ equipment: EQUIPMENT, player: { loadout: start }, ...options })
  return {
    ...game,
    /** The first letter of the item in each slot, since the items have no icons. */
    shown: () => {
      const { findText, count } = game.hud()
      expect([findText('J', HUD_REGIONS.slots), findText('L', HUD_REGIONS.slots)]).not.toContain(null)
      return ICONS.map((area) => {
        // Empty is only the ends of the right bracket.
        if (count('shade', area) === 4 && count('paper', area) === 252) return null
        return ['A', 'B', 'C'].find((letter) => findText(letter, area)) ?? 'unknown'
      })
    },
    menu: (...keys: string[]) => {
      for (const key of ['Backspace', ...keys, 'Backspace']) {
        game.tap(key)
        game.advance(0.02)
      }
    },
  }
}

describe('TESS-400: the slots in the HUD', () => {
  it.each<[string, Loadout['startingSlots']]>([
    ['both filled', ['axe', 'bow']], ['one empty', ['axe', null]], ['the other one empty', [null, 'bow']], ['both empty', [null, null]],
  ])('show the items of J and L: %s', (_case, slots) => {
    expect(setup(loadout(['axe', 'bow'], slots)).shown()).toEqual(slots.map((id) => id && id[0].toUpperCase()))
  })

  it('have the buttons in the upper left corner, and brackets also without an item', () => {
    const { hud } = setup(loadout([], [null, null]))
    const { findText, at } = hud()
    expect([findText('J', HUD_REGIONS.slots), findText('L', HUD_REGIONS.slots)]).toMatchObject([{ x: 1, y: 1 }, { x: 25, y: 1 }])
    for (const x of [1, 22, 25, 46]) expect(at(x, 12)).toBe(PIXEL_COLORS.shade)
  })

  it('follow a change in the menu, while it is still open', () => {
    const { tap, advance, shown } = setup(loadout(['axe', 'bow', 'cane'], ['axe', 'bow']))
    tap('Backspace')
    advance(0.02)
    tap('2')
    advance(0.02)
    expect(shown()).toEqual(['B', 'A'])
  })

  it('follow a pickup and a lost item', () => {
    const coin = makeObject('loot', 'loot', 1, 0)
    coin.properties.interaction = { type: 'collect', lootType: 'equipment', itemId: 'cane', lootAmount: 1 } as never
    const { engine, find, shown } = setup(loadout(['axe'], ['axe', null]), { map: makeMap(1, 'Test', { objects: [coin] }), objectTypes: [makeObjectType('loot', 'loot', 0)] })
    expect(shown()).toEqual(['A', null])
    engine['collectObject'](find('loot'))
    expect(shown()).toEqual(['A', 'C'])
    engine['useItem']({ item: 'equipment', itemId: 'axe', consume: true })
    expect(shown()).toEqual([null, 'C'])
  })

  it('show no demo items, because the buttons cannot use them', () => {
    const { menu, engine, shown } = setup(loadout([], [null, null]), { equipment: undefined })
    menu('1')
    expect(engine['menu'].items.slots[0]?.name).toBe('Bow')
    expect(shown()).toEqual([null, null])
  })

  it('show the icon of an item within its 16×16 px', () => {
    const { engine, hud } = setup(loadout(['axe', 'bow'], ['axe', 'bow']))
    const icon = { width: 32, height: 16 } as HTMLCanvasElement
    const entry = engine['menu'].items['owned'].entry
    engine['menu'].items['owned'].entry = (id) => ({ ...entry(id), icon })
    expect(hud().images).toEqual([
      expect.objectContaining({ image: icon, x: 6, y: 4, width: 16, height: 8 }),
      expect.objectContaining({ image: icon, x: 30, y: 4, width: 16, height: 8 }),
    ])
  })
})
