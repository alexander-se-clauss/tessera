// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { FOREST_ID, TERRAIN_ID, tileImageUrl, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'

const FOREST_TILE = tileImageUrl(TERRAIN_ID, 1)

describe('context menu', () => {
  it('erases the tile of the clicked cell', async () => {
    const { api, editor } = await renderEditor()
    await editor.rightClick([1, 0])
    await editor.clickMenuItem('Erase tile')

    expect(editor.hasText('Erase tile')).toBe(false)
    expect(editor.shownTile([1, 0])).toBeNull()
    await editor.wait(AUTOSAVE_DELAY)
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual(['0,0:10/0'])
  })

  it('erases on the layer of the open tab', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTab('Collision')
    await editor.rightClick([4, 3])
    await editor.clickMenuItem('Erase tile')
    await editor.wait(AUTOSAVE_DELAY)

    expect(tilesOf(api.storedMap(VILLAGE_ID), 'collision')).toEqual([])
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual(['0,0:10/0', '1,0:10/0'])
  })

  it('deletes the event of the clicked cell on the Events tab', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTab('Events')
    await editor.rightClick([2, 2])
    await editor.clickMenuItem('Erase tile')
    await editor.wait(100)

    expect(api.requests('DELETE /api/events/500')).toHaveLength(1)
    expect(api.data.events).toEqual([])
  })

  it('TESS-74: stores the cell of "Test from here" in the map at once', async () => {
    const { api, editor } = await renderEditor()
    expect(editor.cellText([1, 1])).toBe('S')
    await editor.rightClick([3, 2])
    await editor.clickMenuItem('Test from here')

    expect(editor.cellText([3, 2])).toBe('T')
    expect(api.saves(VILLAGE_ID)).toEqual([expect.objectContaining({ spawnPoint: { x: 3, y: 2 } })])
    await editor.wait(5000)
    expect(api.storedMap(VILLAGE_ID).spawnPoint).toEqual({ x: 3, y: 2 })
  })

  it('TESS-74: clears the test position from any cell, also after the map is opened again', async () => {
    const { api, editor } = await renderEditor()
    await editor.rightClick([3, 2])
    expect(editor.hasText('Clear test position')).toBe(false)
    await editor.clickMenuItem('Test from here')
    await editor.clickText('Forest')
    await editor.wait(500)
    await editor.rightClick([0, 0])
    expect(editor.hasText('Clear test position')).toBe(false)
    await editor.clickMenuItem('Erase tile')

    await editor.clickText('Village')
    await editor.wait(500)
    expect(editor.cellText([3, 2])).toBe('T')
    await editor.rightClick([0, 0])
    await editor.clickMenuItem('Clear test position')
    expect(editor.hasText('Clear test position')).toBe(false)
    expect(editor.cellText([3, 2])).toBe('')
    expect(editor.cellText([1, 1])).toBe('S')
    expect(api.storedMap(VILLAGE_ID).spawnPoint).toBeNull()

    await editor.clickText('Forest')
    await editor.wait(500)
    await editor.clickText('Village')
    await editor.wait(500)
    expect(editor.cellText([3, 2])).toBe('')
  })

  it('TESS-53: keeps the opened map when a save of the previous one finishes later', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { delay: 500 })
    await editor.rightClick([3, 2])
    await editor.clickMenuItem('Test from here')
    await editor.clickText('Forest')
    await editor.wait(200)
    expect(editor.shownTile([0, 0])).toBe(FOREST_TILE)

    await editor.wait(400)
    expect(editor.shownTile([0, 0])).toBe(FOREST_TILE)
    expect(editor.cellText([3, 2])).not.toBe('T')
    await editor.selectTile(0)
    await editor.click([2, 0])
    await editor.wait(5000)
    expect(tilesOf(api.storedMap(FOREST_ID), 'background')).toContain('2,0:10/0')
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
  })
})

