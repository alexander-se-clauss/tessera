// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import { EditorTools } from '../EditorTools'

const props = {
  drawMode: 'single' as const, showGrid: false, gameRunning: false, gamePaused: false, playBlockedReason: null, playMessage: null,
  onSelectDrawMode: vi.fn(), onToggleGrid: vi.fn(), onPlayPause: vi.fn(),
}

async function render(changes: Partial<Parameters<typeof EditorTools>[0]> = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  await act(() => root.render(<EditorTools {...props} {...changes} />))
  return [...host.querySelectorAll('button')]
}
const names = (buttons: Element[]) => buttons.map((button) => button.getAttribute('aria-label'))

test('shows only tools that work, all reachable with Tab', async () => {
  const buttons = await render()
  expect(names(buttons)).toEqual(['Select', 'Brush', 'Eraser', 'Rect', 'Grid', 'Play'])
  expect(buttons.every((button) => !button.disabled && button.tabIndex === 0)).toBe(true)
})

test('exposes which tools are on', async () => {
  const pressed = (buttons: Element[]) => names(buttons.filter((button) => button.getAttribute('aria-pressed') === 'true'))
  expect(pressed(await render())).toEqual(['Brush'])
  expect(pressed(await render({ drawMode: 'erase', showGrid: true }))).toEqual(['Eraser', 'Grid'])
})

test('stays usable without an entry point and shows Pause while the preview runs', async () => {
  const play = (await render({ playBlockedReason: 'Create a map first.' })).at(-1)!
  await act(() => play.click())
  expect(props.onPlayPause).toHaveBeenCalledOnce()
  expect(names(await render({ gameRunning: true })).at(-1)).toBe('Pause')
  expect(names(await render({ gameRunning: true, gamePaused: true })).at(-1)).toBe('Play')
})
