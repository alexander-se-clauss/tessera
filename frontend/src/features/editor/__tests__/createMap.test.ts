// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { selectActiveGroupId, selectActiveMapId } from '../model/editorSlice'
import { AUTOSAVE_DELAY, renderEditor } from './harness/renderEditor'

const LIST = 'GET /api/projects/1/maps'
const SAVE = 'PUT /api/maps/1'

/** Erases a cell, so that the map is still saving when the new one is created. */
async function openWithDelays(delays: Record<string, number>) {
  const app = await renderEditor()
  for (const [route, delay] of Object.entries(delays)) app.api.when(route, { delay })
  await app.editor.selectTool('Eraser')
  await app.editor.click([0, 0])
  await app.editor.wait(AUTOSAVE_DELAY)
  return app
}

async function nameMap({ editor }: Awaited<ReturnType<typeof openWithDelays>>) {
  await editor.typeInto('Map name', 'Harbor')
  await editor.clickButton('Create')
}

describe.each<[string, Record<string, number>]>([
  ['fast', {}],
  ['slow', { [LIST]: 3000 }],
  ['delayed by another request', { [LIST]: 1000, [SAVE]: 3000 }],
])('TESS-252: when the map list is %s', (_name, delays) => {
  it('opens a new map and keeps it open', async () => {
    const app = await openWithDelays(delays)
    const opened = [selectActiveMapId(app.store.getState())]
    app.store.subscribe(() => {
      const next = selectActiveMapId(app.store.getState())
      if (next !== opened.at(-1)) opened.push(next)
    })
    await app.editor.openMenu('Maps', 'New Map…')
    await nameMap(app)
    await app.editor.wait(500)
    const created = app.api.data.maps.at(-1)!
    expect(created.name).toBe('Harbor')
    expect(selectActiveMapId(app.store.getState())).toBe(created.id)

    await app.editor.wait(6000)
    expect(opened).toEqual([1, created.id])
    expect(app.editor.tree().filter((entry) => entry === 'Harbor')).toHaveLength(1)
  })

  it('shows the group of a new map with the map', async () => {
    const app = await openWithDelays(delays)
    await app.editor.addMapToGroup('Overworld')
    await nameMap(app)
    await app.editor.wait(7000)
    expect(app.editor.tree()[0]).toBe('Overworld 1')
    expect(selectActiveMapId(app.store.getState())).toBeNull()
    expect(selectActiveGroupId(app.store.getState())).toBe(app.api.data.maps.at(-1)!.mapGroupId)
  })
})

it('TESS-252: shows a new map in its group at once while a save is running', async () => {
  const app = await openWithDelays({ [SAVE]: 3000 })
  await app.editor.addMapToGroup('Overworld')
  await nameMap(app)
  await app.editor.wait(100)
  expect(app.editor.tree()[0]).toBe('Overworld 1')
})
