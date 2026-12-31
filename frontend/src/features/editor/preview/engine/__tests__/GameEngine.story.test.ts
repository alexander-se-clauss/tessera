// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeEvent, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { Dialog } from '../../../model/dialog'
import { createEngine, groupMap } from './harness/createEngine'
import { enemy, kind, SWORD } from './harness/enemies'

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

const milestone = (id: number, fromPhase: string, triggerId?: string) => makeEvent(id, 2, id, {
  type: 'advance_story', properties: triggerId ? { activation: 'on_trigger', listener: { triggerId }, fromPhase } : { activation: 'on_enter', fromPhase },
})

it('TESS-495: a milestone that is reached too early works when the player comes back in its phase', () => {
  const { engine, player, advance, find, request } = createEngine({
    map: groupMap(1, 0, 0, { objects: [makeObject('box', 'crate', 4, 3)] }), objectTypes: [makeObjectType('crate', 'crate', 0)],
    storyPhases, events: [milestone(1, 'search')],
  })
  const visit = () => {
    player.setPosition(32, 16)
    advance(0.02)
    const reached = engine.storyPhaseId
    player.setPosition(0, 0)
    advance(0.02)
    return reached
  }
  find('box').x = 1
  expect(visit()).toBeNull()
  engine.advanceStory(null)
  expect(visit()).toBe('homecoming')
  expect(visit()).toBe('homecoming')
  expect([find('box').x, request.mock.calls.length]).toEqual([1, 0])
})

it.each([['in order', [1, 2]], ['in reverse', [2, 1]]])('TESS-495: one signal goes one step, with the milestones stored %s', (_name, order) => {
  const milestones = [milestone(1, 'standard', 'lever'), milestone(2, 'search', 'lever')]
  const { engine } = createEngine({ storyPhases, events: order.map((id) => milestones[id - 1]) })
  const reached = [1, 2, 3].map(() => {
    engine['fireTrigger']('lever')
    return engine.storyPhaseId
  })
  expect(reached).toEqual(['search', 'homecoming', 'homecoming'])
})

it('TESS-495: the defeat of an enemy advances the story', () => {
  const game = createEngine({
    ...SWORD, spawn: { x: 1, y: 1 }, storyPhases, events: [milestone(1, 'standard', 'won')],
    map: groupMap(1, 0, 0, { enemies: [{ ...enemy('boss', 2, 1), triggerId: 'won' }] }),
    enemyKinds: new Map([['boss', kind({ type: 'stand' })]]),
  })
  game.player.direction = 'right'
  game.tap('j')
  game.advance(0.3)
  expect(game.engine.storyPhaseId).toBe('search')
})

describe('TESS-496: answers that advance the story', () => {
  const ASK: Dialog = {
    entryId: 'ask', nodes: [
      { id: 'ask', text: 'Will you help?', choices: [
        { id: 'yes', label: 'Yes', nextId: 'thanks', fromPhase: 'standard' },
        { id: 'pay', label: 'Pay', nextId: 'thanks', failureId: 'poor', requests: [{ itemType: 'rupee', amount: 5, action: 'handover' }], fromPhase: 'standard' },
        { id: 'later', label: 'Ask again', nextId: 'ask', fromPhase: 'search' },
        { id: 'no', label: 'No' },
      ] },
      { id: 'thanks', text: 'Thank you' }, { id: 'poor', text: 'Too poor' },
    ],
  }
  /** The player stands in front of the message. */
  const talk = () => {
    const game = createEngine({ map: groupMap(1, 0, 0), storyPhases, spawn: { x: 1, y: 1 }, events: [makeEvent(1, 2, 1, { type: 'message', properties: { dialog: ASK } })] })
    game.player.direction = 'right'
    const press = (...keys: string[]) => keys.forEach((key) => {
      game.tap(key)
      game.advance(0.02)
    })
    return { ...game, press, isOpen: () => game.engine['dialogue'].isOpen, phase: () => game.engine.storyPhaseId }
  }

  it('goes on after the last text, once, and the closing key does nothing else', () => {
    const { press, isOpen, phase } = talk()
    press('k', 'k', 'k')
    expect([isOpen(), phase()]).toEqual([true, null])
    press('k')
    expect([isOpen(), phase()]).toEqual([false, 'search'])
    // The answer still works, but no longer fits to the phase.
    press('k', 'k', 'k')
    expect(isOpen()).toBe(true)
    press('k')
    expect([isOpen(), phase()]).toEqual([false, 'search'])
  })

  it('stays after a refusal and after a failed payment, and goes on after a paid one', () => {
    const { press, isOpen, phase, state } = talk()
    press('k', 'k', 's', 's', 's', 'k')
    expect([isOpen(), phase()]).toEqual([false, null])
    press('k', 'k', 's', 'k', 'k')
    expect([isOpen(), phase()]).toEqual([false, null])
    state.inventory.rupees = 7
    press('k', 'k', 's', 'k', 'k')
    expect([isOpen(), phase(), state.inventory.rupees]).toEqual([false, 'search', 2])
  })

  it('goes one step for all answers of a conversation', () => {
    const { press, isOpen, phase } = talk()
    press('k', 'k', 's', 's', 'k', 'k', 'k', 'k')
    expect([isOpen(), phase()]).toEqual([false, 'search'])
  })
})
