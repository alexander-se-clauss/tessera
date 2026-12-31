import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../../__tests__/harness/canvasStub'
import { makeEvent, makeMap, makeObject } from '../../../__tests__/harness/fixtures'
import { createTestStore } from '../../../__tests__/harness/renderEditor'
import { emptyEquipment } from '../../../model/equipment'
import type { MapEvent } from '../../../model/types'
import { GameEngine } from '../../engine/GameEngine'
import { GameOverlay } from '../GameOverlay'

const STORY = [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }]

async function open(startMap: number | null = 1, otherEvents: { status: number; events?: MapEvent[] } = { status: 200 }) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  stubCanvas()
  const engines: GameEngine[] = []
  // Advance real engines by hand so the outcome stays deterministic.
  const start = vi.spyOn(GameEngine.prototype, 'start').mockImplementation(function (this: GameEngine) { engines.push(this) })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    start.mockRestore()
    host.remove()
    vi.unstubAllGlobals()
  })
  const map = makeMap(1, 'Village', { objects: [makeObject('box', 'crate', 3, 0)] })
  const other = makeMap(2, 'Forest')
  const events = [
    makeEvent(1, 0, 0, { type: 'checkpoint', properties: { activation: 'on_enter', oneTime: true } }),
    makeEvent(2, 1, 1, { type: 'game_end', properties: { activation: 'on_enter', victoryMessage: 'The gate is sealed.' } }),
  ]
  const request = vi.fn(async (url: string) => (url.endsWith('/events')
    ? { ok: otherEvents.status === 200, status: otherEvents.status, json: async () => otherEvents.events ?? [] }
    : { ok: true, status: 200, json: async () => structuredClone(other) }))
  vi.stubGlobal('fetch', request)
  const onClose = vi.fn()
  await act(async () => root.render(<Provider store={createTestStore()}>
    <GameOverlay map={map} maps={[map, other]} events={events} mapGroups={[]} storyPhases={STORY} tilesets={[]} objectTypes={[]}
      sprite={{ id: '1', projectId: '1', name: 'Hero', imageUrl: '/hero.png', blockedColors: [], actions: [],
        baseFrameWidth: 16, baseFrameHeight: 16, columns: 1, rows: 1, states: [], createdAt: '', updatedAt: '' }}
      sprites={[]} enemyTypes={[]} equipment={emptyEquipment} hudSettings={null} audioClips={[]} sounds={{}} spriteImageSrc="/hero.png"
      spawnPoint={{ x: 0, y: 0 }} projectStart={startMap ? { mapId: startMap, x: 2, y: 1, facing: 'left' } : null}
      playerConfig={{ spriteId: 1, moveSpeed: 3, pushDuration: 0.15, invincibleDuration: 0.8, collisionBox: { offsetX: 0, offsetY: 0, width: 16, height: 16 } }}
      paused={false} onClose={onClose} />
  </Provider>))
  const button = (label: string) => [...document.querySelectorAll('button')].find(b => b.textContent === label)!
  return { engines, engine: engines[0], map, request, onClose, button }
}

it.each(['death', 'victory'])('TESS-431: restart after %s rebuilds a clean run at Game Start', async kind => {
  const { engine, engines, button, map } = await open()
  engine['update'](0.02)
  expect(engine['checkpoint']).not.toBeNull()
  engine['map'].objects[0].x = 0
  engine['playerState'].inventory.rupees = 42
  await engine['warp']({ mapId: 2, x: 0, y: 0 })
  for (let i = 0; i < 6; i++) engine['update'](0.1)
  expect(engine['map'].id).toBe(2)
  await act(async () => {
    if (kind === 'death') engine['hurt'](6)
    else engine.finishRun({ kind: 'victory', message: 'Village saved!' })
  })
  expect(document.body.textContent).toContain(kind === 'death' ? 'Game over' : 'Village saved!')
  const restart = button('Restart')
  await act(async () => { restart.click(); restart.click() })
  expect(engines).toHaveLength(2)
  const fresh = engines[1]
  expect(fresh['map'].id).toBe(1)
  expect(fresh['map'].objects[0].x).toBe(3)
  expect(map.objects[0].x).toBe(3)
  expect(fresh['player']).toMatchObject({ tileX: 2, tileY: 1, direction: 'left' })
  expect(fresh['playerState'].inventory.rupees).toBe(0)
  expect(fresh['playerState'].health.currentHalfHearts).toBe(6)
  expect(fresh['checkpoint']).toBeNull()
  fresh['player'].setPosition(0, 0)
  fresh['update'](0.02)
  expect(fresh['checkpoint']).not.toBeNull()
})

