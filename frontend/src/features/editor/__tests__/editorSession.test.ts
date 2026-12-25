// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { editorApi } from '../api/editorApi'
import { selectActiveGroupId, selectActiveMapId, selectActiveProjectId } from '../model/editorSlice'
import { FOREST_ID, makeEvent, makeMap, OVERWORLD_ID, TERRAIN_ID, tileImageUrl, VILLAGE_ID, type EditorData } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'

type App = Awaited<ReturnType<typeof renderEditor>>

const OWN_TILE = '2,0:10/1'
const CONFLICT_DIALOG = 'Map changed elsewhere'
const HARBOR_ID = 3
const harbor = () => makeMap(HARBOR_ID, 'Harbor', { projectId: 2 }, { background: [{ x: 0, y: 0, tilesetId: TERRAIN_ID, tileIndex: 2 }] })

const alertText = () => document.querySelector('[role="alert"]')?.textContent ?? null
const activeMap = ({ store }: App) => selectActiveMapId(store.getState())
const activeProject = ({ store }: App) => selectActiveProjectId(store.getState())
const reload = ({ store }: App, type: 'Project' | 'Map') => act(async () => {
  store.dispatch(editorApi.util.invalidateTags([{ type, id: type === 'Map' ? 'PROJECT-1' : 'LIST' }]))
})

const addSequel = (data: EditorData) => { data.projects.push({ ...data.projects[0], id: 2, name: 'Sequel', entryPoint: null, playerConfig: null }) }

async function paintTile({ editor }: App) {
  await editor.selectTile(1)
  await editor.click([2, 0])
}

async function logOut({ editor }: App) {
  await editor.clickButton('T')
  await editor.clickMenuItem('Logout')
}

