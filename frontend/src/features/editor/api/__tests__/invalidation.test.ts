import { configureStore } from '@reduxjs/toolkit'
import { afterEach, expect, it, vi } from 'vitest'
import { mapApi } from '../../maps'
import { editorApi } from '../editorApi'

const PROJECT_ID = 1

afterEach(() => { vi.unstubAllGlobals() })

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })

/** A server whose first list of maps comes back only when `answer` is called, with the maps from the time of the request. */
function setup() {
  const maps = [{ id: 1, name: 'Village' }]
  const waiting: Array<() => void> = []
  let mapRequests = 0
  vi.stubGlobal('fetch', async (input: Request | string) => {
    const { method, url } = new Request(input)
    if (method === 'POST') {
      maps.push({ id: 2, name: 'Cave' })
      return json({ id: 2, name: 'Cave' })
    }
    if (!url.endsWith('/maps')) return json([])
    mapRequests += 1
    const response = json(maps)
    if (mapRequests === 1) await new Promise<void>((resolve) => { waiting.push(resolve) })
    return response
  })
  const store = configureStore({
    reducer: { auth: () => ({ token: null }), [editorApi.reducerPath]: editorApi.reducer },
    middleware: (getDefault) => getDefault().concat(editorApi.middleware),
  })
  const { listMaps, listMapGroups, createMap } = mapApi.endpoints
  return {
    answer: () => { for (const resolve of waiting) resolve() },
    names: () => listMaps.select(PROJECT_ID)(store.getState() as never).data?.map(({ name }) => name),
    requests: () => mapRequests,
    loadMaps: () => store.dispatch(listMaps.initiate(PROJECT_ID)),
    subscribeToGroups: () => store.dispatch(listMapGroups.initiate(PROJECT_ID)),
    createMap: () => store.dispatch(createMap.initiate({ projectId: PROJECT_ID, body: { name: 'Cave', width: 5, height: 5 } })),
  }
}

it.each([
  ['before', true],
  ['after', false],
])('TESS-490: reloads a slow list after a change, also if a cached query gets another subscription %s it', async (_, isBefore) => {
  const app = setup()
  await app.subscribeToGroups()
  const loading = app.loadMaps()
  if (isBefore) await app.subscribeToGroups()
  await app.createMap()
  if (!isBefore) await app.subscribeToGroups()
  app.answer()
  await loading
  await vi.waitFor(() => { expect(app.names()).toEqual(['Village', 'Cave']) })
  expect(app.requests()).toBe(2)
})
