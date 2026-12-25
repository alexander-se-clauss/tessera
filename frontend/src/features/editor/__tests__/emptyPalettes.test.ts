// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { editorApi } from '../api/editorApi'
import type { Tileset } from '../model/types'
import { makeTileGroup, makeTileset, PROPS_ID, TERRAIN_ID } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

const LIST = 'GET /api/projects/1/tilesets'
const CASES = [
  { tab: 'Background', id: TERRAIN_ID, name: 'Terrain', type: 'Background', missing: 'There is no background tileset yet.' },
  { tab: 'Objects', id: PROPS_ID, name: 'Props', type: 'Object', missing: 'There is no object tileset yet.' },
] as const
const NOT_SELECTED = 'No tileset is selected. Choose one at the top right.'

describe.each(CASES)('TESS-320: empty palette on the tab $tab', ({ tab, id, name, type, missing }) => {
  const NO_TILES = `"${name}" has no tiles for this tab yet.`

  async function open(change: (tileset: Tileset) => Tileset | null) {
    const app = await renderEditor({ data: (data) => {
      data.tilesets = data.tilesets.flatMap((tileset) => (tileset.id === id ? change(tileset) ?? [] : [tileset]))
    } })
    await app.editor.selectTab(tab)
    return app
  }

  it('offers a new tileset of the right type if there is none', async () => {
    const { editor } = await open(() => null)
    expect(editor.hasText(missing)).toBe(true)
    await editor.clickButton('New tileset')
    expect(editor.openDialogs()).toEqual(['New Tileset'])
    expect([...document.querySelectorAll('[role="dialog"] [role="combobox"]')].map((select) => select.textContent)).toEqual([type])
  })

  it('points to the selection after "No tileset" was chosen', async () => {
    const { editor } = await open((tileset) => tileset)
    expect(editor.paletteSize()).toBe(3)
    expect(editor.hasText(NOT_SELECTED)).toBe(false)
    await editor.chooseTileset('No tileset')
    expect(editor.hasText(NOT_SELECTED)).toBe(true)
    expect(editor.hasButton('New tileset')).toBe(false)
  })

  it.each<[string, Partial<Tileset>]>([
    ['without any tile', { tiles: [], groups: [] }],
    ['with an empty group', { tiles: [], groups: [makeTileGroup('a', 'Empty', 'floor', 2, 1, [])] }],
    ['with a tile map and an empty group', { tiles: [], tileMap: { '0,0': {} }, groups: [makeTileGroup('a', 'Empty', 'floor', 2, 1, [])] }],
  ])('offers to add tiles to a tileset %s', async (_, changes) => {
    const { api, editor, store } = await open((tileset) => ({ ...tileset, ...changes }))
    expect(editor.hasText(NO_TILES)).toBe(true)
    expect(editor.paletteSize()).toBe(0)
    await editor.clickButton('Add tiles')
    expect(editor.openDialogs()).toEqual(['Import tiles'])
    expect(document.querySelector('[role="dialog"] [role="combobox"]')?.textContent).toBe(name)

    // The first tile was added.
    api.data.tilesets = api.data.tilesets.map((tileset) => (tileset.id === id ? { ...makeTileset(id, name, 1), type: tileset.type, metadata: tileset.metadata } : tileset))
    await act(async () => { store.dispatch(editorApi.util.invalidateTags([{ type: 'Tileset', id: 'PROJECT-1' }])) })
    await editor.wait(500)
    expect(editor.hasText(NO_TILES)).toBe(false)
    expect(editor.paletteSize()).toBe(1)
  })
})

describe('TESS-320: a tileset list that is not known', () => {
  it('shows nothing while it is loading', async () => {
    const { editor } = await renderEditor({ api: (api) => api.when(LIST, { delay: 3000 }) })
    expect([editor.hasText(CASES[0].missing), editor.hasText(NOT_SELECTED)]).toEqual([false, false])
    await editor.wait(3000)
    expect(editor.paletteSize()).toBe(3)
  })

  it('is reported when it failed, and can be loaded again', async () => {
    const { api, editor } = await renderEditor({ api: (api) => api.when(LIST, { status: 500 }) })
    expect(editor.hasText('Could not load the tilesets.')).toBe(true)
    api.when(LIST, {})
    await editor.clickButton('Try again')
    await editor.wait(500)
    expect(editor.hasText('Could not load the tilesets.')).toBe(false)
    expect(editor.paletteSize()).toBe(3)
  })
})
