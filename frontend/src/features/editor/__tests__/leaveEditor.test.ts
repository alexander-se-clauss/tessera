// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { clearSession } from '../../auth/model/authSlice'
import { selectActiveProjectId } from '../model/editorSlice'
import { TERRAIN_ID, tileImageUrl, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'

type App = Awaited<ReturnType<typeof renderEditor>>

const SAVE_MAP = 'PUT /api/maps/1'
const DELETE_EVENT = 'DELETE /api/events/500'
const LEAVE_DIALOG = 'Leave without saving?'
const CONFLICT_DIALOG = 'Map changed elsewhere'
const OWN_TILE = '2,0:10/1'

async function paintTile({ editor }: App) {
  await editor.selectTile(1)
  await editor.click([2, 0])
}

async function deleteEvent({ editor }: App) {
  await editor.selectTab('Events')
  await editor.selectTool('Eraser')
  await editor.click([2, 2])
}

const isStored = ({ api }: App) => tilesOf(api.storedMap(VILLAGE_ID), 'background').includes(OWN_TILE)

describe('the back button of the browser', () => {
  it('leaves at once without unsaved changes', async () => {
    const app = await renderEditor()
    await app.goBack()
    expect(app.path()).toBe('/projects')
    expect(app.editor.openDialogs()).toEqual([])
    expect(app.api.calls.filter((call) => call.method !== 'GET')).toEqual([])
  })

  it('stores a pending change first and then leaves without a question', async () => {
    const app = await renderEditor()
    app.api.when(SAVE_MAP, { delay: 1000 })
    await paintTile(app)
    await app.goBack()
    await app.editor.wait(500)
    expect(app.path()).toBe('/dashboard')

    await app.editor.wait(1000)
    expect(app.path()).toBe('/projects')
    expect(isStored(app)).toBe(true)
    expect(app.api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  it.each([
    ['map', SAVE_MAP, paintTile],
    ['event', DELETE_EVENT, deleteEvent],
  ])('asks when a change of the %s cannot be saved, and the user can stay', async (_name, request, change) => {
    const app = await renderEditor()
    app.api.when(request, { status: 500 })
    await change(app)
    await app.goBack()
    await app.editor.wait(500)
    expect(app.path()).toBe('/dashboard')
    expect(app.editor.openDialogs()).toEqual([LEAVE_DIALOG])

    await app.editor.clickButton('Stay')
    await app.editor.wait(500)
    expect(app.path()).toBe('/dashboard')
    expect(app.editor.openDialogs()).toEqual([])

    // The change is still there and is saved as soon as it works again.
    app.api.when(request, {})
    await app.editor.wait(10_000)
    expect(document.querySelector('[role="alert"]')).toBeNull()
    await app.goBack()
    expect(app.path()).toBe('/projects')
  })

  it('leaves without saving when the user agrees', async () => {
    const app = await renderEditor()
    app.api.when(SAVE_MAP, { status: 500 })
    await paintTile(app)
    await app.goBack()
    await app.editor.wait(500)
    const attempts = app.api.saves(VILLAGE_ID).length
    await app.editor.clickButton(LEAVE_DIALOG.replace('?', ''))
    await app.editor.wait(100_000)
    expect(app.path()).toBe('/projects')
    expect(app.api.saves(VILLAGE_ID)).toHaveLength(attempts)
  })

  it('asks to resolve a conflict', async () => {
    const app = await renderEditor()
    app.api.changeMapElsewhere(VILLAGE_ID, { name: 'Port' })
    await paintTile(app)
    await app.goBack()
    await app.editor.wait(500)
    expect(app.path()).toBe('/dashboard')
    expect(app.editor.openDialogs()).toEqual([CONFLICT_DIALOG])

    await app.editor.clickButton('Keep my changes')
    await app.editor.wait(1000)
    expect(app.path()).toBe('/dashboard')
    expect(app.editor.shownTile([2, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))
    await app.goBack()
    expect(app.path()).toBe('/projects')
    expect(isStored(app)).toBe(true)
  })
})

describe.each([
  ['Close Project', ({ editor }: App) => editor.openMenu('Project', 'Close Project')],
  ['Logout', async ({ editor }: App) => {
    await editor.clickButton('T')
    await editor.clickMenuItem('Logout')
  }],
])('%s', (_name, leave) => {
  const hasLeft = ({ store }: App) => selectActiveProjectId(store.getState()) === null

  it('asks when a change cannot be saved', async () => {
    const app = await renderEditor()
    app.api.when(SAVE_MAP, { status: 500 })
    await paintTile(app)
    await leave(app)
    await app.editor.wait(500)
    expect(hasLeft(app)).toBe(false)
    expect(app.editor.openDialogs()).toEqual([LEAVE_DIALOG])

    await app.editor.clickButton('Stay')
    expect(hasLeft(app)).toBe(false)
    expect(app.editor.shownTile([2, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))

    await leave(app)
    await app.editor.wait(500)
    await app.editor.clickButton('Leave without saving')
    await app.editor.wait(500)
    expect(hasLeft(app)).toBe(true)
  })
})

it('does not stop the redirect when the session ends', async () => {
  const app = await renderEditor()
  app.api.when(SAVE_MAP, { status: 500 })
  await paintTile(app)
  await app.editor.wait(AUTOSAVE_DELAY + 100)
  await act(async () => { app.store.dispatch(clearSession()) })
  await app.editor.wait(100)
  expect(app.path()).toBe('/login')
  expect(app.editor.openDialogs()).toEqual([])
})
