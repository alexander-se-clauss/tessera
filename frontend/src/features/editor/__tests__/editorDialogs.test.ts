// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { selectActiveProjectId, selectActiveTilesetId } from '../model/editorSlice'
import { HERO_ID, TERRAIN_ID, tileImageUrl } from './harness/fixtures'
import { renderEditor, type EditorDriver } from './harness/renderEditor'

const TRANSITION = 500

/** Titles of the open dialogs. The title of the sprite dialog also contains its steps, which are left out. */
const openDialogs = (editor: EditorDriver) => editor.openDialogs().map((title) => title?.replace(/1?Upload2States3Confirm$/, ''))

describe('menu entries', () => {
  it.each([
    ['Project', 'New Project…', 'Create project', 'Cancel'],
    ['Project', 'Load Project…', 'Load project', 'Close'],
    ['Project', 'Project Properties…', 'Project Properties', 'Cancel'],
    ['Maps', 'New Map…', 'Create map', 'Cancel'],
    ['Maps', 'Map Properties…', 'Map Properties', 'Cancel'],
    ['Maps', 'Delete Map', 'Delete map?', 'Cancel'],
    ['Assets', 'New Tileset…', 'New Tileset', 'Cancel'],
    ['Assets', 'Import Tiles…', 'Import tiles', 'Close'],
    ['Assets', 'Edit Tileset…', 'Edit tileset', 'Close'],
    ['Assets', 'Import Sprite…', 'Import sprite', 'Close'],
    ['Assets', 'Edit Sprite…', 'Edit sprite', 'Close'],
    ['Player', 'Configure player…', 'Configure Player', 'Cancel'],
  ])('%s > %s opens "%s", which can be closed and opened again', async (menu, entry, title, closeButton) => {
    const { api, editor } = await renderEditor()
    for (let round = 0; round < 2; round += 1) {
      await editor.openMenu(menu, entry)
      await editor.wait(TRANSITION)
      expect(openDialogs(editor)).toEqual([title])

      await editor.clickButton(closeButton)
      await editor.wait(TRANSITION)
      expect(openDialogs(editor)).toEqual([])
    }
    expect(api.calls.filter((call) => call.method !== 'GET')).toEqual([])
  })

  it('TESS-73: selects the player sprite with "Go to player sprite…" only for a moment', async () => {
    const { editor, store } = await renderEditor()
    const selected: unknown[] = []
    store.subscribe(() => selected.push(selectActiveTilesetId(store.getState())))
    await editor.openMenu('Player', 'Go to player sprite…')
    expect(selected).toContain(HERO_ID)
    expect(selected.at(-1)).toBe(TERRAIN_ID)
  })
})

describe('closing a dialog resets it', () => {
  it.each([
    ['Project', 'New Project…', 'Project name', ''],
    ['Maps', 'New Map…', 'Map name', 'map_3'],
    ['Maps', 'Map Properties…', 'Map name', 'Village'],
    ['Project', 'Project Properties…', 'X', '1'],
  ])('%s > %s', async (menu, entry, field, value) => {
    const { editor } = await renderEditor()
    await editor.openMenu(menu, entry)
    expect(editor.fieldValue(field)).toBe(value)
    await editor.typeInto(field, '7')
    await editor.clickButton('Cancel')
    await editor.wait(TRANSITION)

    await editor.openMenu(menu, entry)
    expect(editor.fieldValue(field)).toBe(value)
  })

  it('opens an empty import after a sprite was edited', async () => {
    const { editor } = await renderEditor()
    await editor.openMenu('Assets', 'Edit Sprite…')
    await editor.clickText('Hero')
    await editor.wait(TRANSITION)
    expect(openDialogs(editor)).toEqual(['Edit sprite'])
    await editor.clickButton('Close')
    await editor.wait(TRANSITION)

    await editor.openMenu('Assets', 'Import Sprite…')
    await editor.wait(TRANSITION)
    expect(openDialogs(editor)).toEqual(['Import sprite'])
  })

  it('opens the tile import after a tileset was edited', async () => {
    const { editor } = await renderEditor()
    await editor.openMenu('Assets', 'Edit Tileset…')
    await editor.clickText('Props')
    await editor.wait(TRANSITION)
    expect(openDialogs(editor)).toEqual(['Edit tileset'])
    expect(editor.hasText('No assets available yet.')).toBe(false)
    await editor.clickButton('Close')
    await editor.wait(TRANSITION)

    await editor.openMenu('Assets', 'Import Tiles…')
    await editor.wait(TRANSITION)
    expect(openDialogs(editor)).toEqual(['Import tiles'])
  })
})

