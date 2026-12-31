// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeEvent } from '../../../__tests__/harness/fixtures'
import { HUD_REGIONS } from '../hud'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const FRAME = 0.02
const SELLER = makeEvent(1, 2, 1, { type: 'message', properties: { dialog: {
  entryId: 'offer',
  nodes: [
    { id: 'offer', text: 'Offer', choices: [{ id: 'buy', label: 'Buy', nextId: 'thanks', failureId: 'poor', checkpointId: 5, requests: [{ itemType: 'equipment', itemId: 'bottle', amount: 1, action: 'check' }, { itemType: 'rupee', amount: 10, action: 'handover' }] }] },
    { id: 'thanks', text: 'Thanks' },
    { id: 'poor', text: 'No' },
  ],
} } })
const checkpoint = (id: number, x: number, mapId = 1) => makeEvent(id, x, 3, { mapId, type: 'checkpoint', properties: { activation: 'on_enter' } })

function setup() {
  const game = createEngine({
    map: groupMap(1, 0, 0), events: [SELLER, checkpoint(5, 0), checkpoint(6, 3)], spawn: { x: 1, y: 1 },
    equipment: { revision: 1, items: [{ id: 'bottle', name: 'Bottle', icon: null, actionSetId: null }], actionSets: [] },
  })
  const { engine, player, state } = game
  const act = () => { game.tap('k'); game.advance(FRAME) }
  const visible = () => {
    const { view } = engine['dialogue']
    return view?.type === 'text' ? view.lines[0] : view?.type
  }
  return {
    ...game, act, visible,
    rupees: () => state.inventory.rupees,
    stand: (x: number, y: number) => { player.setPosition(x * TILE, y * TILE); game.advance(FRAME) },
    /** Talks until the answer is confirmed, and returns the step after it. */
    buy: () => {
      player.setPosition(TILE, TILE)
      player.direction = 'right'
      act()
      act()
      expect(visible()).toBe('choices')
      act()
      return visible()
    },
  }
}

it('TESS-461: sells once for ten rupees, shows it in the HUD and keeps the item', () => {
  const { act, advance, buy, engine, hud, press, rupees, stand, state } = setup()
  state.inventory.ownedItems.add('bottle')
  state.addRupees(9)
  stand(0, 3)
  expect([buy(), rupees()]).toEqual(['No', 9])
  act()

  state.addRupees(1)
  const shows = (text: string) => hud().findText(text, HUD_REGIONS.rupees) !== null
  expect(shows('10')).toBe(true)
  expect([buy(), rupees()]).toEqual(['Thanks', 0])
  expect([shows('10'), shows('0')]).toEqual([false, true])
  press('k')
  advance(1)
  expect([engine['dialogue'].isOpen, rupees(), state.inventory.ownedItems.has('bottle')]).toEqual([false, 0, true])
})

it('TESS-461: accepts an earlier checkpoint, also after a respawn, but not in a new run', () => {
  const { buy, engine, stand, state } = setup()
  state.inventory.ownedItems.add('bottle')
  state.addRupees(10)
  stand(3, 3)
  expect(buy()).toBe('No')
  engine['dialogue'].press(['k'])
  stand(0, 3)
  stand(3, 3)
  engine['hurt'](6)
  expect(engine['checkpoint']!.position).toEqual({ x: 3 * TILE, y: 3 * TILE })
  expect(buy()).toBe('Thanks')
  engine.stop()

  const fresh = setup()
  fresh.state.inventory.ownedItems.add('bottle')
  fresh.state.addRupees(10)
  expect([fresh.buy(), fresh.rupees()]).toEqual(['No', 10])
})