describe('switching the project', () => {
  async function openSequel(maps: ReturnType<typeof harbor>[], delay = 0) {
    const app = await renderEditor({ data: addSequel })
    app.api.when('GET /api/projects/2/maps', { status: 200, body: maps, delay })
    app.api.when(`GET /api/maps/${HARBOR_ID}`, { status: 200, body: harbor() })
    app.api.when(`GET /api/maps/${HARBOR_ID}/events`, { status: 200, body: [] })
    await paintTile(app)
    await app.editor.openMenu('Project', 'Load Project…')
    await app.editor.clickText('Sequel')
    return app
  }

  it('saves the open map at once and opens the first map of the project when the list is loaded', async () => {
    const app = await openSequel([harbor()], 1000)
    await app.editor.wait(500)
    expect(activeProject(app)).toBe(2)
    expect(activeMap(app)).toBeNull()
    expect(app.api.saves(VILLAGE_ID)).toHaveLength(1)
    expect(tilesOf(app.api.storedMap(VILLAGE_ID), 'background')).toContain(OWN_TILE)

    await app.editor.wait(1000)
    expect(activeMap(app)).toBe(HARBOR_ID)
    expect(app.editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 2))
    expect(app.api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  it('opens no map when the project has none', async () => {
    const app = await openSequel([])
    await app.editor.wait(1000)
    expect(activeProject(app)).toBe(2)
    expect(activeMap(app)).toBeNull()
    expect(document.querySelector('[data-cx]')).toBeNull()
  })

  describe('with a conflict', () => {
    async function renderConflict() {
      const app = await renderEditor({ data: addSequel })
      app.api.changeMapElsewhere(VILLAGE_ID, { name: 'Port' })
      await paintTile(app)
      return app
    }

    async function loadSequel({ editor }: App) {
      await editor.openMenu('Project', 'Load Project…')
      await editor.clickText('Sequel')
      await editor.wait(1000)
    }

    it('asks first, and canceling keeps the project and the changes', async () => {
      const app = await renderConflict()
      await loadSequel(app)
      expect(activeProject(app)).toBe(1)
      expect(app.editor.openDialogs()).toEqual([CONFLICT_DIALOG])

      await app.editor.clickButton('Decide later')
      await app.editor.wait(1000)
      expect([activeProject(app), activeMap(app)]).toEqual([1, VILLAGE_ID])
      expect(app.editor.openDialogs()).toEqual([])
      expect(app.editor.shownTile([2, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))
      expect(alertText()).toContain('"Village" was changed elsewhere')
    })

    it.each([
      ['Keep my changes', true],
      ['Discard my changes', false],
    ])('opens the project after "%s"', async (choice, isKept) => {
      const app = await renderConflict()
      await loadSequel(app)
      await app.editor.clickButton(choice)
      await app.editor.wait(1000)
      await loadSequel(app)

      expect(activeProject(app)).toBe(2)
      expect(app.editor.openDialogs()).toEqual([])
      expect(alertText()).toBeNull()
      expect(tilesOf(app.api.storedMap(VILLAGE_ID), 'background').includes(OWN_TILE)).toBe(isKept)
    })

    it('creates a new project without opening it', async () => {
      const app = await renderConflict()
      await app.editor.openMenu('Project', 'New Project…')
      await act(async () => {
        const input = document.querySelector<HTMLInputElement>('[role="dialog"] input')!
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Third')
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await app.editor.clickButton('Create')
      await app.editor.wait(1000)
      expect(activeProject(app)).toBe(1)
      expect(app.api.data.projects.map((project) => project.name)).toContain('Third')
      expect(app.editor.openDialogs()).toEqual([CONFLICT_DIALOG])
    })
  })

  it('repeats a failed save after the project was changed', async () => {
    const app = await renderEditor({ data: addSequel })
    app.api.when('PUT /api/maps/1', { status: 500 })
    await paintTile(app)
    await app.editor.openMenu('Project', 'Load Project…')
    await app.editor.clickText('Sequel')
    await app.editor.wait(500)
    expect(activeProject(app)).toBe(2)
    expect(alertText()).toContain('Village')

    app.api.when('PUT /api/maps/1', {})
    await app.editor.wait(5000)
    expect(alertText()).toBeNull()
    expect(tilesOf(app.api.storedMap(VILLAGE_ID), 'background')).toContain(OWN_TILE)
  })
})

describe('pending lists', () => {
  it('opens a map only after the map list is loaded', async () => {
    const app = await renderEditor({ api: (api) => api.when('GET /api/projects/1/maps', { delay: 1500 }) })
    expect(activeMap(app)).toBeNull()
    await app.editor.wait(1000)
    expect(activeMap(app)).toBe(VILLAGE_ID)
    expect(app.editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 0))
  })

  it('stays in the project while the project list loads', async () => {
    const app = await renderEditor({ api: (api) => api.when('GET /api/projects', { delay: 1500 }) })
    expect(activeProject(app)).toBe(1)
    expect(app.editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 0))
    await app.editor.wait(1000)
    expect(activeProject(app)).toBe(1)
    expect(app.editor.isButtonDisabled('Play')).toBe(false)
  })
})

describe('missing maps', () => {
  it('opens the first map when the open one disappears from the list', async () => {
    const app = await renderEditor()
    app.api.data.maps.shift()
    await reload(app, 'Map')
    await app.editor.wait(1000)
    expect(activeMap(app)).toBe(FOREST_ID)
  })

  it('closes the map when the list becomes empty', async () => {
    const app = await renderEditor()
    app.api.data.maps.length = 0
    await reload(app, 'Map')
    await app.editor.wait(1000)
    expect(activeMap(app)).toBeNull()
  })

  it('opens no map while a group is open', async () => {
    const app = await renderEditor()
    await app.editor.clickTree('Overworld')
    app.api.data.maps.shift()
    await reload(app, 'Map')
    await app.editor.wait(1000)
    expect(activeMap(app)).toBeNull()
    expect(selectActiveGroupId(app.store.getState())).toBe(OVERWORLD_ID)
  })
})

describe('leaving with a conflict', () => {
  async function renderConflict() {
    const app = await renderEditor({ data: (data) => { data.events = [makeEvent(500, 2, 2)] } })
    app.api.changeMapElsewhere(VILLAGE_ID, { name: 'Port' })
    await paintTile(app)
    await app.editor.wait(AUTOSAVE_DELAY + 500)
    return app
  }

  it.each([
    ['logout', logOut],
    ['close', ({ editor }: App) => editor.openMenu('Project', 'Close Project')],
  ])('a stopped %s keeps the project, the map and the own changes', async (_name, leave) => {
    const app = await renderConflict()
    await leave(app)
    await app.editor.wait(500)

    expect(app.store.getState().auth.token).not.toBeNull()
    expect(activeProject(app)).toBe(1)
    expect(activeMap(app)).toBe(VILLAGE_ID)
    expect(app.editor.openDialogs()).toEqual([CONFLICT_DIALOG])
    expect(app.editor.shownTile([2, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))
    // Leaving tries to save once more.
    expect(app.api.saves(VILLAGE_ID)).toHaveLength(2)
  })

  it('the project can be closed after the conflict is resolved', async () => {
    const app = await renderConflict()
    await app.editor.openMenu('Project', 'Close Project')
    await app.editor.wait(500)
    await app.editor.clickButton('Keep my changes')
    await app.editor.wait(1000)
    expect(activeProject(app)).toBe(1)

    await app.editor.openMenu('Project', 'Close Project')
    await app.editor.wait(500)
    expect(activeProject(app)).toBeNull()
    expect(app.editor.hasButton('New project')).toBe(true)
    expect(tilesOf(app.api.storedMap(VILLAGE_ID), 'background')).toContain(OWN_TILE)
  })
})

it('waits for the map before it saves the events and logs out', async () => {
  const app = await renderEditor()
  app.api.when('PUT /api/maps/1', { delay: 1000 })
  app.api.when('DELETE /api/events/500', { delay: 2000 })
  await paintTile(app)
  await app.editor.selectTab('Events')
  await app.editor.selectTool('Eraser')
  await app.editor.click([2, 2])
  await logOut(app)
  await app.editor.wait(1500)
  expect(app.store.getState().auth.token).not.toBeNull()

  await app.editor.wait(1000)
  expect(app.store.getState().auth.token).toBeNull()
  expect(tilesOf(app.api.storedMap(VILLAGE_ID), 'background')).toContain(OWN_TILE)
  expect(app.api.data.events).toEqual([])
})

it('"Save again" repeats the changes of the map and of its events', async () => {
  const app = await renderEditor()
  app.api.when('PUT /api/maps/1', { status: 400 })
  app.api.when('DELETE /api/events/500', { status: 400 })
  await paintTile(app)
  await app.editor.selectTab('Events')
  await app.editor.selectTool('Eraser')
  await app.editor.click([2, 2])
  await app.editor.wait(AUTOSAVE_DELAY + 100)
  expect(alertText()).toContain('Changes to "Village" and event "warp" are not saved')

  app.api.when('PUT /api/maps/1', {})
  app.api.when('DELETE /api/events/500', {})
  await app.editor.clickButton('Save again')
  await app.editor.wait(500)
  expect(alertText()).toBeNull()
  expect(app.api.data.events).toEqual([])
  expect(tilesOf(app.api.storedMap(VILLAGE_ID), 'background')).toContain(OWN_TILE)
})

describe('player configuration', () => {
  const openDialog = async ({ editor }: App) => {
    await editor.openMenu('Player', 'Configure player…')
    await editor.wait(500)
  }
  const width = () => {
    const caption = [...document.querySelectorAll('[role="dialog"] p')].find((element) => element.textContent === 'Width (px)')!
    return caption.nextElementSibling!.querySelector('input')!
  }

  it('shows the saved values before the project list is reloaded, and then those of the list', async () => {
    const app = await renderEditor()
    app.api.when('GET /api/projects', { delay: 3000 })
    await openDialog(app)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(width(), '9')
      width().dispatchEvent(new Event('input', { bubbles: true }))
    })
    await app.editor.clickButton('Save Changes')
    await app.editor.wait(500)
    await openDialog(app)
    expect(width().value).toBe('9')
    await app.editor.clickButton('Cancel')
    await app.editor.wait(3000)

    const [project] = app.api.data.projects
    project.playerConfig = { ...project.playerConfig!, collisionBox: { ...project.playerConfig!.collisionBox, width: 5 } }
    app.api.when('GET /api/projects', {})
    await reload(app, 'Project')
    await app.editor.wait(500)
    await openDialog(app)
    expect(width().value).toBe('5')
  })
})