describe('map properties', () => {
  it('saves a new name together with unsaved edits', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.openMenu('Maps', 'Map Properties…')
    await editor.typeInto('Map name', '  Harbor ')
    await editor.clickButton('Save')

    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
    expect(api.storedMap(VILLAGE_ID).name).toBe('Harbor')
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual(['0,0:10/0', '1,0:10/0', '2,0:10/1'])
    await editor.wait(1000)
    expect(editor.openDialogs()).toEqual([])
    expect(editor.hasText('Harbor')).toBe(true)
    expect(editor.hasText('Village')).toBe(false)
  })

  it('renames the map after a running autosave has finished', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { delay: 2000 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(AUTOSAVE_DELAY)
    api.when('PUT /api/maps/1', {})
    await editor.openMenu('Maps', 'Map Properties…')
    await editor.typeInto('Map name', 'Harbor')
    await editor.clickButton('Save')
    await editor.wait(500)
    expect(api.saves(VILLAGE_ID).map((map) => map.name)).toEqual(['Village'])
    expect(editor.openDialogs()).toEqual(['Map Properties'])

    await editor.wait(5000)
    expect(api.saves(VILLAGE_ID).map((map) => map.name)).toEqual(['Village', 'Harbor'])
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toContain('2,0:10/1')
    expect(editor.openDialogs()).toEqual([])
    expect(editor.hasText('Harbor')).toBe(true)
  })

  it('TESS-29: shows why saving failed, keeps the input and can try again', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { status: 500 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.openMenu('Maps', 'Map Properties…')
    await editor.typeInto('Map name', 'Harbor')
    await editor.clickButton('Save')
    await editor.wait(500)

    expect(editor.openDialogs()).toEqual(['Map Properties'])
    expect(editor.hasText('Could not save the map properties. Check your connection and try again.')).toBe(true)
    expect(editor.fieldValue('Map name')).toBe('Harbor')
    expect(editor.shownTile([2, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))
    expect(api.storedMap(VILLAGE_ID).name).toBe('Village')

    api.when('PUT /api/maps/1', {})
    await editor.clickButton('Save')
    await editor.wait(5000)
    expect(editor.openDialogs()).toEqual([])
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(api.storedMap(VILLAGE_ID).name).toBe('Harbor')
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toContain('2,0:10/1')
  })

  it('TESS-29: does not show an old error when the dialog is opened again', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { status: 500 })
    await editor.openMenu('Maps', 'Map Properties…')
    await editor.typeInto('Map name', 'Harbor')
    await editor.clickButton('Save')
    await editor.wait(500)
    await editor.clickButton('Cancel')
    await editor.wait(500)
    await editor.openMenu('Maps', 'Map Properties…')
    await editor.wait(500)
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })
})

describe('deleting a map', () => {
  it('deletes the map after confirmation and opens the next one', async () => {
    const { api, editor } = await renderEditor()
    await editor.openMenu('Maps', 'Delete Map')
    expect(editor.openDialogs()).toEqual(['Delete map?'])
    expect(api.calls).toEqual([])

    await editor.clickButton('Delete map')
    await editor.wait(1000)
    expect(api.data.maps.map((map) => map.name)).toEqual(['Forest'])
    expect(editor.openDialogs()).toEqual([])
    expect(editor.shownTile([0, 0])).toBe(FOREST_TILE)
    expect(api.saves(VILLAGE_ID)).toHaveLength(0)
  })

  it('does not save a deleted map with a pending edit', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.openMenu('Maps', 'Delete Map')
    await editor.clickButton('Delete map')
    await editor.wait(5000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(0)
    expect(editor.shownTile([0, 0])).toBe(FOREST_TILE)
  })

  it('keeps the map when the deletion is cancelled', async () => {
    const { api, editor } = await renderEditor()
    await editor.openMenu('Maps', 'Map Properties…')
    await editor.clickButton('Delete')
    await editor.clickButton('Cancel')
    await editor.wait(1000)

    expect(editor.openDialogs()).toEqual(['Map Properties'])
    expect(api.calls).toEqual([])
  })

  it('shows the empty state after the last map was deleted', async () => {
    const { editor } = await renderEditor({ data: (data) => { data.maps.pop() } })
    await editor.openMenu('Maps', 'Delete Map')
    await editor.clickButton('Delete map')
    await editor.wait(1000)

    expect(editor.hasText('Select or create a map')).toBe(true)
  })

  it('TESS-29: shows that the deletion failed, keeps the map and can try again', async () => {
    const { api, editor } = await renderEditor()
    api.when('DELETE /api/maps/1', { status: 500 })
    await editor.openMenu('Maps', 'Delete Map')
    await editor.clickButton('Delete map')
    await editor.wait(1000)

    expect(editor.openDialogs()).toEqual(['Delete map?'])
    expect(editor.hasText('Could not delete the map. Check your connection and try again.')).toBe(true)
    expect(editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 0))

    api.when('DELETE /api/maps/1', {})
    await editor.clickButton('Delete map')
    await editor.wait(1000)
    expect(editor.openDialogs()).toEqual([])
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(editor.shownTile([0, 0])).toBe(FOREST_TILE)
  })
})
