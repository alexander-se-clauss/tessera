// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { makePng } from './harness/canvasStub'
import { makeSourceImage, PROJECT_ID } from './harness/fixtures'
import { clearActiveTileset } from '../model/editorSlice'
import { openImport, openWithImage, OUTDOOR_ID, PUT_GROUPS, reopen, setupTilesets, type TilesetOptions } from './harness/tilesetDialog'

const TILES = makePng('tiles.png')
const ASSIGN = `POST /api/tilesets/${OUTDOOR_ID}/groups/ground/tiles`
const STORE_IMAGE = `POST /api/projects/${PROJECT_ID}/source-images`
const NO_IMAGES = 'No images yet. Upload a PNG to cut tiles from it.'
const NO_PNG = 'The uploaded file is not a valid PNG image.'

describe('source image', () => {
  it('starts without an image, and without a tileset if none is active', async () => {
    const { dialog, store } = await setupTilesets()
    await act(async () => { store.dispatch(clearActiveTileset()) })
    await dialog.openImport()
    expect(dialog.hasText(NO_IMAGES)).toBe(true)
    expect(dialog.hasText('Select a tileset to edit.')).toBe(true)
  })

  it('shows the image and selects a region of one tile at any pixel', async () => {
    const { changes, dialog } = await openWithImage()
    expect(dialog.hasText('tiles.png')).toBe(true)
    await dialog.click('Snap to grid')
    await dialog.hoverSource([20, 3])
    expect(dialog.hoveredRegion()).toBe('20,3 16x16')
    await dialog.clickSource([20, 3])
    expect(dialog.selectedRegions()).toEqual(['20,3 16x16'])
    expect(changes()).toEqual([])
  })

  it('selects the tile of the grid below the pointer, also after zooming and moving the image', async () => {
    const { dialog } = await openWithImage()
    await dialog.hoverSource([20, 3])
    expect(dialog.hoveredRegion()).toBe('16,0 16x16')
    for (const point of [[16, 16], [24, 20], [31, 31]] as const) {
      await dialog.clickSource(point)
      expect(dialog.selectedRegions()).toEqual(['16,16 16x16'])
      await dialog.click('Clear selection')
    }
    await dialog.click('Zoom in')
    await dialog.click('Pan')
    await dialog.dragSource([0, 0], [10, 6])
    await dialog.click('Pan')
    await dialog.clickSource([31, 31])
    expect(dialog.selectedRegions()).toEqual(['16,16 16x16'])
  })

  it('snaps to the grid again after the dialog was opened again, but keeps the setting for another image', async () => {
    const { dialog } = await openWithImage()
    await dialog.click('Snap to grid')
    await dialog.chooseFile(makePng('other.png'))
    await dialog.clickSource([20, 3])
    expect(dialog.selectedRegions()).toEqual(['20,3 16x16'])
    await reopen({ dialog })
    await dialog.chooseFile(TILES)
    await dialog.clickSource([20, 3])
    expect(dialog.selectedRegions()).toEqual(['16,0 16x16'])
  })

  it.each([false, true])('replaces the selection, and removes it with a second click (StrictMode: %s)', async (strict) => {
    const { dialog } = await openWithImage({ strict })
    await dialog.clickSource([0, 0])
    await dialog.clickSource([16, 0])
    expect(dialog.selectedRegions()).toEqual(['16,0 16x16'])
    await dialog.clickSource([16, 0])
    expect(dialog.selectedRegions()).toEqual([])
  })

  it('selects several tiles with the matrix', async () => {
    const { dialog } = await openWithImage()
    await dialog.setMatrix(2, 2)
    await dialog.clickSource([40, 5])
    expect(dialog.selectedRegions()).toEqual(['32,0 16x16', '48,0 16x16', '32,16 16x16', '48,16 16x16'])
  })

  it.each([[0, 40, '1x32'], [-2, 3, '1x3']])('limits a matrix of %i x %i to %s', async (columns, rows, matrix) => {
    const { dialog } = await openWithImage()
    await dialog.setMatrix(columns, rows)
    expect(dialog.matrix()).toBe(matrix)
  })

  describe('TESS-339: dragging', () => {
    const BLOCK = ['16,0 16x16', '32,0 16x16', '16,16 16x16', '32,16 16x16']

    it.each([
      ['right and down', [20, 4], [40, 20]], ['left and up', [40, 20], [20, 4]], ['right and up', [20, 20], [40, 4]], ['left and down', [40, 4], [20, 20]],
    ] as const)('selects the rectangle to the %s', async (_, from, to) => {
      const { dialog } = await openWithImage()
      await dialog.dragSource(from, to)
      expect(dialog.selectedRegions()).toEqual(BLOCK)
      expect(dialog.hoveredRegion()).toBeNull()
      // The same drag again does not clear it, unlike a click.
      await dialog.dragSource(from, to)
      expect(dialog.selectedRegions()).toEqual(BLOCK)
    })

    it('selects up to the edge when it ends outside of the image', async () => {
      const { dialog } = await openWithImage()
      await dialog.dragSource([40, 20], [500, -300])
      expect(dialog.selectedRegions()).toEqual(['32,0 16x16', '48,0 16x16', '32,16 16x16', '48,16 16x16'])
    })

    it('follows zoom and pan', async () => {
      const { dialog } = await openWithImage()
      await dialog.click('Zoom in')
      await dialog.click('Pan')
      await dialog.dragSource([0, 0], [10, 6])
      await dialog.click('Pan')
      await dialog.dragSource([20, 4], [40, 20])
      expect(dialog.selectedRegions()).toEqual(BLOCK)
    })

    it('starts at the pixel without the grid', async () => {
      const { dialog } = await openWithImage()
      await dialog.click('Snap to grid')
      await dialog.dragSource([5, 3], [30, 10])
      expect(dialog.selectedRegions()).toEqual(['5,3 16x16', '21,3 16x16'])
    })

    it('does not use "Tiles per click", which a click still does', async () => {
      const { dialog } = await openWithImage()
      await dialog.setMatrix(3, 1)
      await dialog.dragSource([0, 0], [16, 0])
      expect(dialog.selectedRegions()).toEqual(['0,0 16x16', '16,0 16x16'])
      await dialog.clickSource([0, 16])
      expect(dialog.selectedRegions()).toEqual(['0,16 16x16', '16,16 16x16', '32,16 16x16'])
    })

    it('Shift and a click select the rectangle from the last click', async () => {
      const { dialog } = await openWithImage()
      await dialog.clickSource([20, 4])
      await dialog.clickSource([40, 20], { shiftKey: true })
      expect(dialog.selectedRegions()).toEqual(BLOCK)
      await dialog.clickSource([0, 0], { shiftKey: true })
      expect(dialog.selectedRegions().sort()).toEqual(['0,0 16x16', '16,0 16x16'])
    })
  })

  it('moves the image in pan mode without selecting anything', async () => {
    const { dialog } = await openWithImage()
    expect(dialog.view()).toBe('-8,-4 25%')
    await dialog.click('Pan')
    await dialog.dragSource([0, 0], [16, 8])
    expect(dialog.view()).toBe('-4,-2 25%')
    expect(dialog.selectedRegions()).toEqual([])
    await dialog.click('Fit to view')
    expect(dialog.view()).toBe('-8,-4 25%')
  })

  it('zooms', async () => {
    const { dialog } = await openWithImage()
    await dialog.click('Zoom in')
    expect(dialog.view()).toBe('-16,-8 50%')
    expect(dialog.hasText('50%')).toBe(true)
    await dialog.clickSource([16, 16])
    expect(dialog.selectedRegions()).toEqual(['16,16 16x16'])
    await dialog.click('Zoom out')
    expect(dialog.view()).toBe('-8,-4 25%')
  })

  it('is stored once, also when it is chosen again', async () => {
    const { api, dialog } = await openWithImage()
    await dialog.chooseFile(makePng('other.png'))
    await dialog.chooseFile(TILES)
    expect(dialog.hasText('tiles.png')).toBe(true)
    expect(api.requests(STORE_IMAGE)).toEqual([{ file: 'tiles.png' }, { file: 'other.png' }, { file: 'tiles.png' }])
    expect(api.data.sourceImages.map((image) => image.fileName)).toEqual(['other.png', 'tiles.png'])
  })

  it('reports an image that could not be stored', async () => {
    const { api, dialog } = await openImport()
    api.when(STORE_IMAGE, { status: 400, body: { message: NO_PNG } })
    await dialog.chooseFile(makePng('broken.png'))
    expect(dialog.error()).toBe(NO_PNG)
    expect(dialog.hasText('Source image')).toBe(true)
  })

  it('is empty again after closing', async () => {
    const { dialog } = await openWithImage()
    await dialog.clickSource([0, 0])
    await dialog.close()
    await dialog.openImport()
    expect(dialog.hasText('Source image')).toBe(true)
    expect(dialog.selectedTileset()).not.toBe('Outdoor')
  })
})

