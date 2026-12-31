import { afterEach, expect, it, vi } from 'vitest'
import { makeEvent, makeMap, makeObject } from '../../../__tests__/harness/fixtures'
import { NO_EDITS, type PhaseEdits } from '../../../model/phases'
import { ObjectLifecycle } from '../ObjectLifecycle'
import { PreviewMapLoader } from '../PreviewMapLoader'

afterEach(() => vi.unstubAllGlobals())

function setup(authToken: string | null = 'token') {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  const map = makeMap(1, 'Start', { mapGroupId: 7, gridCol: 0, gridRow: 2 })
  const events = [makeEvent(1, 0, 0)]
  const objects = new ObjectLifecycle()
  const loader = new PreviewMapLoader(map, events, authToken, [], objects)
  return {
    request, map, events, initialMap: loader.initialMap,
    load: (id: number) => loader.loadMap(id),
    eventsFor: (id: number) => loader.eventsFor(id),
    neighbor: (direction: 'east' | 'west') => loader.resolveNeighborId(loader.initialMap, direction),
    cancel: () => loader.cancel(),
    collect: (id: number, item: string) => objects.remove(makeMap(id, 'Any'), item),
  }
}

function ok(data: unknown) {
  return { ok: true, json: async () => data }
}

it('seeds the cache with deep runtime clones and reuses them', async () => {
  const { request, map, events, initialMap, load, eventsFor } = setup()
  expect(await load(1)).toBe(initialMap)
  expect(initialMap).toEqual(map)
  expect(initialMap.layers[0]).not.toBe(map.layers[0])
  expect(eventsFor(1)).toEqual(events)
  expect(eventsFor(1)?.[0]).not.toBe(events[0])
  expect(request).not.toHaveBeenCalled()
})

it.each(['mapGroupId', 'gridCol', 'gridRow'] as const)('skips neighbors for null %s', async field => {
  const { initialMap, request, neighbor } = setup()
  initialMap[field] = null
  expect(await neighbor('east')).toBeNull()
  expect(request).not.toHaveBeenCalled()
})

it('shares neighbor responses across directions but not coordinates', async () => {
  const { request, neighbor, initialMap } = setup()
  request.mockResolvedValueOnce(ok({ east: { mapId: 2 } })).mockResolvedValueOnce(ok({ west: { mapId: 3 } }))
  expect(await neighbor('east')).toBe(2)
  expect(await neighbor('west')).toBeNull()
  initialMap.gridCol = 1
  expect(await neighbor('west')).toBe(3)
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    '/api/map-groups/7/neighbors?col=0&row=2', '/api/map-groups/7/neighbors?col=1&row=2',
  ])
})

it('loads map then events with auth, filters collected ids by map and caches results', async () => {
  const { request, collect, load, eventsFor } = setup()
  const keep = makeObject('keep', 'key', 1, 1)
  const map = makeMap(2, 'Next', { objects: [keep, makeObject('taken', 'key', 2, 1)] })
  const events = [makeEvent(2, 1, 1)]
  collect(1, 'keep')
  collect(2, 'taken')
  request.mockResolvedValueOnce(ok(map)).mockResolvedValueOnce(ok(events))
  const loaded = await load(2)
  expect(loaded?.objects).toEqual([{ ...keep, properties: { ...keep.properties, currentState: null } }])
  expect(eventsFor(2)).toEqual(events)
  expect(eventsFor(2)?.[0]).not.toBe(events[0])
  expect(await load(2)).toBe(loaded)
  const options = { headers: { Authorization: 'Bearer token' }, signal: expect.any(AbortSignal) }
  expect(request.mock.calls).toEqual([['/api/maps/2', options], ['/api/maps/2/events', options]])
})

it('retries missing maps and caches empty events after HTTP failure without auth', async () => {
  const { request, load, eventsFor } = setup(null)
  const map = makeMap(2, 'Next')
  request.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce(ok(map)).mockResolvedValueOnce({ ok: false })
  expect(await load(2)).toBeNull()
  const loaded = await load(2)
  expect(loaded).toEqual(map)
  expect(await load(2)).toBe(loaded)
  expect(eventsFor(2)).toEqual([])
  expect(request).toHaveBeenCalledTimes(3)
  expect(request).toHaveBeenCalledWith('/api/maps/2', { headers: undefined, signal: expect.any(AbortSignal) })
})

