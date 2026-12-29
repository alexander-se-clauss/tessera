// @vitest-environment happy-dom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { EventTool } from '../../../model/types'
import { EventsPalette } from '../EventsPalette'

const TOOLS: Array<[string, EventTool]> = [
  ['Game Start', 'game_start'], ['Warp', 'warp'], ['Trigger', 'trigger'],
  ['Checkpoint', 'checkpoint'], ['Message', 'message'], ['Sound', 'sound'], ['Story', 'advance_story'], ['Game End', 'game_end'],
]
const onSelect = vi.fn()

function Palette({ hasStory = true }) {
  const [selected, setSelected] = useState<EventTool | null>(null)
  return <EventsPalette hasStory={hasStory} selectedEventTypeForPlacement={selected} onSelectEventType={(type) => { onSelect(type); setSelected(type) }} />
}

async function render(hasStory?: boolean) {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  await act(() => root.render(<Palette hasStory={hasStory} />))
  const buttons = [...host.querySelectorAll('button')]
  return {
    buttons,
    button: (name: string) => buttons.find((button) => button.getAttribute('aria-label') === name)!,
    pressed: () => buttons.filter((button) => button.getAttribute('aria-pressed') === 'true').map((button) => button.getAttribute('aria-label')),
  }
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  onSelect.mockClear()
})

describe('TESS-447: tiles for the event tools', () => {
  it('shows a different icon above the name of each tool, without a tooltip that repeats it', async () => {
    const { buttons } = await render()
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(TOOLS.map(([label]) => label))
    expect(buttons.map((button) => button.textContent)).toEqual(TOOLS.map(([label]) => label))
    expect(new Set(buttons.map((button) => button.querySelector('svg')?.innerHTML)).size).toBe(TOOLS.length)
    expect(buttons.some((button) => button.title)).toBe(false)
  })

  it('TESS-495: offers no story event without named phases', async () => {
    const { buttons } = await render(false)
    expect(buttons.map((button) => button.textContent)).toEqual(TOOLS.map(([label]) => label).filter((label) => label !== 'Story'))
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