// Creating maps and groups is tested in `mapGroupTree.test.ts`.
describe('creating and loading', () => {
  it('TESS-235: continues with importing tiles after creating a tileset, but does not keep it selected', async () => {
    const { api, editor, store } = await renderEditor()
    const selected: unknown[] = []
    store.subscribe(() => selected.push(selectActiveTilesetId(store.getState())))
    await editor.openMenu('Assets', 'New Tileset…')
    await editor.typeInto('Name', 'Desert')
    await editor.clickButton('Create')
    await editor.wait(1000)

    expect(api.requests('POST /api/projects/1/tilesets')).toEqual([{ name: 'Desert', type: 'background', tileWidth: 16, tileHeight: 16 }])
    expect(openDialogs(editor)).toEqual(['Import tiles'])
    expect(selected).toContain(api.data.tilesets.at(-1)!.id)
    expect(selected.at(-1)).toBe(TERRAIN_ID)
  })

  it('TESS-234: leaves the editor after creating a project', async () => {
    const { api, editor, store } = await renderEditor()
    await editor.openMenu('Project', 'New Project…')
    await editor.typeInto('Project name', ' Sequel ')
    await editor.clickButton('Create')
    await editor.wait(1000)

    expect(api.requests('POST /api/projects')).toEqual([{ name: 'Sequel' }])
    expect(openDialogs(editor)).toEqual([])
    expect(api.data.projects.map((project) => project.name)).toEqual(['Adventure', 'Sequel'])
    expect(selectActiveProjectId(store.getState())).toBeNull()
    expect(editor.hasButton('Play')).toBe(false)
    expect(store.getState().recentProjects[0]).toMatchObject({ name: 'Sequel' })
  })

  it('loads another project', async () => {
    const { editor, store } = await renderEditor({
      data: (data) => { data.projects.push({ ...data.projects[0], id: 2, name: 'Sequel' }) },
    })
    await editor.openMenu('Project', 'Load Project…')
    await editor.clickText('Sequel')
    await editor.wait(1000)

    expect(selectActiveProjectId(store.getState())).toBe(2)
    expect(store.getState().recentProjects[0]).toMatchObject({ id: 2, name: 'Sequel' })
    expect(openDialogs(editor)).toEqual([])
  })
})

describe('two open dialogs', () => {
  it('keeps the dialog below when F10 asks for the player configuration', async () => {
    const { editor } = await renderEditor({ data: (data) => { data.projects[0].playerConfig = null } })
    await editor.openMenu('Maps', 'Map Properties…')
    await editor.typeInto('Map name', 'Harbor')
    await editor.pressKey('F10')
    await editor.wait(TRANSITION)
    expect(openDialogs(editor)).toEqual(['Map Properties', 'Configure Player'])

    await editor.clickButton('Cancel')
    await editor.wait(TRANSITION)
    expect(openDialogs(editor)).toEqual(['Map Properties'])
    expect(editor.fieldValue('Map name')).toBe('Harbor')
  })

  it('closes both when a map is deleted from its properties', async () => {
    const { editor } = await renderEditor()
    await editor.openMenu('Maps', 'Map Properties…')
    await editor.clickButton('Delete')
    expect(openDialogs(editor)).toEqual(['Map Properties', 'Delete map?'])
    await editor.clickButton('Delete map')
    await editor.wait(1000)

    expect(openDialogs(editor)).toEqual([])
    expect(editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))
  })
})
