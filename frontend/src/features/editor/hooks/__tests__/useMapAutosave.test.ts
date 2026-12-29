// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { setCredentials } from '../../../auth/model/authSlice'
import { FOREST_ID, makeEditorData, VILLAGE_ID } from '../../__tests__/harness/fixtures'
import { createMockApi, TEST_TOKEN, TEST_USER } from '../../__tests__/harness/mockApi'
import { AUTOSAVE_DELAY, createTestStore } from '../../__tests__/harness/renderEditor'
import type { GameMap } from '../../model/types'
import { useMapAutosave } from '../useMapAutosave'

async function renderAutosave() {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const api = createMockApi(makeEditorData())
  vi.stubGlobal('fetch', api.fetch)
  const store = createTestStore()
  store.dispatch(setCredentials({ token: TEST_TOKEN, user: TEST_USER }))

  let current: ReturnType<typeof useMapAutosave>
  function Probe({ mapId }: { mapId: number | null }) {
    const autosave = useMapAutosave(mapId)
    // Hands the latest result to the test.
    current = autosave
    return null
  }

  const root = createRoot(document.createElement('div'))
  const open = (mapId: number | null) => act(async () => {
    root.render(createElement(Provider, { store, children: createElement(Probe, { mapId }) }))
  })
  const wait = async (ms: number) => {
    for (let passed = 0; passed < ms; passed += 10) {
      await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(10, ms - passed)) })
    }
  }
  const unmount = () => act(async () => root.unmount())

  onTestFinished(async () => {
    await unmount()
    await vi.advanceTimersByTimeAsync(3000)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  await open(VILLAGE_ID)
  await wait(3000)
  api.calls.length = 0

  return {
    api,
    open,
    wait,
    unmount,
    draft: () => current.draftMap,
    saveState: () => current.saveState,
    edit: (changes: Partial<GameMap>) => act(async () => {
      current.setDraftMap((map) => (map ? { ...map, ...changes } : map))
    }),
    /** Like an edit that waits for a request: uses the `setDraftMap` of now, but later. */
    startEdit: (changes: Partial<GameMap>) => {
      const { setDraftMap } = current
      return () => act(async () => { setDraftMap((map) => (map ? { ...map, ...changes } : map)) })
    },
    flushDraft: () => act(async () => current.flushDraft()),
    /** Does not wait for the response. */
    startRename: (name: string) => act(async () => { void current.renameMap(name) }),
    /** Resolves to the error if saving fails. */
    renameMap: async (name: string) => {
      let error: unknown = null
      await act(async () => { await current.renameMap(name).catch((reason: unknown) => { error = reason }) })
      return error
    },
  }
}

describe('useMapAutosave', () => {
  it('loads the active map and drops the draft when no map is active', async () => {
    const { draft, open } = await renderAutosave()
    expect(draft()?.name).toBe('Village')
    await open(null)
    expect(draft()).toBeNull()
  })

  it('starts the delay again with every edit, and saves only the last one', async () => {
    const { api, edit, wait } = await renderAutosave()
    await edit({ name: 'A' })
    await wait(500)
    await edit({ name: 'B' })
    await wait(AUTOSAVE_DELAY - 1)
    expect(api.saves(VILLAGE_ID)).toEqual([])
    await wait(1)
    expect(api.saves(VILLAGE_ID).map((map) => map.name)).toEqual(['B'])
  })

  it('sends only the editable fields of the map', async () => {
    const { api, edit, flushDraft } = await renderAutosave()
    await edit({ spawnPoint: undefined })
    await flushDraft()
    expect(Object.keys(api.saves(VILLAGE_ID)[0]).sort()).toEqual([
      'enemies', 'height', 'layers', 'name', 'npcs', 'objects', 'phases', 'spawnPoint', 'tileHeight', 'tileWidth', 'version', 'width',
    ])
    expect(api.saves(VILLAGE_ID)[0].spawnPoint).toBeNull()
  })

  it('saves at once when flushed, and not again after the delay', async () => {
    const { api, edit, flushDraft, open, wait } = await renderAutosave()
    await edit({ name: 'A' })
    await flushDraft()
    expect(api.saves(VILLAGE_ID).map((map) => map.name)).toEqual(['A'])
    await open(FOREST_ID)
    await wait(3000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  it('sends nothing on flush or unmount without an unsaved edit', async () => {
    const { api, edit, flushDraft, unmount, wait } = await renderAutosave()
    await flushDraft()
    expect(api.saves(VILLAGE_ID)).toEqual([])
    await edit({ name: 'A' })
    await wait(3000)
    await flushDraft()
    await unmount()
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  it.each<[string, (autosave: Awaited<ReturnType<typeof renderAutosave>>) => Promise<void>]>([
    ['another map is opened', ({ open }) => open(FOREST_ID)],
    ['no map is active, like in a map group', ({ open }) => open(null)],
    ['the editor is closed', ({ unmount }) => unmount()],
  ])('sends nothing without an edit when %s', async (_name, leave) => {
    const autosave = await renderAutosave()
    await leave(autosave)
    await autosave.wait(3000)
    expect(autosave.api.calls.filter((call) => call.method === 'PUT')).toEqual([])
  })

  it('reports the save state', async () => {
    const { api, edit, saveState, wait } = await renderAutosave()
    api.when('PUT /api/maps/1', { delay: 300 })
    expect(saveState()).toEqual({ status: 'saved' })
    await edit({ name: 'A' })
    expect(saveState()).toEqual({ status: 'saving' })
    await wait(AUTOSAVE_DELAY + 200)
    expect(saveState()).toEqual({ status: 'saving' })
    await wait(200)
    expect(saveState()).toEqual({ status: 'saved' })
  })

  it('tries a failed save once more on unmount and then stops', async () => {
    const { api, edit, unmount, wait } = await renderAutosave()
    api.when('PUT /api/maps/1', { status: 500 })
    await edit({ name: 'A' })
    await wait(AUTOSAVE_DELAY)
    await unmount()
    await wait(20_000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(2)
  })

  it('saves a pending edit on unmount', async () => {
    const { api, edit, unmount } = await renderAutosave()
    await edit({ name: 'A' })
    await unmount()
    expect(api.saves(VILLAGE_ID).map((map) => map.name)).toEqual(['A'])
  })

  it('renames the map at once, together with unsaved edits', async () => {
    const { api, draft, edit, renameMap, wait } = await renderAutosave()
    await edit({ spawnPoint: { x: 1, y: 2 } })
    expect(await renameMap('Harbor')).toBeNull()
    expect(draft()).toMatchObject({ name: 'Harbor', spawnPoint: { x: 1, y: 2 } })
    await wait(3000)
    expect(api.saves(VILLAGE_ID)).toEqual([expect.objectContaining({ name: 'Harbor', spawnPoint: { x: 1, y: 2 } })])
  })

  it('keeps the old name and saves the other edits when renaming fails', async () => {
    const { api, draft, edit, renameMap, wait } = await renderAutosave()
    api.when('PUT /api/maps/1', { status: 500 })
    await edit({ spawnPoint: { x: 1, y: 2 } })
    expect(await renameMap('Harbor')).toMatchObject({ status: 500 })
    expect(draft()?.name).toBe('Village')
    api.when('PUT /api/maps/1', {})
    await wait(3000)
    expect(api.storedMap(VILLAGE_ID)).toMatchObject({ name: 'Village', spawnPoint: { x: 1, y: 2 } })
  })

  it('keeps edits made while the map is renamed', async () => {
    const { api, draft, edit, startRename, wait } = await renderAutosave()
    api.when('PUT /api/maps/1', { delay: 300 })
    await startRename('Harbor')
    await edit({ spawnPoint: { x: 1, y: 2 } })
    await wait(5000)
    expect(draft()).toMatchObject({ name: 'Harbor', spawnPoint: { x: 1, y: 2 } })
    expect(api.storedMap(VILLAGE_ID)).toMatchObject({ name: 'Harbor', spawnPoint: { x: 1, y: 2 } })
  })

  it('TESS-53: does not rename another map that was opened in the meantime', async () => {
    const { api, draft, open, startRename, wait } = await renderAutosave()
    api.when('PUT /api/maps/1', { delay: 300 })
    await startRename('Harbor')
    await open(FOREST_ID)
    await wait(3000)
    expect(draft()).toMatchObject({ id: FOREST_ID, name: 'Forest' })
    expect(api.storedMap(VILLAGE_ID).name).toBe('Harbor')
    expect(api.saves(FOREST_ID)).toEqual([])
  })

  it('TESS-52: ignores a late edit that was started on the previous map', async () => {
    const { api, draft, open, startEdit, wait } = await renderAutosave()
    const finishEdit = startEdit({ name: 'Late' })
    await open(FOREST_ID)
    await wait(1000)
    await finishEdit()
    await wait(3000)
    expect(draft()?.name).toBe('Forest')
    expect(api.calls.filter((call) => call.method === 'PUT')).toEqual([])
  })

  it('shows changes from the server after a save', async () => {
    const { api, draft, edit, wait } = await renderAutosave()
    api.when('GET /api/maps/1', { delay: 100 })
    await edit({ name: 'A' })
    await wait(AUTOSAVE_DELAY + 50)
    const before = draft()?.updatedAt
    await wait(1000)
    expect(draft()?.updatedAt).toBe(api.storedMap(VILLAGE_ID).updatedAt)
    expect(draft()?.updatedAt).not.toBe(before)
  })
})