it('propagates rejected requests and retries the map when events reject', async () => {
  const { request, load, neighbor } = setup()
  const error = new Error('offline')
  request.mockRejectedValueOnce(error).mockRejectedValueOnce(error)
  await expect(neighbor('east')).rejects.toBe(error)
  await expect(load(2)).rejects.toBe(error)
  request.mockResolvedValueOnce(ok(makeMap(2, 'Next'))).mockRejectedValueOnce(error)
  await expect(load(2)).rejects.toBe(error)
  request.mockResolvedValueOnce({ ok: false })
  expect(await load(2)).toBeNull()
  expect(request.mock.calls.at(-1)?.[0]).toBe('/api/maps/2')
})

it('cancels running requests and sends no new ones', async () => {
  const { request, neighbor, load, cancel } = setup()
  request.mockImplementation((_url: string, { signal }: RequestInit) => new Promise((_resolve, reject) => {
    signal!.addEventListener('abort', () => reject(signal!.reason))
  }))
  const pending = [neighbor('east'), load(2)]
  cancel()
  for (const result of await Promise.allSettled(pending)) expect(result).toMatchObject({ status: 'rejected', reason: { name: 'AbortError' } })
  await expect(load(3)).rejects.toMatchObject({ name: 'AbortError' })
  expect(request).toHaveBeenCalledTimes(2)
})

it('returns the same map for loads at the same time', async () => {
  const { request, load } = setup()
  request.mockImplementation(async (url: string) => ok(url.endsWith('/events') ? [] : makeMap(2, 'Next')))
  const [first, second] = await Promise.all([load(2), load(2)])
  expect(second).toBe(first)
  expect(await load(2)).toBe(first)
})

it('TESS-459: keeps a valid dialog, and replaces a broken one with the text of the message', async () => {
  const message = (id: number, mapId: number, dialog: unknown) => makeEvent(id, 0, 0, { mapId, type: 'message', properties: { text: 'Hi', dialog } })
  const valid = { entryId: 'a', nodes: [{ id: 'a', text: 'Hello' }] }
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  const loader = new PreviewMapLoader(makeMap(1, 'Start'), [message(1, 1, valid), message(2, 1, { entryId: 'b', nodes: valid.nodes })], null)
  expect(loader.eventsFor(1).map(({ properties }) => properties)).toEqual([{ text: 'Hi', dialog: valid }, { text: 'Hi', dialog: null }])

  request.mockImplementation(async (url: string) => ok(url.endsWith('/events') ? [message(3, 2, 'broken')] : makeMap(2, 'Next')))
  await loader.loadMap(2)
  expect(loader.eventsFor(2)[0].properties).toEqual({ text: 'Hi', dialog: null })
})

it('TESS-503: brings loaded maps to a phase, and loads others in it', async () => {
  const storyPhases = [{ id: 'search', name: 'Search' }, { id: 'home', name: 'Homecoming' }]
  const edits = (phaseId: string, id: string): PhaseEdits => ({ phaseId, objects: { ...NO_EDITS, added: [makeObject(id, 'crate', 1, 1)] }, enemies: NO_EDITS, npcs: NO_EDITS })
  const request = vi.fn(async (url: string) => ok(url.endsWith('/events') ? [] : makeMap(2, 'Next', { phases: [edits('search', 'b')] })))
  vi.stubGlobal('fetch', request)
  const loader = new PreviewMapLoader(makeMap(1, 'Start', { phases: [edits('home', 'a')] }), [], null, storyPhases)
  expect(loader.enterPhase('search')).toEqual([])
  const next = await loader.loadMap(2)
  expect(next?.objects.map(({ id }) => id)).toEqual(['b'])
  expect(loader.enterPhase('home').map(({ map }) => map)).toEqual([loader.initialMap])
  expect(loader.initialMap.objects.map(({ id }) => id)).toEqual(['a'])
})

it('TESS-543: objects start in their initial state, whatever current state is in the data', async () => {
  const { request, load } = setup()
  const placed = (id: string, properties: object) => {
    const object = makeObject(id, 'door', 1, 1)
    return { ...object, properties: { ...object.properties, ...properties } }
  }
  const objects = [placed('a', { initialStateId: 'open' }), placed('b', { initialStateId: 'open', currentState: 'closed' }), placed('c', { currentState: 'open' })]
  request.mockResolvedValueOnce(ok(makeMap(2, 'Next', { objects }))).mockResolvedValueOnce(ok([]))
  const loaded = await load(2)
  expect(loaded?.objects.map(({ properties }) => properties.currentState)).toEqual(['open', 'open', null])
})
