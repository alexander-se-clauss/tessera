// @vitest-environment happy-dom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { EventTool } from '../../../model/types'
import { EventsPalette } from '../EventsPalette'

const TOOLS: Array<[string, EventTool]> = [
  ['Game Start', 'game_start'], ['Warp', 'warp'], ['Trigger', 'trigger'],
  ['Checkpoint', 'checkpoint'], ['Message', 'message'], ['Game End', 'game_end'],
]
const TRANSITION = 500
const onSelect = vi.fn()

function Palette() {
  const [selected, setSelected] = useState<EventTool | null>(null)
  return <EventsPalette selectedEventTypeForPlacement={selected} onSelectEventType={(type) => { onSelect(type); setSelected(type) }} />
}

async function render() {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  await act(() => root.render(<Palette />))
  const buttons = [...host.querySelectorAll('button')]
  return {
    host,
    buttons,
    button: (name: string) => buttons.find((button) => button.getAttribute('aria-label') === name)!,
    pressed: () => buttons.filter((button) => button.getAttribute('aria-pressed') === 'true').map((button) => button.getAttribute('aria-label')),
  }
}
const wait = () => act(() => vi.advanceTimersByTimeAsync(TRANSITION))
const tooltip = () => document.querySelector('[role="tooltip"]')?.textContent ?? null

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  onSelect.mockClear()
})

describe('TESS-437: icons for the event tools', () => {
  it('shows a different icon with a name for each tool and no text', async () => {
    const { host, buttons } = await render()
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(TOOLS.map(([label]) => label))
    expect(new Set(buttons.map((button) => button.querySelector('svg')?.innerHTML)).size).toBe(TOOLS.length)
    expect(host.textContent).toBe('')
  })

  it.each(TOOLS)('shows "%s" on hover', async (label) => {
    const { button } = await render()
    await act(async () => { button(label).dispatchEvent(new MouseEvent('mouseover', { bubbles: true })) })
    await wait()
    expect(tooltip()).toBe(label)
  })

  it.each(TOOLS)('shows "%s" on keyboard focus', async (label) => {
    const { button } = await render()
    const target = button(label)
    // happy-dom does not know whether the focus came from the keyboard.
    vi.spyOn(target, 'matches').mockReturnValue(true)
    await act(async () => { target.focus() })
    await wait()
    expect(tooltip()).toBe(label)
  })

  it('moves the active state to the clicked tool', async () => {
    const { button, pressed } = await render()
    expect(pressed()).toEqual([])
    for (const [label, type] of TOOLS) {
      await act(async () => { button(label).click() })
      expect(onSelect).toHaveBeenLastCalledWith(type)
      expect(pressed()).toEqual([label])
    }
  })

  it('has native buttons in the tab order, so that Enter and Space select', async () => {
    const { buttons } = await render()
    expect(buttons.every((button) => button.type === 'button' && button.tabIndex === 0 && !button.disabled)).toBe(true)
  })
})
