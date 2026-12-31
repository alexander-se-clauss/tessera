// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { renderEditor } from './harness/renderEditor'

const isShown = (element: Element | undefined | null) => {
  for (let current = element; current; current = current.parentElement) if (getComputedStyle(current).display === 'none') return false
  return Boolean(element)
}
const withText = (text: string) => [...document.querySelectorAll('p, span')].find((element) => element.textContent === text)
const panelButtons = () => [...document.querySelectorAll('button')].map((button) => button.textContent ?? '').filter((text) => /^(Hide|Show) (maps|details)$/.test(text))

describe('TESS-446: side panels are always visible', () => {
  it('shows both panels without a button to hide them', async () => {
    const { editor } = await renderEditor()
    expect([isShown(withText('Village')), isShown(withText('Tile Properties'))]).toEqual([true, true])
    expect(panelButtons()).toEqual([])

    await editor.clickTree('Overworld')
    expect([isShown(withText('Village')), isShown(withText('Grid Size'))]).toEqual([true, true])
    expect(panelButtons()).toEqual([])
  })
})