describe('stored source images', () => {
  const LIST = `GET /api/projects/${PROJECT_ID}/source-images`
  const withImages = (options: TilesetOptions = {}): TilesetOptions => ({ ...options, sourceImages: [makeSourceImage(91, 'other.png'), makeSourceImage(90, 'tiles.png')] })

  it('assigns a tile of a stored image without a file', async () => {
    const { api, changes, dialog } = await openImport(withImages())
    expect(dialog.storedImages()).toEqual(['other.png 64 x 32 px', 'tiles.png 64 x 32 px'])
    await dialog.chooseImage('tiles.png')
    await dialog.clickSource([32, 0])
    await dialog.addSelected()
    expect(changes()).toEqual([ASSIGN, PUT_GROUPS])
    expect(api.requests(STORE_IMAGE)).toEqual([])
    expect(api.requests(ASSIGN)).toMatchObject([{ tile: { source: { imageId: 90, x: 32, y: 0 } } }])
    expect(dialog.layout()[1]).toBe('tiles.png@32,0 | -')
  })

  it('selects the stored image when a known file is uploaded', async () => {
    const { dialog } = await openImport(withImages())
    await dialog.chooseFile(TILES)
    expect(dialog.hasText('tiles.png')).toBe(true)
    await dialog.clickText('Change image')
    expect(dialog.storedImages()).toEqual(['other.png 64 x 32 px', 'tiles.png 64 x 32 px'])
  })

  it('shows a new image first', async () => {
    const { dialog } = await openImport(withImages())
    await dialog.chooseFile(makePng('larger.png'))
    await dialog.clickSource([0, 0])
    await dialog.clickText('Change image')
    expect(dialog.storedImages()?.[0]).toBe('larger.png 64 x 64 px')
    await dialog.chooseImage('other.png')
    expect(dialog.selectedRegions()).toEqual([])
  })

  it('loads a failed list again', async () => {
    const { api, dialog } = await openImport(withImages({ api: (mock) => mock.when(LIST, { status: 500 }) }))
    expect(dialog.hasText('Could not load the images of this project.')).toBe(true)
    api.when(LIST, {})
    await dialog.clickText('Load again')
    expect(dialog.storedImages()).toHaveLength(2)
  })

  it('says that an image cannot be loaded', async () => {
    const { dialog } = await openImport(withImages())
    await dialog.failImage('tiles.png')
    expect(dialog.hasText('No preview')).toBe(true)
    await dialog.chooseImage('tiles.png')
    await dialog.failImage()
    expect(dialog.hasText('This image cannot be loaded. Choose another one, or upload it again.')).toBe(true)
    await dialog.clickText('Change image')
    await dialog.chooseImage('other.png')
    await dialog.clickSource([0, 0])
    expect(dialog.addAction()).toBe('Add to Ground')
  })

  it('starts with the image of the selected tile', async () => {
    const { dialog } = await openImport(withImages())
    await dialog.chooseImage('tiles.png')
    await dialog.clickSource([32, 0])
    await dialog.addSelected()
    await dialog.close()

    await dialog.openEdit('Outdoor')
    await dialog.selectTile([0, 0])
    await dialog.clickText('Add tiles from image')
    expect(dialog.storedImages()).toHaveLength(2)
    await dialog.click('Close source image')
    await dialog.selectTile([0, 1])
    await dialog.clickText('Add tiles from image')
    expect(dialog.hasText('tiles.png')).toBe(true)
    await dialog.clickSource([0, 0])
    expect(dialog.selectedRegions()).toEqual(['0,0 16x16'])
  })
})
