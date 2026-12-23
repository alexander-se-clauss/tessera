// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { FOREST_ID, TERRAIN_ID, tileImageUrl, VILLAGE_ID } from './harness/fixtures'
import { renderEditor, tilesOf } from './harness/renderEditor'

// happy-dom does not load images, so the preview opens but never starts the engine.
const CLOSE_PREVIEW = '×'

describe('starting the preview', () => {
  it('starts on the open map when it has the entry point', async () => {
    const { editor } = await renderEditor()
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(false)
    await editor.clickButton('Play')

    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
    expect(editor.hasButton('Pause')).toBe(true)

    await editor.clickButton(CLOSE_PREVIEW)
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(false)
    expect(editor.hasButton('Play')).toBe(true)
  })

  it('starts and pauses with F10 and closes with Escape', async () => {
    const { editor } = await renderEditor()
    await editor.pressKey('F10')
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
    expect(editor.hasButton('Pause')).toBe(true)

    await editor.pressKey('F10')
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
    expect(editor.hasButton('Play')).toBe(true)

    await editor.pressKey('Escape')
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(false)
  })

  it('opens the map with the entry point first when another map is open', async () => {
    const { api, editor } = await renderEditor({
      data: (data) => { data.projects[0].entryPoint = { mapId: FOREST_ID, x: 1, y: 1 } },
    })
    api.when('GET /api/maps/2', { delay: 300 })
    await editor.clickButton('Play')
    await editor.wait(200)
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(false)

    await editor.wait(200)
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
    expect(editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))
  })

  it('cancels Play when the entry map is missing', async () => {
    const { editor } = await renderEditor({
      data: (data) => { data.projects[0].entryPoint = { mapId: 999, x: 1, y: 1 } },
    })
    await editor.clickButton('Play')
    await editor.wait(500)
    await editor.rightClick([3, 2])
    await editor.clickMenuItem('Test from here')
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(false)

    await editor.clickButton('Play')
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
  })

  it('TESS-49: saves a pending edit when the preview opens another map', async () => {
    const { api, editor } = await renderEditor({
      data: (data) => { data.projects[0].entryPoint = { mapId: FOREST_ID, x: 1, y: 1 } },
    })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.clickButton('Play')
    await editor.wait(5000)

    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual(['0,0:10/0', '1,0:10/0', '2,0:10/1'])
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  it('prefers the "Test from here" cell of the open map to the entry point of the project', async () => {
    const { editor } = await renderEditor({
      data: (data) => {
        data.projects[0].entryPoint = { mapId: FOREST_ID, x: 1, y: 1 }
        data.maps[0].spawnPoint = { x: 2, y: 2 }
      },
    })
    await editor.clickButton('Play')

    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
    expect(editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 0))
  })

  it('TESS-74: starts from the entry point of the project after the test position is cleared', async () => {
    const { editor } = await renderEditor({
      data: (data) => {
        data.projects[0].entryPoint = { mapId: FOREST_ID, x: 1, y: 1 }
        data.maps[0].spawnPoint = { x: 2, y: 2 }
      },
    })
    await editor.rightClick([0, 1])
    await editor.clickMenuItem('Clear test position')
    await editor.clickButton('Play')
    await editor.wait(500)

    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
    expect(editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))
  })

  it('cannot start without an entry point', async () => {
    const { editor } = await renderEditor({ data: (data) => { data.projects[0].entryPoint = null } })
    expect(editor.isButtonDisabled('Play')).toBe(true)

    await editor.pressKey('F10')
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(false)
  })

  it.each([VILLAGE_ID, FOREST_ID])('asks for the player configuration when it is missing (entry point on map %i)', async (mapId) => {
    const { editor } = await renderEditor({
      data: (data) => {
        data.projects[0].entryPoint = { mapId, x: 1, y: 1 }
        data.projects[0].playerConfig = null
      },
    })
    await editor.clickButton('Play')
    await editor.wait(500)

    expect(editor.openDialogs()).toEqual(['Configure Player'])
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(false)
  })

  it('asks for the player configuration when the configured sprite no longer exists', async () => {
    const { editor } = await renderEditor({
      data: (data) => { data.tilesets = data.tilesets.filter((tileset) => tileset.assetType === 'environment') },
    })
    await editor.clickButton('Play')
    await editor.wait(500)

    expect(editor.openDialogs()).toEqual(['Configure Player'])
  })

  it.each([VILLAGE_ID, FOREST_ID])('asks for a tileset when the project has none (entry point on map %i)', async (mapId) => {
    const { editor } = await renderEditor({
      data: (data) => {
        data.projects[0].entryPoint = { mapId, x: 1, y: 1 }
        data.tilesets = data.tilesets.filter((tileset) => tileset.assetType === 'character')
      },
    })
    await editor.clickButton('Play')
    await editor.wait(500)

    expect(editor.openDialogs()).toEqual(['Edit tileset'])
    expect(editor.hasText('No assets available yet.')).toBe(true)
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(false)
  })

  it('stops when a new player configuration is saved', async () => {
    const { editor } = await renderEditor()
    await editor.clickButton('Play')
    await editor.openMenu('Player', 'Configure player…')
    await editor.wait(500)
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
    await editor.clickButton('Save Changes')
    await editor.wait(500)

    expect(editor.openDialogs()).toEqual([])
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(false)
    expect(editor.hasButton('Play')).toBe(true)
  })
})
