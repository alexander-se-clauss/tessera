// @vitest-environment happy-dom
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EntryPoint, GameMap } from '../model/types'
import { required } from './harness/elements'
import { type EditorData, TERRAIN_ID, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'

type Launch = { map: GameMap; spawnPoint: Omit<EntryPoint, 'mapId'> }
const launches: Launch[] = []
vi.mock('../preview/components/GameOverlay', () => ({
  GameOverlay: (launch: Launch) => {
    launches.push(launch)
    return null
  },
}))
beforeEach(() => { launches.length = 0 })

async function openMap(data?: (data: EditorData) => void) {
  const app = await renderEditor({ data })
  const { api, editor } = app
  const grid = () => required(document.querySelector<HTMLElement>('[role="grid"]'), 'map')
  await act(async () => grid().focus())
  return {
    ...app,
    grid,
    /** Presses the keys on the element with the focus, as a browser does. */
    async press(...keys: Array<string | [key: string, init: KeyboardEventInit]>) {
      for (const entry of keys) {
        const [key, init] = typeof entry === 'string' ? [entry, {}] : entry
        const target = document.activeElement!
        await act(async () => {
          const isUnhandled = target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }))
          // MUI turns the keys into a click on elements that are no buttons.
          if (isUnhandled && key === 'Enter' && target instanceof HTMLButtonElement) target.click()
        })
        await editor.wait(50)
      }
    },
    menu: () => [...document.querySelectorAll('[role="menuitem"]')].map(({ textContent }) => textContent),
    save: async () => {
      await editor.wait(AUTOSAVE_DELAY + 500)
      return api.storedMap(VILLAGE_ID)
    },
  }
}

const MENU: [string, KeyboardEventInit] = ['F10', { shiftKey: true }]

describe('TESS-341: the map without a mouse', () => {
  it('paints and erases the cell of the cursor', async () => {
    const { api, editor, grid, press, save } = await openMap()
    const before = tilesOf(api.storedMap(VILLAGE_ID), 'background')
    await editor.selectTile(1)
    await act(async () => grid().focus())
    await press('ArrowRight', 'ArrowRight', 'ArrowDown', 'Enter', 'ArrowRight', ' ')
    expect(tilesOf(await save(), 'background')).toEqual([...before, `2,1:${TERRAIN_ID}/1`, `3,1:${TERRAIN_ID}/1`].sort())

    await editor.selectTool('Eraser')
    await act(async () => grid().focus())
    await press('Enter')
    expect(tilesOf(await save(), 'background')).toEqual([...before, `2,1:${TERRAIN_ID}/1`].sort())

    // The mouse only hovers. No button is pressed.
    await editor.moveTo([4, 2])
    expect(tilesOf(await save(), 'background')).toEqual([...before, `2,1:${TERRAIN_ID}/1`].sort())
  })

  it('selects an object, and its menu deletes only on request', async () => {
    const { editor, grid, menu, press, save, store } = await openMap()
    await editor.selectTab('Objects')
    await editor.selectTool('Select')
    await act(async () => grid().focus())
    await press('ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'Enter')
    expect(store.getState().editor.selectedObjectId).toBe('crate-1')

    await press(MENU)
    expect(menu()).toEqual(['Test from here', 'Erase tile'])
    await press('Escape')
    expect(menu()).toEqual([])
    expect((await save()).objects).toHaveLength(2)

    await press(MENU, 'ArrowDown', 'Enter')
    expect((await save()).objects.map(({ id }) => id)).toEqual(['table-1'])
  })

  it('starts the preview from the cell, and returns the focus to the map', async () => {
    const { grid, menu, press, save } = await openMap()
    await press('ArrowRight', 'ArrowDown', 'ArrowDown', MENU)
    expect(launches).toEqual([])
    expect(document.activeElement?.textContent).toBe('Test from here')
    await press('Enter')
    expect(menu()).toEqual([])
    expect(document.activeElement).toBe(grid())
    expect((await save()).spawnPoint).toMatchObject({ x: 1, y: 2 })

    await press('F10')
    expect(launches.at(-1)?.spawnPoint).toMatchObject({ x: 1, y: 2 })
  })
})
