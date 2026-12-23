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
      await act(async () => { await vi.advanceTimersByTimeAsync(10) })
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
    edit: (changes: Partial<GameMap>) => act(async () => {
      current.setDraftMap((map) => (map ? { ...map, ...changes } : map))
    }),
    flushDraft: () => act(async () => current.flushDraft()),
    /** Resolves to the error if saving fails. */
    saveMap: async (map: GameMap) => {
      let error: unknown = null
      await act(async () => { await current.saveMap(map).catch((reason: unknown) => { error = reason }) })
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

  it('saves only the last of several quick edits', async () => {
    const { api, edit, wait } = await renderAutosave()
    await edit({ name: 'A' })
    await wait(500)
    await edit({ name: 'B' })
    await wait(AUTOSAVE_DELAY - 10)
    expect(api.saves(VILLAGE_ID)).toEqual([])
    await wait(10)
    expect(api.saves(VILLAGE_ID).map((map) => map.name)).toEqual(['B'])
  })

  it('sends only the editable fields of the map', async () => {
    const { api, edit, flushDraft } = await renderAutosave()
    await edit({ spawnPoint: undefined })
    await flushDraft()
    expect(Object.keys(api.saves(VILLAGE_ID)[0]).sort()).toEqual([
      'height', 'layers', 'name', 'objects', 'spawnPoint', 'tileHeight', 'tileWidth', 'width',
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

  it('sends an edit again on flush when saving it failed', async () => {
    const { api, edit, flushDraft, wait } = await renderAutosave()
    api.when('PUT /api/maps/1', { status: 500 })
    await edit({ name: 'A' })
    await wait(AUTOSAVE_DELAY)
    await flushDraft()
    expect(api.saves(VILLAGE_ID)).toHaveLength(2)
  })

  it('saves a pending edit on unmount', async () => {
    const { api, edit, unmount } = await renderAutosave()
    await edit({ name: 'A' })
    await unmount()
    expect(api.saves(VILLAGE_ID).map((map) => map.name)).toEqual(['A'])
  })

  it('replaces the draft with the response of an immediate save', async () => {
    const { draft, saveMap } = await renderAutosave()
    expect(await saveMap({ ...draft()!, name: 'Harbor' })).toBeNull()
    expect(draft()?.name).toBe('Harbor')
  })

  it('rejects and keeps the draft when an immediate save fails', async () => {
    const { api, draft, saveMap } = await renderAutosave()
    api.when('PUT /api/maps/1', { status: 500 })
    expect(await saveMap({ ...draft()!, name: 'Harbor' })).toMatchObject({ status: 500 })
    expect(draft()?.name).toBe('Village')
  })
})
