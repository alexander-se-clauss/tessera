// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeEvent } from '../../../__tests__/harness/fixtures'
import type { Dialog } from '../../../model/dialog'
import type { SoundCue } from '../../../model/soundCues'
import { createEngine, groupMap } from './harness/createEngine'

const FRAME = 0.02
const RUPEES = { itemType: 'rupee', amount: 5 }

/** The player stands at 1,1 and looks at the message at 2,1. */
function setup({ dialog, items = [] }: { dialog?: Dialog; items?: string[] } = {}) {
  const heard: SoundCue[] = []
  const music = { changeFights: vi.fn(), run: vi.fn(), finish: vi.fn(), reset: vi.fn() }
  const game = createEngine({
    map: groupMap(1, 0, 0), spawn: { x: 1, y: 1 }, events: dialog ? [makeEvent(1, 2, 1, { type: 'message', properties: { dialog } })] : [],
    equipment: { revision: 1, items: ['sword', 'lamp'].map((id) => ({ id, name: id, icon: null, actionSetId: null })), actionSets: [] },
    api: { sounds: { play: (cue) => { heard.push(cue) }, ...music } },
  })
  game.player.direction = 'right'
  for (const id of items) game.state.inventory.ownedItems.add(id)
  return {
    ...game, music,
    /** What each of the keys plays. */
    keys: (...keys: string[]) => keys.map((key) => {
      heard.length = 0
      game.tap(key)
      game.advance(FRAME)
      return heard.join(' ')
    }),
    heard,
  }
}

describe('TESS-486: the menu', () => {
  it('opens, moves, equips, takes off and closes', () => {
    const { keys } = setup({ items: ['sword', 'lamp'] })
    expect(keys('Backspace', 'd', '1', '1', 'Backspace')).toEqual(['menuOpen', 'menuMove', 'equip', 'cancel', 'menuClose'])
  })

  it('is silent where nothing changes', () => {
    const { keys } = setup({ items: ['sword'] })
    // A single item in a single row, and Enter has no effect on this page.
    expect(keys('Backspace', 'd', 'w', 's', 'Enter')).toEqual(['menuOpen', '', '', '', ''])
  })

  it('turns pages, and tells locked and worn wearables apart', () => {
    const { keys } = setup({ items: ['sword'] })
    expect(keys('Backspace', 'e', 'Enter', 'w', 'd', 'Enter', 'Enter', 'd', 'Enter')).toEqual([
      'menuOpen', 'menuMove', '', '', 'menuMove', 'equip', '', 'menuMove', 'unavailable',
    ])
  })

  it('refuses a slot key without an item', () => {
    expect(setup().keys('Backspace', '1')).toEqual(['menuOpen', 'unavailable'])
  })

  it('sounds once while a key is held, and leaves the music alone', () => {
    const { advance, heard, music, press } = setup({ items: ['sword', 'lamp'] })
    press('Backspace')
    advance(0.5)
    press('d')
    advance(1)
    expect(heard).toEqual(['menuOpen', 'menuMove'])
    for (const change of Object.values(music)) expect(change).not.toHaveBeenCalled()
  })
})

describe('TESS-486: dialogs', () => {
  const QUESTION: Dialog = {
    entryId: 'a', nodes: [
      { id: 'a', text: 'Buy?', choices: [
        { id: 'x', label: 'Yes', nextId: 'yes', failureId: 'no', requests: [{ ...RUPEES, action: 'handover' }] },
        { id: 'y', label: 'No' },
      ] },
      { id: 'yes', text: 'Thanks' }, { id: 'no', text: 'Too poor' },
    ],
  }

  it('sounds for the text, the selection and the answer, but not at the end of the list', () => {
    const { keys, state } = setup({ dialog: QUESTION })
    expect(keys('k', 'k', 'w', 's', 's', 'w', 'k', 'k')).toEqual(['', 'dialogAdvance', '', 'menuMove', '', 'menuMove', 'unavailable', 'dialogAdvance'])
    state.addRupees(5)
    expect(keys('k', 'k', 'k', 'k')).toEqual(['', 'dialogAdvance', 'confirm', 'dialogAdvance'])
  })

  it('an answer that ends the dialog sounds once, and the menu does not react to keys meanwhile', () => {
    const { engine, keys } = setup({ dialog: QUESTION })
    expect(keys('k', 'Backspace', 'k', 's', 'k')).toEqual(['', '', 'dialogAdvance', 'menuMove', 'confirm'])
    expect(engine['menu'].isOpen).toBe(false)
  })

  it('a reward takes the place of the sound for the key', () => {
    const { keys } = setup({ dialog: { entryId: 'a', nodes: [
      { id: 'a', text: 'Hi', choices: [{ id: 'x', label: 'Give', rewards: [RUPEES], nextId: 'b' }] },
      { id: 'b', text: 'Bye' },
    ] } })
    expect(keys('k', 'k', 'k', 'k')).toEqual(['', 'dialogAdvance', 'rupee', 'dialogAdvance'])
  })
})
