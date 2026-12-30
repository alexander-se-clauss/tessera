import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../__tests__/harness/canvasStub'
import { makeEvent, makeMap } from '../../__tests__/harness/fixtures'
import type { GameMap, MapEvent } from '../../model/types'
import { EventInstanceEditor } from '../EventInstanceEditor'

async function openDialog(maps: GameMap[], properties: MapEvent['properties'], frame?: { width: number; height: number }) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  stubCanvas()
  if (frame) {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(frame.width)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(frame.height)
  }
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  const event = makeEvent(1, 0, 0, { properties })
  const update = vi.fn()
  await act(() => root.render(<EventInstanceEditor spokenIds={new Set()} storyPhases={[]} event={event} mapEvents={[event]} projectItems={{ items: [], sprites: [] }}
    mapGroups={[]} maps={maps} tilesets={[]} position={null} onUpdate={update} />))
  expect(document.querySelector('canvas')).toBeNull()
  const click = (name: string) => act(() => {
    Array.from(document.querySelectorAll('button')).find((button) => button.textContent === name)!.click()
  })
  click('Edit destination')
  const canvas = () => document.querySelector<HTMLCanvasElement>('canvas[aria-label="Arrival tile"]')!
  const pick = (clientX: number, clientY: number) => act(() => { canvas().dispatchEvent(new MouseEvent('click', { bubbles: true, clientX, clientY })) })
  return { canvas, click, event, host, pick, update }
}

const dungeon = makeMap(2, 'Dungeon', { width: 5, height: 4 })

it('TESS-349: picking a tile updates the warp without dropping other saved properties', async () => {
  const { click, event, host, pick, update } = await openDialog([dungeon], { destination: { mapId: 2, x: 0, y: 1 }, activation: 'on_interact', custom: 'kept' })
  expect(host.textContent).toContain('Dungeoncol 0, row 1')
  pick(70, 104)
  expect(update).not.toHaveBeenCalled()
  click('Save destination')
  expect(update).toHaveBeenCalledWith(event, { ...event.properties, destination: { mapId: 2, x: 2, y: 3 } })
})

it.each([
  ['shows a small map as large as it fits', dungeon, 112],
  ['does not enlarge a tiny map without limit', makeMap(2, 'Closet', { width: 2, height: 2 }), 128],
  ['keeps the tiles of a large map large enough to click', makeMap(2, 'Plains', { width: 64, height: 48 }), 32],
])('TESS-445: %s, and finds the clicked tile', async (_name, map, scale) => {
  const { canvas, click, event, pick, update } = await openDialog([map], { destination: { mapId: 2, x: 0, y: 0 } }, { width: 800, height: 500 })
  expect([canvas().width, canvas().height]).toEqual([map.width * scale, map.height * scale])
  pick(scale + 1, scale * 2 - 1)
  click('Save destination')
  expect(update).toHaveBeenCalledWith(event, { destination: { mapId: 2, x: 1, y: 1 }, activation: 'on_enter' })
})
