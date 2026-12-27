// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeEvent } from '../../../__tests__/harness/fixtures'
import type { Dialog } from '../../../model/dialog'
import { HUD_REGIONS } from '../hud'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const FRAME = 0.02
const SWORD = { itemType: 'equipment', itemId: 'sword', amount: 1 }
const GIFT: Dialog = { entryId: 'a', nodes: [{ id: 'a', text: 'Take this', rewards: [SWORD, { itemType: 'rupee', amount: 7 }], nextId: 'b' }, { id: 'b', text: 'Bye' }] }
const TRADE: Dialog = {
  entryId: 'a', nodes: [
    { id: 'a', text: 'Herbs?', choices: [{ id: 'x', label: 'Yes', nextId: 'yes', failureId: 'no', requests: [{ itemType: 'custom', itemId: 'herb', amount: 3, action: 'handover' }], rewards: [SWORD] }] },
    { id: 'yes', text: 'Thanks' }, { id: 'no', text: 'No' },
  ],
}

function setup(dialog: Dialog, properties = {}) {
  const game = createEngine({
    map: groupMap(1, 0, 0), events: [makeEvent(1, 2, 1, { type: 'message', properties: { dialog, ...properties } })], spawn: { x: 1, y: 1 },
    equipment: { revision: 1, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: null }], actionSets: [] },
  })
  const { advance, engine, hud, player, state, tap } = game
  player.setPosition(TILE, TILE)
  player.direction = 'right'
  const act = () => {
    tap('k')
    advance(FRAME)
    const { view } = engine['dialogue']
    return view?.type === 'text' ? view.lines[0] : view?.type
  }
  return { ...game, act, inventory: state.inventory, showsRupees: (text: string) => hud().findText(text, HUD_REGIONS.rupees) !== null }
}

it('TESS-467: a gift is in the HUD, the slot and the menu while its text is shown, and only once per talk', () => {
  const { act, advance, engine, inventory, press, release, showsRupees, tap } = setup(GIFT)
  press('k')
  advance(FRAME)
  expect([inventory.equipment, showsRupees('7')]).toEqual([['sword', null], true])
  // The held key does not go on, so nothing is given again.
  advance(1)
  release('k')
  expect([act(), act(), inventory.rupees]).toEqual(['Bye', undefined, 7])
  tap('Backspace')
  advance(FRAME)
  expect(engine['menu'].items.entries.map(({ name }) => name)).toEqual(['Sword'])
})

it('TESS-467: a gift follows the setting of the message for one or several times', () => {
  const again = setup(GIFT)
  for (let talk = 0; talk < 2; talk += 1) expect([again.act(), again.act(), again.act()]).toEqual(['Take this', 'Bye', undefined])
  expect([again.inventory.rupees, again.inventory.equipment]).toEqual([14, ['sword', null]])
  again.engine.stop()

  const once = setup(GIFT, { oneTime: true })
  expect([once.act(), once.act(), once.act(), once.act(), once.inventory.rupees]).toEqual(['Take this', 'Bye', undefined, undefined, 7])
})

it('TESS-467: a trade fails without a loss, succeeds with enough herbs, and does not charge for a second sword', () => {
  const { act, inventory } = setup(TRADE)
  const talk = () => {
    act()
    act()
    const result = act()
    act()
    return [result, inventory.customItems.get('herb'), inventory.equipment[0]]
  }
  inventory.customItems.set('herb', 2)
  expect(talk()).toEqual(['No', 2, null])
  inventory.customItems.set('herb', 6)
  expect(talk()).toEqual(['Thanks', 3, 'sword'])
  expect(talk()).toEqual(['No', 3, 'sword'])
})
