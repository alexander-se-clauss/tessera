// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { required } from './harness/elements'
import { makeMap, OVERWORLD_ID, TERRAIN_ID, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'

const WIDTH = 5
const HEIGHT = 4
const NAMES = ['NW', 'N', 'NE', 'W', 'Village', 'E', 'SW', 'S', 'SE']
const CORNERS = ['NW', 'NE', 'SW', 'SE']

/** Has a tile in every cell, so that the preview shows which cells it cuts out. */
const filled = (width: number, height: number) => ({
  background: Array.from({ length: width * height }, (_, index) => ({ x: index % width, y: Math.floor(index / width), tilesetId: TERRAIN_ID, tileIndex: 1 })),
})

const idOf = (name: string) => 100 + NAMES.indexOf(name)

async function openGroup({ names = NAMES, width = WIDTH, height = HEIGHT } = {}) {
  const app = await renderEditor({
    data: (data) => {
      const placeOf = (name: string) => ({ mapGroupId: OVERWORLD_ID, gridCol: NAMES.indexOf(name) % 3, gridRow: Math.floor(NAMES.indexOf(name) / 3) })
      data.maps = [
        // The first one is opened.
        makeMap(VILLAGE_ID, 'Village', placeOf('Village'), filled(WIDTH, HEIGHT)),
        ...names.filter((name) => name !== 'Village').map((name) => makeMap(idOf(name), name, { ...placeOf(name), width, height }, filled(width, height))),
      ]
    },
  })
  const cellsOf = (name: string) => [...document.querySelectorAll<HTMLElement>(`[alt^="${name}-"], [aria-label^="${name}-"]`)]
  return {
    ...app,
    /** The cells of a map that its preview shows, as "x-y". */
    shown: (name: string) => cellsOf(name).map((cell) => (cell.getAttribute('alt') ?? cell.getAttribute('aria-label') ?? '').slice(name.length + 1)),
    previews: () => NAMES.filter((name) => cellsOf(name).length > 0),
    async open(name: string) {
      await act(async () => { required(cellsOf(name)[0], `preview of ${name}`).click() })
      await app.editor.wait(500)
    },
  }
}

describe('TESS-508: previews of the maps around the open one', () => {
  it('shows the nearest corner of the diagonal maps', async () => {
    const { previews, shown } = await openGroup()
    expect(previews()).toEqual(NAMES.filter((name) => name !== 'Village'))
    expect(shown('NW')).toEqual(['2-1', '3-1', '4-1', '2-2', '3-2', '4-2', '2-3', '3-3', '4-3'])
    expect(shown('NE')).toEqual(['0-1', '1-1', '2-1', '0-2', '1-2', '2-2', '0-3', '1-3', '2-3'])
    expect(shown('SW')).toEqual(['2-0', '3-0', '4-0', '2-1', '3-1', '4-1', '2-2', '3-2', '4-2'])
    expect(shown('SE')).toEqual(['0-0', '1-0', '2-0', '0-1', '1-1', '2-1', '0-2', '1-2', '2-2'])
    // The edges stay as they were.
    expect([shown('W').length, shown('N').length]).toEqual([3 * HEIGHT, 3 * WIDTH])
  })

  it('shows small maps completely, and nothing where there is no map', async () => {
    const { previews, shown } = await openGroup({ names: ['NW', 'SE'], width: 2, height: 1 })
    expect(previews()).toEqual(['NW', 'SE'])
    expect([shown('NW'), shown('SE')]).toEqual([['0-0', '1-0'], ['0-0', '1-0']])
  })

  it.each([...CORNERS, 'W', 'N'])('opens the map %s with one click and shows its own neighbors', async (name) => {
    const { api, open, previews, store } = await openGroup()
    await open(name)
    const col = NAMES.indexOf(name) % 3
    const row = Math.floor(NAMES.indexOf(name) / 3)
    expect(store.getState().editor.activeMapId).toBe(idOf(name))
    expect(previews()).toEqual(NAMES.filter((other, index) => (
      other !== name && Math.abs((index % 3) - col) <= 1 && Math.abs(Math.floor(index / 3) - row) <= 1
    )))
    expect(api.calls.filter(({ method }) => method !== 'GET')).toEqual([])
  })

  it('saves a pending edit when a corner opens another map', async () => {
    const { api, editor, open } = await openGroup()
    await editor.selectTile(2)
    await editor.click([2, 1])
    await open('SE')
    await editor.wait(AUTOSAVE_DELAY)
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toContain(`2,1:${TERRAIN_ID}/2`)
    expect(api.saves(idOf('SE'))).toEqual([])
  })
})
