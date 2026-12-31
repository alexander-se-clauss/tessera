// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { editorApi } from '../api/editorApi'
import { mapApi } from '../maps'
import { type EditorData, FOREST_ID, makeEvent, VILLAGE_ID } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

// happy-dom does not load images, so the preview opens but never starts the engine.
const CLOSE_PREVIEW = '×'
const NO_PROBLEMS = 'No problems found.'

const problems = (group: 'Prevents Play' | 'Warnings') => (
  [...document.querySelectorAll<HTMLButtonElement>(`[role="group"][aria-label="${group}"] button`)]
)
const texts = (group: 'Prevents Play' | 'Warnings') => problems(group).map(({ textContent }) => textContent)
const status = () => [...document.querySelectorAll('[role="status"]')].map((element) => element.textContent).join()

const warpToForest = (x = 2, y = 2) => makeEvent(500, 2, 2, { properties: { destination: { mapId: FOREST_ID, x, y } } })

async function openEvents(data?: (data: EditorData) => void) {
  const app = await renderEditor({ data: (stored) => { stored.events = [warpToForest()]; data?.(stored) } })
  await app.editor.selectTab('Events')
  await app.editor.wait(500)
  return {
    ...app,
    reload: async () => {
      await act(async () => { app.store.dispatch(editorApi.util.resetApiState()) })
      await app.editor.wait(1000)
    },
    async show(group: 'Prevents Play' | 'Warnings') {
      await act(async () => { problems(group)[0].click() })
      await app.editor.wait(500)
    },
  }
}

describe('TESS-432: problems in the Events tab', () => {
  it('show a warp to a deleted map until it has another destination', async () => {
    const { editor, store } = await openEvents()
    expect(editor.hasText(NO_PROBLEMS)).toBe(true)
    await act(async () => { await store.dispatch(mapApi.endpoints.deleteMap.initiate({ mapId: FOREST_ID, projectId: 1 })) })
    await editor.wait(500)
    expect(texts('Warnings')).toEqual(['warp · Village, col 2, row 2The destination map no longer exists.'])

    await editor.selectTool('Eraser')
    await editor.click([2, 2])
    await editor.wait(500)
    expect([texts('Warnings'), editor.hasText(NO_PROBLEMS)]).toEqual([[], true])
  })

  it('show a warp to a map that became smaller, and open the event on its own map', async () => {
    const { api, editor, reload, show } = await openEvents((data) => { data.events = [warpToForest(4, 3)] })
    await editor.clickText('Forest')
    await editor.wait(500)
    api.changeMapElsewhere(FOREST_ID, { width: 3 })
    await reload()
    expect(texts('Warnings')).toEqual(['warp · Village, col 2, row 2The arrival is outside of the map: Forest, col 4, row 3.'])
    await show('Warnings')
    expect(editor.selectedCell()).toBe('2, 2')

    api.changeMapElsewhere(FOREST_ID, { width: 5 })
    await reload()
    expect(texts('Warnings')).toEqual([])
  })

  it('show an event whose sender was erased, before anything is saved', async () => {
    const { editor } = await openEvents((data) => {
      data.events = [
        makeEvent(500, 2, 2, { name: 'intro', type: 'message', properties: { text: 'Hi', activation: 'on_trigger', listener: { triggerId: 'gate' } } }),
      ]
      data.maps[0].objects.find(({ id }) => id === 'crate-1')!.properties.emitter = { triggerId: 'gate', condition: 'on_touched' }
    })
    expect(editor.hasText(NO_PROBLEMS)).toBe(true)
    await editor.selectTab('Objects')
    await editor.selectTool('Eraser')
    await editor.click([3, 1])
    await editor.selectTab('Events')
    expect(texts('Warnings')).toEqual(['intro · Village, col 2, row 2It waits for a trigger that nothing on this map sends: gate.'])
  })

  it('open the object that waits on another map', async () => {
    const { editor, show } = await openEvents((data) => {
      data.maps[1].objects = [{ ...data.maps[0].objects[0], id: 'door', x: 1, y: 2 }]
      data.maps[1].objects[0].properties = { ...data.maps[1].objects[0].properties, listener: { triggerId: 'gone' } }
    })
    await show('Warnings')
    expect([editor.property('Name'), editor.hasText('Trigger no longer exists')]).toEqual(['Crate', true])
  })

  it('can be loaded again when the events of a map failed', async () => {
    const { api, editor } = await renderEditor()
    api.when(`GET /api/maps/${FOREST_ID}/events`, { status: 500 })
    await editor.selectTab('Events')
    await editor.wait(500)
    expect(editor.hasText('The events of some maps could not be loaded.')).toBe(true)
    api.when(`GET /api/maps/${FOREST_ID}/events`, {})
    await editor.clickButton('Try again')
    await editor.wait(500)
    expect(editor.hasText('The events of some maps could not be loaded.')).toBe(false)
  })
})

