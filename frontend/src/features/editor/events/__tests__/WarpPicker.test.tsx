import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../__tests__/harness/canvasStub'
import { makeEvent, makeMap } from '../../__tests__/harness/fixtures'
import { EventInstanceEditor } from '../EventInstanceEditor'

it('TESS-349: picking a tile updates the warp without dropping other saved properties', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  stubCanvas()
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  const maps = [makeMap(2, 'Dungeon', { width: 5, height: 4 })]
  const event = makeEvent(1, 0, 0, { properties: {
    destination: { mapId: 2, x: 0, y: 1 }, activation: 'on_interact', custom: 'kept',
  } })
  const update = vi.fn()
  await act(() => root.render(<EventInstanceEditor event={event} mapEvents={[event]} projectItems={{ items: [], sprites: [] }}
    mapGroups={[]} maps={maps} tilesets={[]} onUpdate={update} />))
  expect(host.textContent).toContain('Dungeon · col 0, row 1')
  expect(host.querySelector('canvas')).toBeNull()
  const click = (name: string) => act(() => {
    Array.from(document.querySelectorAll('button')).find(button => button.textContent === name)!.click()
  })
  click('Edit destination')
  const canvas = document.querySelector('canvas[aria-label="Arrival tile"]')!
  act(() => { canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 70, clientY: 104 })) })
  expect(update).not.toHaveBeenCalled()
  click('Save destination')
  expect(update).toHaveBeenCalledWith(event, { ...event.properties, destination: { mapId: 2, x: 2, y: 3 } })
})
