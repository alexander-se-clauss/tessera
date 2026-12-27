// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeEvent, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapEvent, MapObject } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const FRAME = 0.02
const ENTER = { activation: 'on_enter' }
const ON_GO = { activation: 'on_trigger', listener: { triggerId: 'go' } }

const message = (id: number, x: number, y: number, text: unknown, properties: Record<string, unknown> = {}) => (
  makeEvent(id, x, y, { type: 'message', properties: { text, ...properties } })
)

/** The player starts at 1,1 and looks to the right, at 2,1. */
function setup(events: MapEvent[], objects: MapObject[] = []) {
  const game = createEngine({
    map: groupMap(1, 0, 0, { objects }), events, spawn: { x: 1, y: 1 },
    objectTypes: [{ ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' }],
  })
  const { engine, player } = game
  player.direction = 'right'
  return {
    ...game,
    act: () => { game.tap('k'); game.advance(FRAME) },
    standAt: (x: number, y: number) => {
      player.setPosition(x * TILE, y * TILE)
      game.advance(FRAME)
    },
    fire: (id: string) => engine['fireTrigger'](id),
    /** The visible page without the key hint. Empty if no text is open. */
    page: () => {
      const fillText = vi.spyOn(engine['ctx'], 'fillText')
      engine['dialogueBox'].render(engine['dialogue'].view)
      const lines = fillText.mock.calls.map(([line]) => line)
      fillText.mockRestore()
      return lines.slice(0, -1)
    },
  }
}

describe('TESS-429: a message with the action key', () => {
  it('opens, closes without reopening, and can be read again', () => {
    const { act, advance, page, press, release } = setup([message(1, 2, 1, 'Hello')])
    act()
    expect(page()).toEqual(['Hello'])
    press('k')
    advance(1)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', repeat: true }))
    advance(1)
    expect(page()).toEqual([])
    release('k')
    act()
    expect(page()).toEqual(['Hello'])
  })

  it('closes without moving, turning or using an item or the event next to it', () => {
    const { act, advance, engine, page, player, tap } = setup([message(1, 2, 1, 'Hello'), message(2, 1, 2, 'Below')])
    const useSlot = vi.spyOn(engine as unknown as { useSlot: () => void }, 'useSlot')
    act()
    tap('s')
    tap('j')
    tap('l')
    tap('k')
    advance(1)
    expect([player.pixelX, player.pixelY, player.direction]).toEqual([TILE, TILE, 'right'])
    expect(useSlot).not.toHaveBeenCalled()
    expect(page()).toEqual([])
  })

  it('shows a long text page by page, also with a word that is wider than the box', () => {
    const words = Array.from({ length: 60 }, (_, index) => `word${index}`)
    const text = [...words, 'x'.repeat(100)].join(' ')
    const { act, page } = setup([message(1, 2, 1, text)])
    const pages: string[][] = []
    for (act(); page().length > 0; act()) pages.push(page())
    expect(pages.length).toBeGreaterThan(3)
    expect(Math.max(...pages.map((lines) => lines.length))).toBe(3)
    expect(pages.flat().join('').replaceAll(' ', '')).toBe(text.replaceAll(' ', ''))
  })
})

describe('TESS-429: a message for entering', () => {
  it('opens at the start of the game, and again only after coming back', () => {
    const { act, advance, page, standAt } = setup([message(1, 1, 1, 'Welcome', ENTER)])
    advance(FRAME)
    expect(page()).toEqual(['Welcome'])
    act()
    advance(1)
    expect(page()).toEqual([])
    standAt(3, 1)
    standAt(1, 1)
    expect(page()).toEqual(['Welcome'])
  })

  it('is not skipped by a press in the same tick, which also reaches nothing else', () => {
    const { advance, page, standAt, tap } = setup([message(1, 1, 1, 'Welcome', ENTER), message(2, 2, 1, 'Sign')])
    tap('k')
    standAt(1, 1)
    advance(1)
    expect(page()).toEqual(['Welcome'])
  })

  it('protects the player from a hazard until it is closed', () => {
    const { act, advance, standAt, state } = setup([message(1, 3, 1, 'Hot!', ENTER)], [makeObject('spikes', 'spikes', 3, 1)])
    const { health } = state
    standAt(3, 1)
    advance(1)
    expect(health.currentHalfHearts).toBe(health.maxHalfHearts)
    act()
    advance(FRAME)
    expect(health.currentHalfHearts).toBeLessThan(health.maxHalfHearts)
  })

  it('is shown only once if it is set so', () => {
    const { act, page, standAt } = setup([message(1, 3, 1, 'Once', { ...ENTER, oneTime: true })])
    standAt(3, 1)
    act()
    standAt(1, 1)
    standAt(3, 1)
    expect(page()).toEqual([])
  })
})

it('TESS-429: messages for the same trigger follow one another', () => {
  const { act, fire, page } = setup([message(1, 4, 1, 'First', ON_GO), message(2, 4, 2, 'Second', ON_GO)])
  fire('go')
  expect(page()).toEqual(['First'])
  act()
  expect(page()).toEqual(['Second'])
  act()
  expect(page()).toEqual([])
})

it.each([undefined, 7, '', ' \n '])('TESS-429: the text %j shows nothing and does not use up the message', (text) => {
  const event = message(1, 2, 1, text, { oneTime: true })
  const { act, engine, page } = setup([event])
  act()
  expect(page()).toEqual([])
  expect(engine['eventActivations']['used'].size).toBe(0)
})

describe('TESS-460: a dialog with answers', () => {
  const DIALOG = {
    entryId: 'hello',
    nodes: [
      { id: 'hello', text: 'A potion?', choices: [{ id: 'yes', label: 'Yes', nextId: 'thanks' }, { id: 'no', label: 'No' }] },
      { id: 'thanks', text: 'Thanks!' },
    ],
  }
  const seller = (properties: Record<string, unknown> = {}) => message(1, 2, 1, 'Old text', { dialog: DIALOG, ...properties })

  it('plays the branches instead of the text', () => {
    const { act, page } = setup([seller()])
    act()
    expect(page()).toEqual(['A potion?'])
    act()
    expect(page()).toEqual(['>', 'Yes', 'No', 'W/S 1/2'])
    act()
    expect(page()).toEqual(['Thanks!'])
    act()
    expect(page()).toEqual([])
  })

  it('shows the text if the dialog is broken', () => {
    const { act, page } = setup([seller({ dialog: { ...DIALOG, entryId: 'gone' } })])
    act()
    expect(page()).toEqual(['Old text'])
  })

  it('does not move the player with the key that selected an answer, until it is pressed again', () => {
    const { act, advance, page, player, press, release } = setup([seller()])
    act()
    act()
    press('s')
    advance(FRAME)
    act()
    expect(page()).toEqual([])
    advance(0.5)
    expect([player.pixelY, player.direction]).toEqual([TILE, 'right'])
    release('s')
    press('s')
    advance(0.2)
    expect(player.pixelY).toBeGreaterThan(TILE)
  })

  it('keeps the menu closed and does not go on by holding the key', () => {
    const { advance, engine, page, press, tap } = setup([seller()])
    press('k')
    advance(1)
    tap('Backspace')
    advance(1)
    expect([page(), engine['menu'].isOpen]).toEqual([['A potion?'], false])
  })

  it('does not open while the menu is open', () => {
    const { act, advance, engine, page, tap } = setup([seller()])
    tap('Backspace')
    advance(FRAME)
    act()
    expect([page(), engine['menu'].isOpen]).toEqual([[], true])
  })

  it('stops timers from opening to the last page, and continues them without the time in between', () => {
    const { act, advance, engine } = setup([seller()])
    engine['checkpointNotice'] = 1.5
    act()
    const before = engine['checkpointNotice']
    for (let index = 0; index < 3; index += 1) {
      advance(5)
      act()
    }
    expect(engine['dialogue'].isOpen).toBe(false)
    expect(engine['checkpointNotice']).toBe(before)
    advance(FRAME)
    expect(engine['checkpointNotice']).toBeCloseTo(before - FRAME)
  })

  it('starts from the beginning in a new run', () => {
    const first = setup([seller()])
    first.act()
    first.act()
    first.engine.stop()
    const { act, page } = setup([seller()])
    expect(page()).toEqual([])
    act()
    expect(page()).toEqual(['A potion?'])
  })
})
