// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { PLAY_MESSAGE_DURATION } from '../hooks/usePreviewLauncher'
import type { EditorData } from './harness/fixtures'
import { FOREST_ID, TERRAIN_ID, tileImageUrl, VILLAGE_ID } from './harness/fixtures'
import { renderEditor, tilesOf } from './harness/renderEditor'

// happy-dom does not load images, so the preview opens but never starts the engine.
const CLOSE_PREVIEW = '×'
const TEST_FROM_HERE = 'Right-click a map cell and choose Test from here.'

type Editor = Awaited<ReturnType<typeof renderEditor>>['editor']
const status = () => [...document.querySelectorAll('[role="status"]')].map((element) => element.textContent).join()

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

  describe('TESS-336: F10 with an open dialog', () => {
    const dialogs = () => document.querySelectorAll('[role="dialog"]').length

    it.each<[string, (data: EditorData) => void]>([
      ['an entry point', () => {}],
      ['no entry point', (data) => { data.projects[0].entryPoint = null }],
      ['no player configuration', (data) => { data.projects[0].playerConfig = null }],
    ])('changes nothing with %s', async (_name, data) => {
      const { editor } = await renderEditor({ data })
      await editor.openMenu('Maps', 'New Map…')
      const event = new KeyboardEvent('keydown', { key: 'F10', bubbles: true, cancelable: true })
      window.dispatchEvent(event)
      await editor.wait(500)
      expect([dialogs(), editor.hasButton(CLOSE_PREVIEW), status()]).toEqual([1, false, ''])
      // The browser would open its own menu.
      expect(event.defaultPrevented).toBe(true)
    })

    it('works again after the dialog is closed', async () => {
      const { editor } = await renderEditor()
      await editor.openMenu('Maps', 'New Map…')
      await editor.pressKey('F10')
      await editor.clickButton('Cancel')
      await editor.wait(500)
      await editor.pressKey('F10')
      expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
    })

    it('still pauses a preview that covers the dialog', async () => {
      const { editor } = await renderEditor()
      await editor.openMenu('Maps', 'New Map…')
      await editor.clickButton('Play')
      expect(dialogs()).toBe(1)
      await editor.pressKey('F10')
      expect([editor.hasButton(CLOSE_PREVIEW), editor.hasButton('Play')]).toEqual([true, true])
    })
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

  describe.each([
    ['Play', (editor: Editor) => editor.clickButton('Play')],
    ['F10', (editor: Editor) => editor.pressKey('F10')],
  ])('TESS-321: %s without an entry point', (_, tryToPlay) => {
    it.each<[string, string, (data: EditorData) => void]>([
      ['without a map', 'Create a map first.', (data) => { data.maps = [] }],
      ['with an open map', TEST_FROM_HERE, () => {}],
    ])('says what is missing %s', async (_name, text, change) => {
      const { editor } = await renderEditor({ data: (data) => { data.projects[0].entryPoint = null; change(data) } })
      expect(status()).toBe('')
      await tryToPlay(editor)
      expect(status()).toBe(text)
      expect(editor.hasButton(CLOSE_PREVIEW)).toBe(false)
    })

    it('hides the message after a while, on Escape and when the map gets an entry point', async () => {
      const { editor } = await renderEditor({ data: (data) => { data.projects[0].entryPoint = null } })
      await tryToPlay(editor)
      await editor.wait(PLAY_MESSAGE_DURATION - 1000)
      await tryToPlay(editor)
      await editor.wait(PLAY_MESSAGE_DURATION - 1000)
      expect(status()).toBe(TEST_FROM_HERE)
      await editor.wait(1000)
      expect(status()).toBe('')

      await tryToPlay(editor)
      await editor.pressKey('Escape')
      expect(status()).toBe('')

      await tryToPlay(editor)
      await editor.rightClick([3, 2])
      await editor.clickMenuItem('Test from here')
      expect(status()).toBe('')
      await tryToPlay(editor)
      expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
    })
  })

  it('TESS-321: shows the message for F10 in the view of a map group', async () => {
    const { editor } = await renderEditor({ data: (data) => { data.projects[0].entryPoint = null } })
    await editor.clickTree('Overworld')
    expect(editor.hasButton('Play')).toBe(false)
    await editor.pressKey('F10')
    expect(status()).toBe('Open a map first.')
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
