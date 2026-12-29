// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { createEngine, groupMap } from './harness/createEngine'

const storyPhases = [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }]

function setup() {
  const maps = [groupMap(1, 0, 0, { objects: [makeObject('box', 'crate', 4, 3)] }), groupMap(2, 1, 0)]
  const game = createEngine({ map: maps[0], maps, storyPhases, objectTypes: [makeObjectType('crate', 'crate', 0)] })
  const travel = async (mapId: number) => {
    void game.engine['warp']({ mapId, x: 0, y: 0 })
    await game.settle()
    game.advance(0.5)
    expect(game.mapId()).toBe(mapId)
  }
  return { ...game, travel }
}

it('TESS-494: two causes for the same step reach only the next phase', () => {
  const { engine } = setup()
  expect([engine.advanceStory(null), engine.advanceStory(null)]).toEqual([true, false])
  expect(engine.storyPhaseId).toBe('search')
})

it('TESS-494: the phase is the same on all maps, and what happened there stays', async () => {
  const { engine, find, travel, request } = setup()
  find('box').x = 2
  await travel(2)
  const requests = request.mock.calls.length
  engine.advanceStory(null)
  await travel(1)
  expect(engine.storyPhaseId).toBe('search')
  expect(find('box').x).toBe(2)
  engine.advanceStory('search')
  await travel(2)
  expect(engine.storyPhaseId).toBe('homecoming')
  // Both maps were loaded before.
  expect(request).toHaveBeenCalledTimes(requests)
})

it('TESS-494: death keeps the phase, and a run that has ended does not go on', () => {
  const { engine } = setup()
  engine.advanceStory(null)
  // The harness chooses Respawn at once.
  engine['hurt'](6)
  expect(engine.storyPhaseId).toBe('search')
  engine.finishRun({ kind: 'victory', message: '' })
  expect(engine.advanceStory('search')).toBe(false)
  expect(engine.storyPhaseId).toBe('search')
})
