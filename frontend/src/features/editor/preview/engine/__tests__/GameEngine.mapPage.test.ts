// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeGroup } from '../../../__tests__/harness/fixtures'
import type { GameMap } from '../../../model/types'
import { createEngine, groupMap } from './harness/createEngine'

const BODY = { x: 5, y: 56, width: 150, height: 47 }

function setup(maps: GameMap[], mapGroups = [makeGroup(1, 'Crypt', 'dungeon')]) {
  const game = createEngine({ map: maps[0], maps, mapGroups })
  const press = (...keys: string[]) => {
    for (const key of keys) {
      game.tap(key)
      game.advance(0.02)
    }
  }
  return {
    ...game,
    hold: game.press,
    press,
    shows: (text: string) => game.menuPixels().findText(text) !== null,
    /** The left end of the marker, or null. */
    marker: () => {
      const { bounds } = game.menuPixels()
      return bounds((color, x, y) => color === '#d8303c' && y >= BODY.y && y < BODY.y + BODY.height && x > 0)?.left ?? null
    },
  }
}

it('moves the marker and the name after the player walked to another map', async () => {
  const { hold, press, shows, marker, advance, settle, mapId, engine, release } = setup([groupMap(1, 0, 0), groupMap(2, 1, 0)])
  press('Backspace', 'q')
  expect([shows('CRYPT'), shows('DUNGEON'), shows('MAP 1')]).toEqual([true, true, true])
  const before = marker()!
  press('Backspace')

  hold('d')
  advance(3)
  await settle()
  advance(1)
  release('d')
  expect(mapId()).toBe(2)
  press('Backspace', 'q')
  expect([shows('MAP 1'), shows('MAP 2')]).toEqual([false, true])
  expect(marker()! - before).toBe(15)

  press('e')
  expect(engine['menu'].page).toBe('items')
  press('q', 'Backspace')
  expect(engine['menu'].isOpen).toBe(false)
})

it('shows the map and the compass of the dungeon', () => {
  const { press, shows, state } = setup([groupMap(1, 0, 0)])
  press('Backspace', 'q')
  expect([shows('NO MAP'), shows('NO COMPASS')]).toEqual([true, true])
  state.inventory.dungeonMaps[1] = true
  state.inventory.compasses[1] = true
  expect([shows('NO MAP'), shows('NO COMPASS'), shows('COMPASS')]).toEqual([false, false, true])
})

it('shows no marker without a known position', () => {
  const { press, shows, marker } = setup([groupMap(1, 0, 0, { gridCol: null, gridRow: null }), groupMap(2, 1, 0)])
  press('Backspace', 'q')
  expect([shows('NOT PLACED'), marker()]).toEqual([true, null])
})

it('stays within its place with a very large layout', () => {
  const maps = Array.from({ length: 1200 }, (_, index) => groupMap(index + 1, index % 40, Math.floor(index / 40)))
  const { press, menuPixels } = setup([maps[620], ...maps.filter((_, index) => index !== 620)])
  press('Backspace', 'q')
  const { at } = menuPixels()
  // The lines above and below the layout, and the frame at both sides.
  for (let x = 60; x < 159; x += 1) expect([at(x, 48), at(x, 107)]).toEqual(['#f4ecc8', '#f4ecc8'])
  for (let y = 50; y < 104; y += 1) expect([at(2, y), at(157, y)]).toEqual(['#f4ecc8', '#f4ecc8'])
})
