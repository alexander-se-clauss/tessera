// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { TERRAIN_ID, tileImageUrl, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'

const DIALOG = 'Map changed elsewhere'
const MESSAGE = '"Village" was changed elsewhere'
const OWN_TILES = ['0,0:10/0', '1,0:10/0', '2,0:10/1']

const alertText = () => document.querySelector('[role="alert"]')?.textContent ?? null

/** Paints a tile after the map was renamed in another tab. */
async function renderConflict() {
  const result = await renderEditor()
  result.api.changeMapElsewhere(VILLAGE_ID, { name: 'Harbor' })
  await result.editor.selectTile(1)
  await result.editor.click([2, 0])
  await result.editor.wait(AUTOSAVE_DELAY + 500)
  return result
}

describe('TESS-57: a map that was changed elsewhere', () => {
  it('is not overwritten, and the own changes stay', async () => {
    const { api, editor } = await renderConflict()

    expect(alertText()).toContain(MESSAGE)
    expect(api.storedMap(VILLAGE_ID).name).toBe('Harbor')
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).not.toContain('2,0:10/1')
    expect(editor.shownTile([2, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))

    await editor.wait(100_000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  it('is replaced when the user keeps the own changes, also those made after the conflict', async () => {
    const { api, editor } = await renderConflict()
    await editor.click([3, 0])
    await editor.clickButton('Resolve')
    await editor.clickButton('Keep my changes')
    await editor.wait(2000)

    expect(editor.openDialogs()).toEqual([])
    expect(alertText()).toBeNull()
    expect(api.storedMap(VILLAGE_ID).name).toBe('Village')
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual([...OWN_TILES, '3,0:10/1'])

    await editor.click([4, 0])
    await editor.wait(2000)
    expect(alertText()).toBeNull()
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toContain('4,0:10/1')
  })

  it('is loaded when the user discards the own changes', async () => {
    const { api, editor } = await renderConflict()
    await editor.clickButton('Resolve')
    await editor.clickButton('Discard my changes')
    await editor.wait(2000)

    expect(editor.openDialogs()).toEqual([])
    expect(alertText()).toBeNull()
    expect(editor.shownTile([2, 0])).not.toBe(tileImageUrl(TERRAIN_ID, 1))
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)

    await editor.click([3, 0])
    await editor.wait(2000)
    expect(alertText()).toBeNull()
    expect(api.storedMap(VILLAGE_ID).name).toBe('Harbor')
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toContain('3,0:10/1')
  })

  it('can be resolved after another map was opened', async () => {
    const { api, editor } = await renderConflict()
    await editor.clickText('Forest')
    await editor.wait(500)
    expect(alertText()).toContain(MESSAGE)
    await editor.clickButton('Resolve')
    await editor.clickButton('Keep my changes')
    await editor.wait(2000)

    expect(alertText()).toBeNull()
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual(OWN_TILES)
  })

  it('shows why resolving failed and keeps the own changes', async () => {
    const { api, editor } = await renderConflict()
    api.when('GET /api/maps/1', { status: 500 })
    await editor.clickButton('Resolve')
    await editor.clickButton('Discard my changes')
    await editor.wait(500)

    expect(editor.openDialogs()).toEqual([DIALOG])
    expect(editor.hasText('Could not resolve the conflict. Check your connection and try again.')).toBe(true)
    expect(editor.shownTile([2, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))
  })

  it('stops the logout until the conflict is resolved', async () => {
    const { editor, store } = await renderConflict()
    const logOut = async () => {
      await editor.clickButton('T')
      await editor.clickMenuItem('Logout')
      await editor.wait(500)
    }
    await logOut()
    expect(store.getState().auth.token).not.toBeNull()
    expect(editor.openDialogs()).toEqual([DIALOG])

    await editor.clickButton('Discard my changes')
    await editor.wait(1000)
    await logOut()
    expect(store.getState().auth.token).toBeNull()
  })

  it('stops closing the project, also when only the last save finds the conflict', async () => {
    const { api, editor } = await renderEditor()
    api.changeMapElsewhere(VILLAGE_ID, { name: 'Harbor' })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.openMenu('Project', 'Close Project')
    await editor.wait(500)

    expect(editor.openDialogs()).toEqual([DIALOG])
    expect(editor.shownTile([2, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))
  })

  it('is no conflict after only its position in the group was changed', async () => {
    const { api, editor } = await renderEditor()
    Object.assign(api.storedMap(VILLAGE_ID), { gridCol: 1, gridRow: 1 })
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(2000)

    expect(alertText()).toBeNull()
    expect(api.storedMap(VILLAGE_ID).gridCol).toBe(1)
  })
})
