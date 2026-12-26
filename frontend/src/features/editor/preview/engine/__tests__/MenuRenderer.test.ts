import { expect, it } from 'vitest'
import { MenuRenderer } from '../MenuRenderer'
import { ItemMenu } from '../ItemMenu'
import { PIXEL_COLORS } from '../pixelArt'
import { PlayerState } from '../PlayerState'
import { isInside, overlaps, panelLayout } from './harness/panelLayout'

const VIEWPORT = { left: 0, top: 16, right: 160, bottom: 144 }

// The canvas is scaled as a whole, so this layout applies to every size.
it.each<[string, [string | null, string | null], string[]]>([
  ['empty', [null, null], ['Empty', 'Empty']],
  ['equipped', ['equipment', 'bow'], ['equipment', 'bow']],
  ['equipped with long names', ['golden_master_sword', 'magic_boomerang'], ['golden_maste…', 'magic_boomer…']],
])('keeps %s slots and all texts readable within the panel', (_name, equipment, labels) => {
  const state = new PlayerState()
  state.inventory.equipment = equipment
  state.inventory.ownedItems = new Set([...equipment.filter((id) => id !== null)])
  const { texts, frames: [panel, firstSlot, secondSlot, ...cells], lines: [divider] } = panelLayout(MenuRenderer, state)

  expect(isInside(panel, VIEWPORT)).toBe(true)
  const slots = [firstSlot, secondSlot]
  expect(cells).toHaveLength(state.inventory.ownedItems.size)
  for (const cell of cells) expect(isInside(cell, panel) && !slots.some((slot) => overlaps(cell, slot))).toBe(true)
  expect(overlaps(slots[0], slots[1])).toBe(false)
  slots.forEach((slot, index) => {
    expect(isInside(slot, panel)).toBe(true)
    expect(slot.bottom).toBeLessThan(divider)
    expect(texts.filter((text) => overlaps(text, slot)).map(({ text }) => text)).toEqual([labels[index]])
    expect(texts.some((text) => text.text === labels[index] && isInside(text, slot))).toBe(true)
  })

  const help = texts.find(({ text }) => text === 'BACKSPACE to close')!
  expect(help.top).toBeGreaterThan(divider)
  texts.forEach((text, index) => {
    expect(isInside(text, panel), text.text).toBe(true)
    for (const other of texts.slice(index + 1)) expect(overlaps(text, other), `${text.text} / ${other.text}`).toBe(false)
  })
})

it('shows the page with the selected item, its name and the buttons', () => {
  const state = new PlayerState()
  const items = Array.from({ length: 10 }, (_, index) => ({ id: `i${index}`, name: `Item ${index}`, icon: null, actionSetId: null }))
  state.inventory.ownedItems = new Set(items.map(({ id }) => id))
  state.inventory.equipment = ['i9', null]
  const menu = new ItemMenu(state, items)
  const cells = () => panelLayout(MenuRenderer, state, menu).frames.length - 3
  const shown = () => panelLayout(MenuRenderer, state, menu).texts.map(({ text }) => text)
  expect(cells()).toBe(8)
  expect(shown()).toEqual(expect.arrayContaining(['J', 'L', 'Item 9', 'Empty', 'Item 0', 'A/D SELECT  1/2 EQUIP']))
  menu.move(-1)
  expect(cells()).toBe(2)
  expect(shown().filter((text) => text === 'Item 9')).toHaveLength(2)
})

it('has space for two rows of hearts between the title and the numbers', () => {
  const state = new PlayerState()
  state.health = { currentHalfHearts: 32, maxHalfHearts: 32 }
  const { rects, texts, frames: [panel] } = panelLayout(MenuRenderer, state)
  const hearts = rects.filter(({ color }) => color === PIXEL_COLORS.red)
  expect(Math.max(...hearts.map(({ top }) => top)) - Math.min(...hearts.map(({ top }) => top))).toBeGreaterThan(8)
  for (const heart of hearts) expect(isInside(heart, panel) && !texts.some((text) => overlaps(text, heart))).toBe(true)
})
