// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeEvent, makeMap } from '../../../__tests__/harness/fixtures'
import { withDialog } from '../../../events/dialogDraft'
import type { Dialog } from '../../../model/dialog'
import type { GameMap, MapEvent } from '../../../model/types'
import { createEngine, TILE } from './harness/createEngine'

const FRAME = 0.02
const OFFER: Dialog = {
  entryId: 'offer', nodes: [
    { id: 'offer', text: 'A potion?', choices: [
      { id: 'buy', label: 'Buy', nextId: 'thanks', failureId: 'no', checkpointId: 2, requests: [{ itemType: 'equipment', itemId: 'bottle', amount: 1, action: 'check' }, { itemType: 'rupee', amount: 5, action: 'handover' }] },
      { id: 'leave', label: 'Leave' },
    ] },
    { id: 'thanks', text: 'Enjoy it!' }, { id: 'no', text: 'Not yet.' },
  ],
}

/** A project after saving and loading. The seller is at 2,1, an old sign at 0,3, a checkpoint at 4,3 and an old introduction at 3,3. */
function play() {
  const map = makeMap(1, 'Village', { npcs: [{ id: 'seller', spriteId: 5, x: 2, y: 1, facing: 'down', messageId: 1 }] })
  const events = [
    makeEvent(1, 2, 1, { type: 'message', properties: withDialog({ text: 'Hello' }, OFFER) }),
    makeEvent(2, 4, 3, { type: 'checkpoint', properties: { activation: 'on_enter' } }),
    makeEvent(3, 0, 3, { type: 'message', properties: { text: 'Old sign' } }),
    makeEvent(4, 3, 3, { type: 'message', properties: { text: 'Welcome', activation: 'on_enter' } }),
  ]
  const [savedMap, savedEvents] = JSON.parse(JSON.stringify([map, events])) as [GameMap, MapEvent[]]
  const game = createEngine({
    map: savedMap, events: savedEvents, spawn: { x: 1, y: 1 },
    equipment: { revision: 1, items: [{ id: 'bottle', name: 'Bottle', icon: null, actionSetId: null }], actionSets: [] },
  })
  const { advance, engine, player, state, tap } = game
  const text = () => {
    const { view } = engine['dialogue']
    return view && (view.type === 'text' ? view.lines.join(' ') : 'answers')
  }
  const act = () => { tap('k'); advance(FRAME); return text() }
  const stand = (x: number, y: number, direction: typeof player.direction = player.direction) => {
    player.setPosition(x * TILE, y * TILE)
    player.direction = direction
    advance(FRAME)
    return text()
  }
  return {
    ...game, act, stand, text,
    /** Chooses the first answer, closes the result and returns it with the rupees that are left. */
    buy: () => {
      stand(1, 1, 'right' as typeof player.direction)
      expect([act(), act()]).toEqual(['A potion?', 'answers'])
      const result = act()
      expect(act()).toBeNull()
      return [result, state.inventory.rupees]
    },
  }
}

it('TESS-465: a saved seller needs the rupees, the item and the checkpoint, and is paid once', () => {
  const { act, buy, stand, state, text } = play()
  state.addRupees(12)
  expect(buy()).toEqual(['Not yet.', 12])
  state.inventory.ownedItems.add('bottle')
  expect(buy()).toEqual(['Not yet.', 12])
  stand(4, 3)
  expect(text()).toBeNull()
  expect(buy()).toEqual(['Enjoy it!', 7])
  expect(buy()).toEqual(['Enjoy it!', 2])
  expect(buy()).toEqual(['Not yet.', 2])
  expect(act()).toBe('A potion?')
})

it('TESS-465: the world stands still during a dialog and goes on after it', () => {
  const { act, advance, player, press, release, stand, text } = play()
  stand(1, 1, 'right')
  act()
  press('s')
  advance(1)
  expect([text(), player.pixelX, player.pixelY]).toEqual(['A potion?', TILE, TILE])
  release('s')
  act()
  press('s')
  advance(FRAME)
  release('s')
  // "Leave" is selected now and ends the dialog.
  expect(act()).toBeNull()
  press('s')
  advance(0.2)
  expect(player.pixelY).toBeGreaterThan(TILE)
})

it('TESS-465: older messages work as before, and one for entering is shown once per entry', () => {
  const { act, advance, stand, text } = play()
  stand(0, 2, 'down')
  expect([act(), act()]).toEqual(['Old sign', null])
  expect(stand(3, 3)).toBe('Welcome')
  expect(act()).toBeNull()
  advance(1)
  expect(text()).toBeNull()
  stand(3, 2)
  expect(stand(3, 3)).toBe('Welcome')
})
