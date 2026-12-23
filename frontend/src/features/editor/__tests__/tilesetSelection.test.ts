// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { selectActiveTilesetId } from '../model/editorSlice'
import { makeTileset, PROPS_ID, TERRAIN_ID, type EditorData } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

const DESERT_ID = 11
const removeTileset = (id: number) => (data: EditorData) => {
  data.tilesets = data.tilesets.filter((tileset) => tileset.id !== id)
}

describe('TESS-47: a tab without a matching tileset', () => {
  it('shows an empty Objects tab when there are only background tilesets', async () => {
    const { editor, store } = await renderEditor({ data: removeTileset(PROPS_ID) })
    expect(editor.paletteSize()).toBe(3)

    await editor.selectTab('Objects')
    expect(selectActiveTilesetId(store.getState())).toBeNull()
    expect(editor.chosenTileset()).toBe('No tileset')
    expect(editor.paletteSize()).toBe(0)

    await editor.selectTab('Background')
    expect(editor.chosenTileset()).toBe('Terrain')
    expect(editor.paletteSize()).toBe(3)
  })

  it('opens with an empty Background tab when there are only object tilesets', async () => {
    const { editor, store } = await renderEditor({ data: removeTileset(TERRAIN_ID) })
    expect(selectActiveTilesetId(store.getState())).toBeNull()
    expect(editor.chosenTileset()).toBe('No tileset')
    expect(editor.paletteSize()).toBe(0)

    await editor.selectTab('Objects')
    expect(editor.chosenTileset()).toBe('Props')
    expect(editor.paletteSize()).toBe(3)

    await editor.selectTab('Background')
    expect(editor.paletteSize()).toBe(0)
  })
})

describe('choosing a tileset', () => {
  it('selects a matching tileset on each tab and keeps it on the Events and Collision tabs', async () => {
    const { editor, store } = await renderEditor()
    const selected: unknown[] = []
    for (const tab of ['Objects', 'Events', 'Collision', 'Background', 'Events'] as const) {
      await editor.selectTab(tab)
      selected.push(selectActiveTilesetId(store.getState()))
    }
    expect(selected).toEqual([PROPS_ID, PROPS_ID, PROPS_ID, TERRAIN_ID, TERRAIN_ID])
  })

  it('prefers a tileset that the map uses', async () => {
    const { editor } = await renderEditor({ data: (data) => { data.tilesets.unshift(makeTileset(DESERT_ID, 'Desert', 2)) } })
    await editor.selectTab('Objects')
    await editor.selectTab('Background')
    expect(editor.chosenTileset()).toBe('Terrain')

    await editor.chooseTileset('Desert')
    expect(editor.chosenTileset()).toBe('Desert')
    expect(editor.paletteSize()).toBe(2)
  })

  it('TESS-47: keeps "No tileset" until the tab changes', async () => {
    const { editor } = await renderEditor()
    await editor.chooseTileset('No tileset')
    await editor.wait(1000)
    expect(editor.chosenTileset()).toBe('No tileset')
    expect(editor.paletteSize()).toBe(0)

    await editor.selectTab('Objects')
    expect(editor.chosenTileset()).toBe('Props')
    await editor.selectTab('Background')
    expect(editor.chosenTileset()).toBe('Terrain')
  })
})
