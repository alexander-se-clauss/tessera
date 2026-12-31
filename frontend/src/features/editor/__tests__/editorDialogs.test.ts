// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { editorApi } from '../api/editorApi'
import { selectActiveProjectId, selectActiveTab, selectActiveTilesetId } from '../model/editorSlice'
import { PROPS_ID, TERRAIN_ID, tileKey } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, type EditorDriver } from './harness/renderEditor'

const TRANSITION = 500

/** Titles of the open dialogs. The title of the sprite dialog also contains its steps, which are left out. */
const openDialogs = (editor: EditorDriver) => editor.openDialogs().map((title) => title?.replace(/1?Upload2States3Confirm$/, ''))

describe('menu entries', () => {
  it('omits Project Properties from the Project menu', async () => {
    const { editor } = await renderEditor()
    await editor.clickButton('Project')
    expect(editor.hasText('Story…')).toBe(true)
    expect(editor.hasText('Project Properties…')).toBe(false)
  })

  it.each([
    ['Project', 'New Project…', 'Create project', 'Cancel'],
    ['Project', 'Load Project…', 'Load project', 'Close'],
    ['Maps', 'New Map…', 'Create map', 'Cancel'],
    ['Maps', 'Map Properties…', 'Map Properties', 'Cancel'],
    ['Maps', 'Delete Map', 'Delete map?', 'Cancel'],
    ['Assets', 'New Tileset…', 'New Tileset', 'Cancel'],
    ['Assets', 'Import Tiles…', 'Import tiles', 'Close'],
    ['Assets', 'Edit Tileset…', 'Edit tileset', 'Close'],
    ['Assets', 'Import Sprite…', 'Import sprite', 'Close'],
    ['Assets', 'Edit Sprite…', 'Edit sprite', 'Close'],
    ['Player', 'Configure player…', 'Configure Player', 'Cancel'],
    ['Player', 'Configure Player Menu…', 'Configure Player Menu', 'Cancel'],
    ['Enemies', 'Configure Enemies…', 'Configure Enemies', 'Close'],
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

  it('offers the character and the menu in the menu "Player"', async () => {
    const { editor } = await renderEditor()
    await editor.clickButton('Player')
    expect([...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)).toEqual(['Configure player…', 'Configure Player Menu…'])
  })
})

describe('small dialogs', () => {
  it.each([
    ['Project', 'New Project…', 'Project name'],
    ['Maps', 'New Map…', 'Map name'],
    ['Maps', 'Map Properties…', 'Map name'],
    ['Project tree', 'Add group', 'Group name'],
    ['Assets', 'New Tileset…', 'Name'],
  ])('%s > %s starts with the focus in "%s"', async (menu, entry, field) => {
    const { editor } = await renderEditor({ strict: true })
    for (let round = 0; round < 2; round += 1) {
      if (menu === 'Project tree') await editor.clickButton(entry)
      else await editor.openMenu(menu, entry)
      await editor.wait(TRANSITION)
      expect((document.activeElement as HTMLInputElement).labels?.[0]?.textContent).toBe(field)
      await editor.clickButton('Cancel')
      await editor.wait(TRANSITION)
    }
  })

  it.each([
    ['Project', 'New Project…', ['Cancel', 'Create']],
    ['Maps', 'New Map…', ['Cancel', 'Create']],
    ['Maps', 'Delete Map', ['Cancel', 'Delete map']],
    ['Assets', 'New Tileset…', ['Cancel', 'Create']],
  ])('%s > %s has all buttons at the right end', async (menu, entry, buttons) => {
    const { editor } = await renderEditor()
    await editor.openMenu(menu, entry)
    await editor.wait(TRANSITION)
    const actions = document.querySelector('.MuiDialogActions-root')!
    expect([...actions.children].map((button) => button.textContent)).toEqual(buttons)
    expect(getComputedStyle(actions).justifyContent).toBe('flex-end')
  })
})

describe('closing a dialog resets it', () => {
  it.each([
    ['Project', 'New Project…', 'Project name', ''],
    ['Maps', 'New Map…', 'Map name', 'map_3'],
    ['Maps', 'Map Properties…', 'Map name', 'Village'],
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
  it.each([
    ['fast', {}],
    ['slow', { 'GET /api/projects/1/tilesets': 3000 }],
    ['delayed by another request', { 'GET /api/projects/1/tilesets': 1000, 'PUT /api/maps/1': 3000 }],
  ])('selects a new tileset and continues with importing tiles when the tileset list is %s', async (_name, delays) => {
    const { api, editor, store } = await renderEditor()
    for (const [route, delay] of Object.entries(delays)) api.when(route, { delay })
    await editor.selectTool('Eraser')
    await editor.click([0, 0])
    await editor.wait(AUTOSAVE_DELAY)
    const selected = [selectActiveTilesetId(store.getState())]
    store.subscribe(() => {
      const next = selectActiveTilesetId(store.getState())
      if (next !== selected.at(-1)) selected.push(next)
    })
    await editor.openMenu('Assets', 'New Tileset…')
    await editor.typeInto('Name', 'Desert')
    await editor.clickButton('Create')
    await editor.wait(6000)

    expect(api.requests('POST /api/projects/1/tilesets')).toEqual([{ name: 'Desert', type: 'background', tileWidth: 16, tileHeight: 16 }])
    expect(openDialogs(editor)).toEqual(['Import tiles'])
    // Shown by the closed list. The palette behind the dialog has its own selector.
    expect(document.querySelector('[role="dialog"] [role="combobox"]')?.textContent).toBe('Desert')
    expect(selected).toEqual([TERRAIN_ID, api.data.tilesets.at(-1)!.id])
  })

  it('opens the Objects tab for a new object tileset', async () => {
    const { api, editor, store } = await renderEditor()
    await editor.openMenu('Assets', 'New Tileset…')
    await editor.typeInto('Name', 'Furniture')
    await editor.chooseInDialog('Object')
    await editor.clickButton('Create')
    await editor.wait(1000)
    expect(selectActiveTab(store.getState())).toBe('objects')
    expect(selectActiveTilesetId(store.getState())).toBe(api.data.tilesets.at(-1)!.id)
  })

  describe('while a new tileset is being created', () => {
    const CREATE = 'POST /api/projects/1/tilesets'

    async function startCreating(rule: { delay: number; status?: number }) {
      const app = await renderEditor()
      app.api.when(CREATE, rule)
      await app.editor.openMenu('Assets', 'New Tileset…')
      await app.editor.typeInto('Name', 'Desert')
      await app.editor.clickButton('Create')
      await app.editor.wait(TRANSITION)
      return { ...app, activeTilesetId: () => selectActiveTilesetId(app.store.getState()) }
    }

    it('the dialog waits for the answer and cannot send twice', async () => {
      const { activeTilesetId, api, editor } = await startCreating({ delay: 2000 })
      expect(openDialogs(editor)).toEqual(['New Tileset'])
      expect(editor.isButtonDisabled('Create')).toBe(true)
      expect(editor.fieldValue('Name')).toBe('Desert')
      expect(activeTilesetId()).toBe(TERRAIN_ID)

      await editor.wait(3000)
      expect(openDialogs(editor)).toEqual(['Import tiles'])
      expect(activeTilesetId()).toBe(api.data.tilesets.at(-1)!.id)
      expect(api.requests(CREATE)).toHaveLength(1)
    })

    it('"Cancel" closes the dialog, but the tileset is still selected and opened', async () => {
      const { activeTilesetId, api, editor } = await startCreating({ delay: 2000 })
      await editor.clickButton('Cancel')
      await editor.wait(TRANSITION)
      expect(openDialogs(editor)).toEqual([])

      await editor.wait(3000)
      expect(openDialogs(editor)).toEqual(['Import tiles'])
      expect(activeTilesetId()).toBe(api.data.tilesets.at(-1)!.id)
    })

    it('a rejection after "Cancel" changes nothing, and the next dialog keeps the input without the error', async () => {
      const { activeTilesetId, editor } = await startCreating({ delay: 2000, status: 500 })
      await editor.clickButton('Cancel')
      await editor.wait(4000)
      expect(openDialogs(editor)).toEqual([])
      expect(activeTilesetId()).toBe(TERRAIN_ID)

      await editor.openMenu('Assets', 'New Tileset…')
      expect(document.querySelector('[role="alert"]')).toBeNull()
      expect(editor.fieldValue('Name')).toBe('Desert')
      expect(editor.isButtonDisabled('Create')).toBe(false)
    })
  })

  it('selects another tileset when the selected one no longer exists', async () => {
    const { api, editor, store } = await renderEditor()
    await editor.selectTab('Events')
    expect(selectActiveTilesetId(store.getState())).toBe(TERRAIN_ID)
    api.data.tilesets = api.data.tilesets.filter((tileset) => tileset.id !== TERRAIN_ID)
    await act(async () => { store.dispatch(editorApi.util.invalidateTags([{ type: 'Tileset', id: 'PROJECT-1' }])) })
    await editor.wait(1000)
    expect(selectActiveTilesetId(store.getState())).toBe(PROPS_ID)
  })

  it('keeps a rejected project draft and activates the corrected project once', async () => {
    const { api, editor, store } = await renderEditor()
    let current = selectActiveProjectId(store.getState())
    const changes: (number | null)[] = []
    store.subscribe(() => {
      const next = selectActiveProjectId(store.getState())
      if (next !== current) changes.push(next)
      current = next
    })
    const message = 'Project name must be at most 120 characters.'
    const name = 'x'.repeat(121)
    const description = 'Keep this description'
    api.when('POST /api/projects', { status: 400, body: { message } })
    await editor.openMenu('Project', 'New Project…')
    await editor.typeInto('Project name', name)
    await editor.typeInto('Description', description)
    await editor.clickButton('Create')
    await editor.wait(TRANSITION)

    expect(openDialogs(editor)).toEqual(['Create project'])
    expect(editor.hasText(`Could not create the project. ${message}`)).toBe(true)
    expect(editor.fieldValue('Project name')).toBe(name)
    expect(editor.fieldValue('Description')).toBe(description)
    expect(changes).toEqual([])
    expect(editor.hasButton('Play')).toBe(true)

    api.when('POST /api/projects', {})
    await editor.typeInto('Project name', 'Sequel')
    await editor.clickButton('Create')
    await editor.wait(1000)
    expect(api.requests('POST /api/projects')).toEqual([{ name, description }, { name: 'Sequel', description }])
    expect(openDialogs(editor)).toEqual([])
    expect(changes).toEqual([api.data.projects.at(-1)!.id])
  })

  it.each([
    ['fast', {}],
    ['slow', { 'GET /api/projects': 3000 }],
    ['delayed by another request', { 'GET /api/projects': 1000, 'PUT /api/maps/1': 3000 }],
  ])('opens a new project in the editor when the project list is %s', async (_name, delays) => {
    const { api, editor, store } = await renderEditor()
    for (const [route, delay] of Object.entries(delays)) api.when(route, { delay })
    await editor.selectTool('Eraser')
    await editor.click([0, 0])
    await editor.wait(AUTOSAVE_DELAY)
    await editor.openMenu('Project', 'New Project…')
    await editor.typeInto('Project name', ' Sequel ')
    await editor.clickButton('Create')
    await editor.wait(6000)

    expect(api.requests('POST /api/projects')).toEqual([{ name: 'Sequel' }])
    expect(openDialogs(editor)).toEqual([])
    expect(api.data.projects.map((project) => project.name)).toEqual(['Adventure', 'Sequel'])
    expect(selectActiveProjectId(store.getState())).toBe(api.data.projects[1].id)
    expect(editor.hasButton('Play')).toBe(true)
    expect(store.getState().recentProjects[0]).toMatchObject({ name: 'Sequel' })
  })

  it.each([0, 3000])('opens a new project from the start page when the project list takes %i ms', async (delay) => {
    const { api, editor, store } = await renderEditor()
    await editor.openMenu('Project', 'Close Project')
    await editor.wait(TRANSITION)
    api.when('GET /api/projects', { delay })
    await editor.clickButton('New project')
    await editor.typeInto('Project name', 'Sequel')
    await editor.clickButton('Create')
    await editor.wait(6000)

    expect(selectActiveProjectId(store.getState())).toBe(api.data.projects[1].id)
    expect(editor.hasButton('Play')).toBe(true)
  })

  it('goes to the project selection when the active project no longer exists', async () => {
    const { api, editor, store } = await renderEditor({
      data: (data) => { data.projects.push({ ...data.projects[0], id: 2, name: 'Sequel' }) },
    })
    api.data.projects.shift()
    await act(async () => { store.dispatch(editorApi.util.invalidateTags([{ type: 'Project', id: 'LIST' }])) })
    await editor.wait(1000)
    expect(selectActiveProjectId(store.getState())).toBeNull()
    expect(editor.hasButton('New project')).toBe(true)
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
  it('closes both when a map is deleted from its properties', async () => {
    const { editor } = await renderEditor()
    await editor.openMenu('Maps', 'Map Properties…')
    await editor.clickButton('Delete')
    expect(openDialogs(editor)).toEqual(['Map Properties', 'Delete map?'])
    await editor.clickButton('Delete map')
    await editor.wait(1000)

    expect(openDialogs(editor)).toEqual([])
    expect(editor.shownTile([0, 0])).toBe(tileKey(TERRAIN_ID, 1))
  })
})
