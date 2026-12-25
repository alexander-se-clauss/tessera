// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { FOREST_ID, TERRAIN_ID, tileImageUrl, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'

const FIRST_TILE = tileImageUrl(TERRAIN_ID, 0)
const SECOND_TILE = tileImageUrl(TERRAIN_ID, 1)
const VILLAGE_TILES = ['0,0:10/0', '1,0:10/0']

describe('autosave', () => {
  it('saves the complete map 800 ms after an edit', async () => {
    const { api, editor } = await renderEditor()
    const before = structuredClone(api.storedMap(VILLAGE_ID))
    await editor.selectTile(1)
    await editor.click([2, 0])

    await editor.wait(AUTOSAVE_DELAY - 1)
    expect(api.calls).toEqual([])

    await editor.wait(1)
    expect(api.saves(VILLAGE_ID)).toEqual([{
      name: 'Village',
      width: 5,
      height: 4,
      tileWidth: 16,
      tileHeight: 16,
      layers: before.layers.map((layer) => (
        layer.type === 'background'
          ? { ...layer, tiles: [...layer.tiles, { x: 2, y: 0, tilesetId: TERRAIN_ID, tileIndex: 1 }] }
          : layer
      )),
      objects: before.objects,
      spawnPoint: null,
      version: 0,
    }])
  })

  it('starts the delay again with every edit', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(500)
    await editor.click([3, 0])
    await editor.wait(AUTOSAVE_DELAY - 1)
    expect(api.saves(VILLAGE_ID)).toHaveLength(0)

    await editor.wait(1)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
    expect(tilesOf(api.saves(VILLAGE_ID)[0], 'background')).toEqual([...VILLAGE_TILES, '2,0:10/1', '3,0:10/1'])
  })

  it('loads the map and the map list again after a save', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(AUTOSAVE_DELAY + 100)

    expect(api.calls.map((call) => `${call.method} ${call.path}`).sort()).toEqual([
      'GET /api/maps/1',
      'GET /api/projects/1/maps',
      'PUT /api/maps/1',
    ])
    expect(editor.shownTile([2, 0])).toBe(SECOND_TILE)
  })

  it('does not save a map that was only opened', async () => {
    const { api, editor } = await renderEditor()
    await editor.clickText('Forest')
    await editor.wait(5000)
    await editor.clickText('Village')
    await editor.wait(5000)

    expect(api.calls.filter((call) => call.method === 'PUT')).toEqual([])
  })

  it('does not save again after loading its own save', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(10_000)

    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
    expect(api.requests('GET /api/maps/1')).toHaveLength(1)
  })

  it('saves an edit made after loading its own save', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(5000)
    await editor.click([3, 0])
    await editor.wait(5000)

    expect(api.saves(VILLAGE_ID)).toHaveLength(2)
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual([...VILLAGE_TILES, '2,0:10/1', '3,0:10/1'])
  })

  it('TESS-30: keeps edits made while the map is loaded again after a save', async () => {
    const { api, editor } = await renderEditor()
    api.when('GET /api/maps/1', { delay: 300 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(AUTOSAVE_DELAY + 100)
    await editor.click([3, 0])
    expect(editor.shownTile([3, 0])).toBe(SECOND_TILE)

    await editor.wait(5000)
    expect(editor.shownTile([2, 0])).toBe(SECOND_TILE)
    expect(editor.shownTile([3, 0])).toBe(SECOND_TILE)
    expect(tilesOf(api.saves(VILLAGE_ID).at(-1)!, 'background')).toEqual([...VILLAGE_TILES, '2,0:10/1', '3,0:10/1'])
  })

  it('TESS-30: keeps edits made while a save is running', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { delay: 300 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(AUTOSAVE_DELAY + 100)
    await editor.click([3, 0])

    await editor.wait(5000)
    expect(editor.shownTile([3, 0])).toBe(SECOND_TILE)
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual([...VILLAGE_TILES, '2,0:10/1', '3,0:10/1'])
  })

  it('TESS-54: waits for a running save and then sends the latest draft', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { delay: 5000 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(AUTOSAVE_DELAY)
    api.when('PUT /api/maps/1', {})
    await editor.click([3, 0])
    await editor.wait(AUTOSAVE_DELAY)
    await editor.click([4, 0])
    await editor.wait(AUTOSAVE_DELAY)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)

    await editor.wait(5000)
    const expected = [...VILLAGE_TILES, '2,0:10/1', '3,0:10/1', '4,0:10/1']
    expect(api.saves(VILLAGE_ID)).toHaveLength(2)
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual(expected)
    expect(editor.shownTile([4, 0])).toBe(SECOND_TILE)
  })

  it('TESS-54: lets "Test from here" wait for a running save', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { delay: 2000 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(AUTOSAVE_DELAY)
    await editor.rightClick([3, 2])
    await editor.clickMenuItem('Test from here')
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)

    await editor.wait(5000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(2)
    expect(api.storedMap(VILLAGE_ID).spawnPoint).toEqual({ x: 3, y: 2 })
  })

  it('TESS-55: reports a failed save and repeats it until it succeeds', async () => {
    const { api, editor } = await renderEditor()
    expect(editor.hasText('Saved')).toBe(true)
    api.when('PUT /api/maps/1', { status: 500 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    expect(editor.hasText('Saving…')).toBe(true)
    await editor.wait(AUTOSAVE_DELAY + 100)
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Changes to "Village" are not saved')
    expect(editor.shownTile([2, 0])).toBe(SECOND_TILE)

    await editor.wait(2000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(2)
    expect(document.querySelector('[role="alert"]')).not.toBeNull()

    api.when('PUT /api/maps/1', {})
    await editor.wait(4000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(3)
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual([...VILLAGE_TILES, '2,0:10/1'])
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(editor.hasText('Saved')).toBe(true)
  })

  it('TESS-55: does not repeat a rejected save on its own', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { status: 404 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(100_000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
    expect(document.querySelector('[role="alert"]')).not.toBeNull()

    api.when('PUT /api/maps/1', {})
    await editor.clickButton('Save again')
    await editor.wait(100)
    expect(api.saves(VILLAGE_ID)).toHaveLength(2)
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })

  it('TESS-55: keeps edits that could not be saved when another map is opened', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { status: 404 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.clickText('Forest')
    await editor.wait(1000)
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Changes to "Village" are not saved')

    await editor.clickText('Village')
    await editor.wait(1000)
    expect(editor.shownTile([2, 0])).toBe(SECOND_TILE)
  })
})

describe('leaving a map', () => {
  it('saves the map at once when another map is opened', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.clickText('Forest')

    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
    expect(tilesOf(api.saves(VILLAGE_ID)[0], 'background')).toEqual([...VILLAGE_TILES, '2,0:10/1'])

    await editor.wait(100)
    expect(editor.shownTile([0, 0])).toBe(SECOND_TILE)
    expect(editor.shownTile([2, 0])).toBeNull()

    await editor.wait(5000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  it('TESS-54: shows the edits of a map again when it is reopened before they are saved', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { delay: 2000 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.clickText('Forest')
    await editor.wait(100)
    await editor.clickText('Village')
    await editor.wait(100)
    expect(editor.shownTile([2, 0])).toBe(SECOND_TILE)
    await editor.click([3, 0])

    await editor.wait(6000)
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual([...VILLAGE_TILES, '2,0:10/1', '3,0:10/1'])
  })

  it('TESS-52: shows no editable map while the next one loads', async () => {
    const { api, editor } = await renderEditor()
    api.when('GET /api/maps/2', { delay: 300 })
    await editor.selectTile(1)
    await editor.clickText('Forest')
    await editor.wait(100)
    expect(editor.hasText('Loading map…')).toBe(true)
    expect(document.querySelector('[data-cx]')).toBeNull()

    await editor.wait(300)
    expect(editor.hasText('Loading map…')).toBe(false)
    expect(editor.shownTile([0, 0])).toBe(SECOND_TILE)
    await editor.click([2, 0])
    await editor.wait(5000)
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual(VILLAGE_TILES)
    expect(tilesOf(api.storedMap(FOREST_ID), 'background')).toEqual(['0,0:10/1', '2,0:10/1'])
  })

  it('TESS-52: shows an error with a retry when the map cannot be loaded', async () => {
    const { api, editor } = await renderEditor()
    api.when('GET /api/maps/2', { status: 500 })
    await editor.clickText('Forest')
    await editor.wait(1000)
    expect(editor.hasText('Could not load the map')).toBe(true)
    expect(document.querySelector('[data-cx]')).toBeNull()

    api.when('GET /api/maps/2', { delay: 300 })
    await editor.clickButton('Try again')
    await editor.wait(100)
    expect(editor.hasText('Loading map…')).toBe(true)
    await editor.wait(300)
    expect(editor.hasText('Could not load the map')).toBe(false)
    expect(editor.shownTile([0, 0])).toBe(SECOND_TILE)
    expect(api.calls.filter((call) => call.method === 'PUT')).toEqual([])
  })

  it('TESS-52: can go back to the previous map when the next one cannot be loaded', async () => {
    const { api, editor } = await renderEditor()
    api.when('GET /api/maps/2', { status: 500 })
    await editor.clickText('Forest')
    await editor.wait(1000)
    await editor.clickText('Village')
    await editor.wait(100)
    expect(editor.shownTile([0, 0])).toBe(FIRST_TILE)
  })

  it('saves the map at once when the project is closed', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.openMenu('Project', 'Close Project')

    expect(editor.hasText('Welcome back, tester')).toBe(true)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual([...VILLAGE_TILES, '2,0:10/1'])

    await editor.wait(5000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  type Editor = Awaited<ReturnType<typeof renderEditor>>['editor']
  const waysToLeave: [string, (editor: Editor) => Promise<void>][] = [
    ['a map group is opened', (editor) => editor.clickText('Overworld')],
    ['a map is created', async (editor) => {
      await editor.openMenu('Maps', 'New Map…')
      await editor.typeInto('Map name', 'Harbor')
      await editor.clickButton('Create')
    }],
    ['a map group is created', async (editor) => {
      await editor.clickButton('Add group')
      await editor.typeInto('Group name', 'Islands')
      await editor.clickButton('Create')
    }],
    ['another project is loaded', async (editor) => {
      await editor.openMenu('Project', 'Load Project…')
      await editor.clickText('Sequel')
    }],
    ['a project is created', async (editor) => {
      await editor.openMenu('Project', 'New Project…')
      await editor.typeInto('Project name', 'Trilogy')
      await editor.clickButton('Create')
    }],
    ['the user logs out', async (editor) => {
      await editor.clickButton('T')
      await editor.clickMenuItem('Logout')
    }],
  ]

  describe.each(waysToLeave)('TESS-49: when %s', (_name, leave) => {
    const data = (data: Parameters<NonNullable<NonNullable<Parameters<typeof renderEditor>[0]>['data']>>[0]) => {
      data.projects.push({ ...data.projects[0], id: 2, name: 'Sequel' })
    }

    it('saves a pending edit at once', async () => {
      const { api, editor } = await renderEditor({ data })
      await editor.selectTile(1)
      await editor.click([2, 0])
      await leave(editor)
      await editor.wait(100)
      expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual([...VILLAGE_TILES, '2,0:10/1'])

      await editor.wait(5000)
      expect(api.saves(VILLAGE_ID)).toHaveLength(1)
    })

    it('sends nothing without a pending edit', async () => {
      const { api, editor } = await renderEditor({ data })
      await leave(editor)
      await editor.wait(5000)
      expect(api.calls.filter((call) => call.method === 'PUT')).toEqual([])
    })
  })

  it('TESS-49, TESS-254: waits for a slow save before logging out, but not forever, and then asks', async () => {
    const { api, editor, store } = await renderEditor()
    const isSignedIn = () => store.getState().auth.token !== null
    api.when('PUT /api/maps/1', { delay: 60_000 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.clickButton('T')
    await editor.clickMenuItem('Logout')
    await editor.wait(4000)
    expect(isSignedIn()).toBe(true)

    await editor.wait(1500)
    expect(isSignedIn()).toBe(true)
    expect(editor.openDialogs()).toEqual(['Leave without saving?'])
    await editor.clickButton('Leave without saving')
    expect(isSignedIn()).toBe(false)
    await editor.wait(5000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  it('TESS-49: asks before the tab is closed only while an edit is not stored', async () => {
    const { api, editor } = await renderEditor()
    api.when('PUT /api/maps/1', { delay: 300 })
    const closeTab = async () => {
      const event = new Event('beforeunload', { cancelable: true })
      await act(async () => { window.dispatchEvent(event) })
      return event.defaultPrevented ? 'asks' : 'closes'
    }
    expect(await closeTab()).toBe('closes')

    await editor.selectTile(1)
    await editor.click([2, 0])
    expect(await closeTab()).toBe('asks')
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
    expect(await closeTab()).toBe('asks')

    await editor.wait(1000)
    expect(await closeTab()).toBe('closes')
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
  })
})
