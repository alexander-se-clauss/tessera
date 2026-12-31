// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { setCredentials } from '../../../auth/model/authSlice'
import { makeEditorData, makeEvent, VILLAGE_ID } from '../../__tests__/harness/fixtures'
import { createMockApi, TEST_TOKEN, TEST_USER } from '../../__tests__/harness/mockApi'
import { createTestStore } from '../../__tests__/harness/renderEditor'
import { useListEventsQuery } from '../../api/editorApi'
import type { EventRequest } from '../../model/types'
import { useEventSaves } from '../useEventSaves'

const SAVE_DELAY = 500
const UPDATE = 'PUT /api/events/500'
const CREATE = 'POST /api/maps/1/events'
const DELETE = 'DELETE /api/events/500'
const CHECKPOINT: EventRequest = { name: 'checkpoint', x: 1, y: 1, type: 'checkpoint', iconTile: null, properties: {} }

/** The hook with the real event list of the map "Village", which has the events 500 "gate" and 501 "lever". */
async function renderEventSaves() {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const data = makeEditorData()
  data.events = [
    makeEvent(500, 2, 2, { name: 'gate', type: 'trigger', properties: { triggerId: 'a' } }),
    makeEvent(501, 3, 3, { name: 'lever', type: 'trigger', properties: { triggerId: 'b' } }),
  ]
  const api = createMockApi(data)
  vi.stubGlobal('fetch', api.fetch)
  const store = createTestStore()
  store.dispatch(setCredentials({ token: TEST_TOKEN, user: TEST_USER }))

  let current: ReturnType<typeof useEventSaves>
  function Probe() {
    const { currentData = [] } = useListEventsQuery(VILLAGE_ID)
    const saves = useEventSaves(currentData, null)
    // Hands the latest result to the test.
    current = saves
    return null
  }

  const root = createRoot(document.createElement('div'))
  onTestFinished(async () => {
    await act(async () => root.unmount())
    await vi.advanceTimersByTimeAsync(3000)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  /** One step is enough where nothing has to be rendered between two timers. */
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  await act(async () => { root.render(createElement(Provider, { store, children: createElement(Probe) })) })
  await wait(100)
  api.calls.length = 0

  const event = (id: number) => current.events.find((candidate) => candidate.id === id)!
  return {
    api,
    wait,
    change: (id: number, triggerId: string) => act(async () => { current.updateEvent(event(id), { triggerId }) }),
    remove: (id: number) => act(async () => { current.deleteEvent(event(id)) }),
    /** Does not wait for the response. */
    create: () => act(async () => { void current.createEvent(VILLAGE_ID, CHECKPOINT) }),
    retry: () => act(async () => { current.retryEventSaves() }),
    shown: (id: number) => event(id).properties.triggerId,
    sent: (id: number) => api.requests<EventRequest>(`PUT /api/events/${id}`).map(({ properties }) => properties.triggerId),
    failed: () => current.eventSaveState.failedEventNames,
  }
}

describe('changing an event', () => {
  it('TESS-158: saves only the last of several quick changes', async () => {
    const { change, sent, shown, wait } = await renderEventSaves()
    await change(500, 'x')
    await wait(300)
    await change(500, 'xy')
    await wait(SAVE_DELAY - 1)
    expect(sent(500)).toEqual([])
    await wait(1)
    expect(sent(500)).toEqual(['xy'])
    await wait(5000)
    expect(sent(500)).toEqual(['xy'])
    expect(shown(500)).toBe('xy')
  })

  it('TESS-158: does not mix up quick changes of two events', async () => {
    const { change, sent, wait } = await renderEventSaves()
    await change(500, 'x')
    await change(501, 'y')
    await wait(SAVE_DELAY)
    expect([sent(500), sent(501)]).toEqual([['x'], ['y']])
  })

  it('TESS-243: repeats a rejected change only on request', async () => {
    const { api, change, failed, retry, sent, shown, wait } = await renderEventSaves()
    api.when(UPDATE, { status: 400 })
    await change(500, 'x')
    await wait(100_000)
    expect(sent(500)).toEqual(['x'])
    expect(failed()).toEqual(['gate'])
    expect(shown(500)).toBe('x')

    api.when(UPDATE, {})
    await retry()
    await wait(100)
    expect(api.data.events[0].properties).toEqual({ triggerId: 'x' })
    expect(failed()).toEqual([])
  })

  it('TESS-243: does not show the old value when the event list is reloaded late', async () => {
    const { api, change, shown, wait } = await renderEventSaves()
    api.when('GET /api/maps/1/events', { delay: 2000 })
    await change(500, 'x')
    for (let time = 0; time < 4000; time += 100) {
      await wait(100)
      expect(shown(500), `after ${time + 100} ms`).toBe('x')
    }
    expect(api.calls.map(({ method }) => method)).toEqual(['PUT', 'GET'])
  })
})

describe('creating an event', () => {
  it('TESS-243: reports a failure, and creates the event only on request', async () => {
    const { api, create, failed, retry, wait } = await renderEventSaves()
    api.when(CREATE, { status: 500 })
    await create()
    await wait(100_000)
    expect(api.requests(CREATE)).toHaveLength(1)
    expect(failed()).toEqual(['checkpoint'])

    api.when(CREATE, {})
    await retry()
    await wait(100)
    expect(api.data.events.map(({ x, y, type }) => [x, y, type])).toEqual([[2, 2, 'trigger'], [3, 3, 'trigger'], [1, 1, 'checkpoint']])
    expect(failed()).toEqual([])
  })

  it('TESS-243: places one event when the cell of a failed one is used again', async () => {
    const { api, create, failed, wait } = await renderEventSaves()
    api.when(CREATE, { status: 500 })
    await create()
    await wait(100)
    api.when(CREATE, {})
    await create()
    await wait(100)
    expect(api.data.events).toHaveLength(3)
    expect(failed()).toEqual([])
  })
})

describe('deleting an event', () => {
  it('TESS-243: does not report an event that is already gone', async () => {
    const { api, failed, remove, wait } = await renderEventSaves()
    api.data.events = []
    await remove(500)
    await wait(100)
    expect(api.requests(DELETE)).toHaveLength(1)
    expect(failed()).toEqual([])
  })

  it('TESS-243: does not send a change that still waits', async () => {
    const { api, change, failed, remove, sent, wait } = await renderEventSaves()
    await change(500, 'x')
    await remove(500)
    await wait(5000)
    expect(sent(500)).toEqual([])
    expect(api.data.events.map(({ id }) => id)).toEqual([501])
    expect(failed()).toEqual([])
  })
})
