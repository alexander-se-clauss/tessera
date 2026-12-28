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

it('TESS-473: shows a key for rupees and keeps it, and gets nothing without it', () => {
  const { act, inventory } = setup({
    entryId: 'a', nodes: [
      { id: 'a', text: 'Key?', requests: [{ itemType: 'small_key', amount: 1, action: 'check' }], rewards: [{ itemType: 'rupee', amount: 5 }], nextId: 'yes', failureId: 'no' },
      { id: 'yes', text: 'Welcome' }, { id: 'no', text: 'No' },
    ],
  })
  expect([act(), inventory.rupees, act(), act(), inventory.rupees]).toEqual(['Key?', 0, 'No', undefined, 0])
  // The map belongs to group 1.
  inventory.smallKeys[1] = 1
  expect([act(), inventory.rupees, act(), inventory.rupees, act(), inventory.smallKeys[1]]).toEqual(['Key?', 0, 'Welcome', 5, undefined, 1])
})

it('TESS-473: gives a reward only at the final answer that has it, also if it ends the dialog', () => {
  const { act, inventory, state, tap } = setup({
    entryId: 'a', nodes: [
      { id: 'a', text: 'Key?', requests: [{ itemType: 'small_key', amount: 1, action: 'check' }], nextId: 'b' },
      { id: 'b', text: 'Listen', nextId: 'c' },
      { id: 'c', text: 'Rest?', choices: [{ id: 'x', label: 'No' }, { id: 'y', label: 'Yes', rewards: [{ itemType: 'heart', amount: 2 }, SWORD] }] },
    ],
  })
  inventory.smallKeys[1] = 1
  state.takeDamage(3)
  const outcome = () => [state.health.currentHalfHearts, inventory.ownedItems.size]
  const toAnswers = () => expect([act(), act(), act(), act(), outcome()]).toEqual(['Key?', 'Listen', 'Rest?', 'choices', [3, 0]])
  toAnswers()
  expect([act(), outcome()]).toEqual([undefined, [3, 0]])
  toAnswers()
  tap('s')
  expect([act(), outcome()]).toEqual([undefined, [5, 1]])
})

it('TESS-474: a check leads to a last step that gives the reward once, and its failure gives nothing', () => {
  const { act, inventory } = setup({
    entryId: 'a', nodes: [
      { id: 'a', text: 'Key?', requests: [{ itemType: 'small_key', amount: 1, action: 'check' }], nextId: 'yes', failureId: 'no' },
      { id: 'yes', text: 'Reward', rewards: [SWORD, { itemType: 'rupee', amount: 5 }] }, { id: 'no', text: 'No' },
    ],
  })
  const outcome = () => [inventory.equipment[0], inventory.rupees]
  expect([act(), act(), act(), outcome()]).toEqual(['Key?', 'No', undefined, [null, 0]])
  inventory.smallKeys[1] = 1
  expect([act(), outcome(), act(), outcome(), act(), outcome()]).toEqual(['Key?', [null, 0], 'Reward', ['sword', 5], undefined, ['sword', 5]])
  expect(inventory.smallKeys[1]).toBe(1)
})

it('TESS-474: a trade that ends the dialog costs nothing if its reward is already owned', () => {
  const { act, inventory } = setup({
    entryId: 'a', nodes: [
      { id: 'a', text: 'Sword?', choices: [{ id: 'x', label: 'Buy', failureId: 'no', requests: [{ itemType: 'rupee', amount: 5, action: 'handover' }], rewards: [SWORD] }] },
      { id: 'no', text: 'No' },
    ],
  })
  inventory.rupees = 12
  expect([act(), act(), act(), inventory.rupees, inventory.equipment[0]]).toEqual(['Sword?', 'choices', undefined, 7, 'sword'])
  expect([act(), act(), act(), inventory.rupees]).toEqual(['Sword?', 'choices', 'No', 7])
})
