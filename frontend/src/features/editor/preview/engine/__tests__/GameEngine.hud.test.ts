// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeGroup, makeKeyDoorType, makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapGroupType, MapObject } from '../../../model/types'
import { HUD_REGIONS } from '../hud'
import { createEngine, groupMap } from './harness/createEngine'

type Game = ReturnType<typeof createEngine>

/** What the HUD shows, read from its pixels. */
function shown(game: Game) {
  const { bounds, findText } = game.hud()
  const icon = ({ x, y, height }: { x: number; y: number; height: number }) => (
    bounds((color, px, py) => (color === '#22203a' && px >= x && px < x + 6 && py >= y && py < y + height)) !== null
  )
  const number = (region: Parameters<typeof findText>[1]) => (
    [...Array(100).keys(), '99+', 9999].map(String).find((text) => findText(text, region)) ?? null
  )
  return {
    keys: icon(HUD_REGIONS.smallKeys) ? number(HUD_REGIONS.smallKeys) : null,
    bossKey: icon(HUD_REGIONS.bossKey),
    rupees: number(HUD_REGIONS.rupees),
  }
}

const pickup = (id: string, x: number, lootType: string, lootAmount = 1): MapObject => {
  const object = makeObject(id, 'loot', x, 0)
  object.properties.interaction = { type: 'collect', lootType, lootAmount } as never
  return object
}
const group = (type: MapGroupType, id = 1) => makeGroup(id, `Group ${id}`, type)

it('shows what was picked up and spent with the next picture', () => {
  const game = createEngine({
    map: groupMap(1, 0, 0, { objects: [pickup('r', 1, 'rupee', 30), pickup('k', 2, 'small_key', 2), pickup('b', 3, 'boss_key')] }),
    objectTypes: [makeObjectType('loot', 'loot', 0)], mapGroups: [group('dungeon')],
  })
  expect(shown(game)).toEqual({ keys: '0', bossKey: false, rupees: '0' })
  for (const id of ['r', 'k', 'b']) game.engine['collectObject'](game.find(id))
  expect(shown(game)).toEqual({ keys: '2', bossKey: true, rupees: '30' })

  game.engine['useItem']({ item: 'rupee', consume: true }, 12)
  game.engine['useItem']({ item: 'small_key', consume: true })
  game.engine['useItem']({ item: 'boss_key', consume: true })
  expect(shown(game)).toEqual({ keys: '1', bossKey: false, rupees: '18' })
})

it.each<[string, MapGroupType | null, string | null]>([
  ['a dungeon', 'dungeon', '0'], ['a world', 'world', null], ['an area', 'area', null], ['no group', null, null],
])('shows zero keys only in a dungeon: %s', (_name, type, expected) => {
  const map = type ? groupMap(1, 0, 0) : makeMap(1, 'Alone')
  const game = createEngine({ map, mapGroups: type ? [group(type)] : [] })
  expect(shown(game).keys).toBe(expected)
  game.state.addSmallKey(type ? 1 : -1)
  expect(shown(game).keys).toBe('1')
})

it('keeps the keys within a group, and has none of them in another one', async () => {
  const walkEast = async (game: Game) => {
    game.press('d')
    game.advance(3)
    await game.settle()
    game.advance(1)
    game.release('d')
  }
  for (const [nextGroup, keys, bossKey] of [[1, '3', true], [2, '0', false]] as const) {
    const map = groupMap(1, 0, 0)
    const game = createEngine({ map, maps: [map, groupMap(2, 1, 0, { mapGroupId: nextGroup })], mapGroups: [group('dungeon'), group('dungeon', 2)] })
    game.state.inventory.smallKeys[1] = 3
    game.state.inventory.bossKeys[1] = true
    await walkEast(game)
    expect(game.mapId()).toBe(2)
    expect(shown(game)).toEqual({ keys, bossKey, rupees: '0' })
  }
})

it.each([[99, '99'], [100, '99+'], [5000, '99+']])('shortens %s keys to %s next to full hearts and 9999 rupees', (count, keys) => {
  const game = createEngine()
  game.state.inventory.smallKeys[-1] = count
  game.state.addRupees(20_000)
  game.state.health = { currentHalfHearts: 40, maxHalfHearts: 40 }
  expect(shown(game)).toEqual({ keys, bossKey: false, rupees: '9999' })
})

it('hides the key of a map without a group after its door took it', () => {
  const game = createEngine({ map: makeMap(1, 'Alone', { objects: [makeObject('a', 'door', 1, 0)] }), objectTypes: [makeKeyDoorType('door')] })
  game.player.direction = 'right'
  game.state.addSmallKey(-1)
  expect(shown(game).keys).toBe('1')
  game.tap('k')
  game.advance(0.02)
  expect(shown(game).keys).toBeNull()
})
