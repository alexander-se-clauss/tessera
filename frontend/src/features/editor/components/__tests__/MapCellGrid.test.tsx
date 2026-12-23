import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import { stubCanvas } from '../../__tests__/harness/canvasStub'
import { makeComposedTileset, makeMap, TERRAIN_ID } from '../../__tests__/harness/fixtures'
import type { TileCell } from '../../model/types'
import { MapCellGrid } from '../MapCellGrid'

const noop = () => {}
const tilesets = [makeComposedTileset(TERRAIN_ID, 'Terrain', ['0,0', '1,0'], [])]
const tile = (x: number, tileIndex: number): TileCell => ({ x, y: 0, tilesetId: TERRAIN_ID, tileIndex })

async function renderGrid() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  const { drawnOn } = stubCanvas()
  const images = vi.fn()
  vi.stubGlobal('Image', class extends window.Image {
    constructor() {
      super()
      images()
    }
  })

  const show = (tiles: TileCell[]) => act(async () => root.render(
    <MapCellGrid
      activeMap={makeMap(1, 'Map', { width: 3, height: 1 }, { background: tiles })} tilesets={tilesets} activeTab="background"
      drawMode="single" showGrid selectedCell={null} normalizedArea={null} wiredObjectIds={new Set()} selectedObjectId={null} events={[]} objectTypes={[]}
      spawnPoint={null} temporaryEntryPoint={null}
      onCellMouseDown={noop} onCellHover={noop} onMapLeave={noop} onCellMouseUp={noop}
    />,
  ))
  await show([tile(0, 0), tile(1, 0), tile(2, 1)])
  const canvases = [...host.querySelectorAll('canvas')]
  /** Images drawn on each canvas since the last call. */
  const takeDraws = () => canvases.map((canvas) => drawnOn(canvas).splice(0).length)
  return { host, images, show, takeDraws }
}

test('TESS-63: loads an image once for all tiles, and not again while hovering', async () => {
  const { host, images, takeDraws } = await renderGrid()
  expect(images).toHaveBeenCalledTimes(1)
  expect(takeDraws()).toEqual([1, 1, 1])

  for (const cell of host.querySelectorAll('[data-cx]')) {
    await act(async () => { cell.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })) })
    expect(getComputedStyle(cell).outline).toContain('1px')
  }
  expect(images).toHaveBeenCalledTimes(1)
  expect(takeDraws()).toEqual([0, 0, 0])
})

test('TESS-63: redraws only the changed tile', async () => {
  const { show, takeDraws } = await renderGrid()
  takeDraws()
  await show([tile(0, 0), tile(1, 1), tile(2, 1)])
  expect(takeDraws()).toEqual([0, 1, 0])
})
