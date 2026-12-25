// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { COLLAPSED_PANELS_KEY } from '../hooks/useCollapsedPanels'
import { renderEditor } from './harness/renderEditor'

const isShown = (element: Element | undefined | null) => {
  for (let current = element; current; current = current.parentElement) if (getComputedStyle(current).display === 'none') return false
  return Boolean(element)
}
const withText = (text: string) => [...document.querySelectorAll('p, span')].find((element) => element.textContent === text)

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.removeItem(COLLAPSED_PANELS_KEY)
})

describe('TESS-323: side panels', () => {
  it('collapses and opens each panel and keeps the focus on the button', async () => {
    const { editor } = await renderEditor()
    expect([isShown(withText('Village')), isShown(withText('Tile Properties'))]).toEqual([true, true])

    await editor.clickButton('Hide maps')
    expect([isShown(withText('Village')), isShown(withText('Tile Properties'))]).toEqual([false, true])
    await editor.clickButton('Hide details')
    expect([isShown(withText('Village')), isShown(withText('Tile Properties'))]).toEqual([false, false])

    const button = [...document.querySelectorAll('button')].find((element) => element.textContent === 'Show maps')!
    await act(async () => button.focus())
    await act(async () => button.click())
    expect(document.activeElement).toBe(button)
    expect(isShown(withText('Village'))).toBe(true)
  })

  it('remembers the state, also in the view of a map group', async () => {
    const first = await renderEditor()
    await first.editor.clickButton('Hide details')
    expect(window.localStorage.getItem(COLLAPSED_PANELS_KEY)).toBe('["right"]')

    await first.editor.clickTree('Overworld')
    expect(isShown(withText('Grid Size'))).toBe(false)
    await first.editor.clickButton('Show details')
    expect(isShown(withText('Grid Size'))).toBe(true)
    expect(window.localStorage.getItem(COLLAPSED_PANELS_KEY)).toBe('[]')
  })

  it.each(['["right"]', '"right"', '{', '[1,"up","right"]'])('starts with the stored state %s', async (stored) => {
    window.localStorage.setItem(COLLAPSED_PANELS_KEY, stored)
    const { editor } = await renderEditor()
    expect(editor.hasButton('Show details')).toBe(stored.startsWith('['))
    expect(editor.hasButton('Hide maps')).toBe(true)
  })

  it('works without storage', async () => {
    const { editor } = await renderEditor()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    await editor.clickButton('Hide maps')
    expect(editor.hasButton('Show maps')).toBe(true)
  })

  it('keeps an unsaved input', async () => {
    const { editor } = await renderEditor()
    await editor.clickTree('Overworld')
    const input = () => document.querySelector<HTMLInputElement>('input[type="number"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(), '7')
      input().dispatchEvent(new Event('input', { bubbles: true }))
    })
    await editor.clickButton('Hide details')
    await editor.clickButton('Show details')
    expect(input().value).toBe('7')
  })
})
