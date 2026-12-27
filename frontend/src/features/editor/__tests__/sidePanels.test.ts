// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { renderEditor } from './harness/renderEditor'

/** Where the editor remembered collapsed panels before TESS-446. */
const COLLAPSED_PANELS_KEY = 'tessera.collapsedPanels'

const isShown = (element: Element | undefined | null) => {
  for (let current = element; current; current = current.parentElement) if (getComputedStyle(current).display === 'none') return false
  return Boolean(element)
}
const withText = (text: string) => [...document.querySelectorAll('p, span')].find((element) => element.textContent === text)
const panelButtons = () => [...document.querySelectorAll('button')].map((button) => button.textContent ?? '').filter((text) => /^(Hide|Show) (maps|details)$/.test(text))

afterEach(() => window.localStorage.removeItem(COLLAPSED_PANELS_KEY))

describe('TESS-446: side panels are always visible', () => {
  it.each([null, '["left","right"]'])('shows both panels without a button to hide them, with the stored state %s', async (stored) => {
    if (stored) window.localStorage.setItem(COLLAPSED_PANELS_KEY, stored)
    const { editor } = await renderEditor()
    expect([isShown(withText('Village')), isShown(withText('Tile Properties'))]).toEqual([true, true])
    expect(panelButtons()).toEqual([])

    await editor.clickTree('Overworld')
    expect([isShown(withText('Village')), isShown(withText('Grid Size'))]).toEqual([true, true])
    expect(panelButtons()).toEqual([])
  })
})
