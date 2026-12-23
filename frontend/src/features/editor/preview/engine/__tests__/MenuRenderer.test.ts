import { expect, it } from 'vitest'
import { MenuRenderer } from '../MenuRenderer'
import { PlayerState } from '../PlayerState'
import { isInside, overlaps, panelLayout } from './harness/panelLayout'

const VIEWPORT = { left: 0, top: 16, right: 160, bottom: 144 }

// The canvas is scaled as a whole, so this layout applies to every size.
it.each<[string, [string | null, string | null], string[]]>([
  ['empty', [null, null], ['A', 'B']],
  ['equipped', ['equipment', 'bow'], ['equipment', 'bow']],
  ['equipped with long names', ['golden_master_sword', 'magic_boomerang'], ['golden_ma…', 'magic_boo…']],
])('keeps %s slots and all texts readable within the panel', (_name, equipment, labels) => {
  const state = new PlayerState()
  state.inventory.equipment = equipment
  const { texts, frames: [panel, ...slots], lines: [divider] } = panelLayout(MenuRenderer, state)

  expect(isInside(panel, VIEWPORT)).toBe(true)
  expect(slots).toHaveLength(2)
  expect(overlaps(slots[0], slots[1])).toBe(false)
  slots.forEach((slot, index) => {
    expect(isInside(slot, panel)).toBe(true)
    expect(slot.bottom).toBeLessThan(divider)
    expect(texts.filter((text) => overlaps(text, slot)).map(({ text }) => text)).toEqual([labels[index]])
    expect(isInside(texts.find(({ text }) => text === labels[index])!, slot)).toBe(true)
  })

  const help = texts.find(({ text }) => text === 'BACKSPACE to close')!
  expect(help.top).toBeGreaterThan(divider)
  texts.forEach((text, index) => {
    expect(isInside(text, panel), text.text).toBe(true)
    for (const other of texts.slice(index + 1)) expect(overlaps(text, other), `${text.text} / ${other.text}`).toBe(false)
  })
})