it('TESS-431: Restart from a test map loads the project map and its events', async () => {
  const { engine, engines, button, request } = await open(2)
  await act(async () => engine['hurt'](6))
  await act(async () => button('Restart').click())
  expect(request.mock.calls.map(([url]) => url)).toEqual(['/api/maps/2/events', '/api/maps/2', '/api/maps/2/events', '/api/maps/2/events'])
  expect(engines[1]['map'].id).toBe(2)
})

it('TESS-431: Respawn retains progress when only a test start exists', async () => {
  const { engine, engines, button } = await open(null)
  engine['playerState'].inventory.rupees = 8
  await act(async () => engine['hurt'](6))
  expect(button('Restart').disabled).toBe(true)
  await act(async () => button('Respawn').click())
  expect(engines).toHaveLength(1)
  expect(engine['playerState'].inventory.rupees).toBe(8)
  expect(engine['playerState'].health.currentHalfHearts).toBe(6)
})

it.each(['Restart', 'Return to editor'])('TESS-430: entering the goal tile offers %s', async choice => {
  const { engine, engines, button, onClose } = await open()
  engine['player'].setPosition(16, 16)
  await act(async () => engine['update'](0.02))
  expect(document.body.textContent).toContain('The gate is sealed.')
  expect(button('Respawn')).toBeUndefined()
  await act(async () => button(choice).click())
  expect(engines).toHaveLength(choice === 'Restart' ? 2 : 1)
  expect(onClose).toHaveBeenCalledTimes(choice === 'Restart' ? 0 : 1)
})

it('TESS-439: knows the return routes of maps that are not loaded', async () => {
  const warp = makeEvent(3, 0, 0, { mapId: 2, properties: { activation: 'on_enter', destination: { mapId: 1, x: 3, y: 1 }, bidirectional: true } })
  const { engine } = await open(1, { status: 200, events: [warp] })
  engine['player'].setPosition(48, 16)
  await act(async () => engine['update'](0.02))
  for (let i = 0; i < 6; i++) engine['update'](0.1)
  expect(engine['map'].id).toBe(2)
})

it.each([[500, 0], [404, 1]])('TESS-439: events of another map that answer %i', async (status, started) => {
  const { engines, button } = await open(1, { status })
  expect(engines).toHaveLength(started)
  expect(document.body.textContent!.includes('The events of some maps could not be loaded.')).toBe(started === 0)
  expect(Boolean(button('Try again'))).toBe(started === 0)
})

it('TESS-494: Respawn keeps the story phase, and Restart begins the story again', async () => {
  const { engine, engines, button } = await open()
  expect(engine.storyPhaseId).toBeNull()
  expect(engine.advanceStory(null)).toBe(true)
  await act(async () => engine['hurt'](6))
  await act(async () => button('Respawn').click())
  expect(engines).toHaveLength(1)
  expect(engine.storyPhaseId).toBe('search')

  await act(async () => engine['hurt'](6))
  await act(async () => button('Restart').click())
  expect(engines).toHaveLength(2)
  expect(engines[1].storyPhaseId).toBeNull()
  expect(engines[1].advanceStory(null)).toBe(true)
  expect(STORY.map(({ id }) => id)).toEqual(['search', 'homecoming'])
})
