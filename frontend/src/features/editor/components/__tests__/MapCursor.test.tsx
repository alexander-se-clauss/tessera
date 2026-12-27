// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { MapCursor } from '../MapCursor'

async function renderCursor(size = { width: 3, height: 2 }) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const scrolledTo: Array<string | undefined> = []
  const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (this: HTMLElement) {
    scrolledTo.push(`${this.dataset.cx},${this.dataset.cy}`)
  })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    host.remove()
    scrollIntoView.mockRestore()
    vi.unstubAllGlobals()
  })
  const onUseCell = vi.fn()
  const onOpenCellMenu = vi.fn()
  const renderCells = vi.fn()
  function Cells() {
    renderCells()
    return Array.from({ length: size.width * size.height }, (_, index) => (
      <div key={index} data-cx={index % size.width} data-cy={Math.floor(index / size.width)}><input /></div>
    ))
  }
  const cells = <Cells />
  const show = (map: { width: number; height: number }) => act(async () => root.render(
    <MapCursor map={{ name: 'Village', ...map }} onUseCell={onUseCell} onOpenCellMenu={onOpenCellMenu}>{cells}</MapCursor>,
  ))
  await show(size)
  const grid = host.querySelector<HTMLElement>('[role="grid"]')!
  const cursor = host.querySelector<HTMLElement>('[data-testid="map-cursor"]')!
  return {
    grid, cursor, show, onUseCell, onOpenCellMenu, renderCells, scrolledTo,
    focus: () => act(async () => grid.focus()),
    async press(key: string, init: KeyboardEventInit = {}, target: Element = grid) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
      await act(async () => { target.dispatchEvent(event) })
      return event.defaultPrevented
    },
    place: () => [cursor.getAttribute('aria-label'), cursor.style.backgroundPosition],
  }
}

describe('TESS-341: the cell cursor', () => {
  it('is the only Tab stop of the map, and names its cell', async () => {
    const { grid, cursor, focus, place } = await renderCursor()
    expect([grid.tabIndex, grid.getAttribute('aria-label')]).toEqual([0, 'Map Village'])
    expect(grid.getAttribute('aria-activedescendant')).toBe(cursor.id)
    expect(cursor.style.visibility).toBe('hidden')
    await focus()
    expect(cursor.style.visibility).toBe('visible')
    expect(place()).toEqual(['Column 0, row 0', '0px 0px'])
  })

  it('moves with the arrow keys, scrolls into view and stops at the edges', async () => {
    const { focus, place, press, scrolledTo } = await renderCursor()
    await focus()
    for (const [key, name] of [
      ['ArrowUp', 'Column 0, row 0'], ['ArrowLeft', 'Column 0, row 0'],
      ['ArrowRight', 'Column 1, row 0'], ['ArrowRight', 'Column 2, row 0'], ['ArrowRight', 'Column 2, row 0'],
      ['ArrowDown', 'Column 2, row 1'], ['ArrowDown', 'Column 2, row 1'], ['ArrowLeft', 'Column 1, row 1'],
    ]) {
      expect(await press(key)).toBe(true)
      expect(place()[0]).toBe(name)
    }
    expect(place()).toEqual(['Column 1, row 1', '44px 44px'])
    expect(scrolledTo).toEqual(['0,0', '1,0', '2,0', '2,1', '1,1'])
  })

  it('renders no cell when it moves', async () => {
    const { focus, press, renderCells } = await renderCursor({ width: 30, height: 30 })
    await focus()
    for (let step = 0; step < 20; step += 1) await press('ArrowRight')
    expect(renderCells).toHaveBeenCalledTimes(1)
  })

  it.each(['Enter', ' '])('uses the tool with "%s", once per press', async (key) => {
    const { onUseCell, press } = await renderCursor()
    await press('ArrowRight')
    expect(await press(key)).toBe(true)
    await press(key, { repeat: true })
    expect(onUseCell.mock.calls).toEqual([[1, 0]])
  })

  it.each([['ContextMenu', {}], ['F10', { shiftKey: true }]])('opens the menu with %s %o', async (key, init) => {
    const { onOpenCellMenu, press } = await renderCursor()
    await press('ArrowDown')
    expect(await press(key, init)).toBe(true)
    expect(onOpenCellMenu.mock.calls).toEqual([[expect.any(Number), expect.any(Number), 0, 1]])
  })

  it('leaves other keys, shortcuts and controls inside of the map alone', async () => {
    const { grid, onUseCell, onOpenCellMenu, place, press } = await renderCursor()
    const input = grid.querySelector('input')!
    const handled = [
      await press('F10'), await press('Tab'), await press('ArrowRight', { metaKey: true }), await press('ArrowRight', { altKey: true }),
      await press('ArrowRight', {}, input), await press('Enter', {}, input),
    ]
    expect(handled).toEqual([false, false, false, false, false, false])
    expect(place()[0]).toBe('Column 0, row 0')
    expect(onUseCell).not.toHaveBeenCalled()
    expect(onOpenCellMenu).not.toHaveBeenCalled()
  })

  it('hides while the mouse is used, and continues at the clicked cell', async () => {
    const { cursor, focus, grid, place, press } = await renderCursor()
    await focus()
    await act(async () => { grid.querySelector('[data-cx="1"][data-cy="1"]')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) })
    expect(cursor.style.visibility).toBe('hidden')
    await press('ArrowRight')
    expect(cursor.style.visibility).toBe('visible')
    expect(place()[0]).toBe('Column 2, row 1')
  })

  it('stays on a map that became smaller', async () => {
    const { place, press, show } = await renderCursor()
    await press('ArrowRight')
    await press('ArrowRight')
    await show({ width: 2, height: 1 })
    expect(place()[0]).toBe('Column 1, row 0')
  })
})