describe('TESS-505: the section "Problems"', () => {
  const header = () => [...document.querySelectorAll<HTMLElement>('button[aria-expanded]')].find(({ textContent }) => textContent?.startsWith('Problems'))!

  it('is closed without a problem, and opens with the first one', async () => {
    const { editor, store } = await openEvents()
    expect([header().textContent, header().getAttribute('aria-expanded')]).toEqual(['ProblemsNone', 'false'])
    await act(async () => { await store.dispatch(mapApi.endpoints.deleteMap.initiate({ mapId: FOREST_ID, projectId: 1 })) })
    await editor.wait(500)
    expect([header().textContent, header().getAttribute('aria-expanded')]).toEqual(['Problems1', 'true'])
  })

  it('opens when a check failed', async () => {
    const { api, editor } = await renderEditor({ data: (data) => { data.events = [warpToForest()] } })
    api.when(`GET /api/maps/${FOREST_ID}/events`, { status: 500 })
    await editor.selectTab('Events')
    await editor.wait(500)
    expect([header().textContent, header().getAttribute('aria-expanded')]).toEqual(['ProblemsNot checked', 'true'])
  })

  it('leads from a problem of Game Start to its settings', async () => {
    const { editor, show } = await openEvents((data) => { data.projects[0].entryPoint = { mapId: VILLAGE_ID, x: 4, y: 3 } })
    await show('Prevents Play')
    expect(editor.hasText('Game Start Properties')).toBe(true)
  })
})

describe('TESS-432: Play with an invalid Game Start', () => {
  const inWall = (data: EditorData) => { data.projects[0].entryPoint = { mapId: VILLAGE_ID, x: 4, y: 3 } }

  it('says why, until Game Start is moved', async () => {
    const { editor } = await openEvents(inWall)
    expect(texts('Prevents Play')).toEqual(['Game Start · Village, col 4, row 3The player would be stuck in solid terrain.'])
    await editor.clickButton('Play')
    expect([status(), editor.hasButton(CLOSE_PREVIEW)]).toEqual(['Game Start is in solid terrain, so the player would be stuck.', false])

    await editor.clickButton('Game Start')
    await editor.click([1, 1])
    await editor.wait(500)
    expect(texts('Prevents Play')).toEqual([])
    await editor.clickButton('Play')
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
  })

  it.each<[string, (data: EditorData) => void, string]>([
    ['missing map', (data) => { data.projects[0].entryPoint = { mapId: 99, x: 0, y: 0 } }, 'Game Start is on a map that no longer exists.'],
    ['smaller map', (data) => { data.projects[0].entryPoint = { mapId: FOREST_ID, x: 7, y: 0 } }, 'Game Start is outside of its map.'],
  ])('still plays from a test position: %s', async (_name, data, reason) => {
    const { editor } = await openEvents(data)
    await editor.clickButton('Play')
    await editor.wait(500)
    expect([status(), editor.hasButton(CLOSE_PREVIEW)]).toEqual([reason, false])

    await editor.rightClick([3, 2])
    await editor.clickMenuItem('Test from here')
    await editor.clickButton('Play')
    expect(editor.hasButton(CLOSE_PREVIEW)).toBe(true)
    expect(problems('Prevents Play')).toHaveLength(1)
  })

  it('does not start from a test position in a wall', async () => {
    const { editor } = await openEvents()
    await editor.rightClick([4, 3])
    await editor.clickMenuItem('Test from here')
    await editor.clickButton('Play')
    expect([status(), editor.hasButton(CLOSE_PREVIEW)]).toEqual(['The test position is in solid terrain, so the player would be stuck.', false])
  })
})
