import { expect, it, vi } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { ContactReactions } from '../../../model/contactReactions'
import type { MapObject } from '../../../model/types'
import { ContactResponses } from '../ContactResponses'

const states = [{ id: 'whole', name: 'Whole' }, { id: 'broken', name: 'Broken' }].map((state) => ({ ...state, sprite: { tileIndex: 0 }, collision: 'solid' as const }))

function setup(reactions: Partial<ContactReactions> | null) {
  const type = makeObjectType('dummy', 'Dummy', 0)
  type.config = { ...type.config, isStateful: true, stateDefs: states, ...(reactions && { contactReactions: { destructible: true, hitPoints: 3, defeatStateId: null, responses: [{ contactTag: 'blade', type: 'damage' }], ...reactions } }) }
  const switchState = vi.fn((object: MapObject, stateId: string) => {
    if (object.properties.currentState === stateId || !states.some(({ id }) => id === stateId)) return false
    object.properties.currentState = stateId
    return true
  })
  const remove = vi.fn()
  const onDestroyed = vi.fn()
  const responses = new ContactResponses(new Map([['dummy', type]]), { switchState, remove, onDestroyed, boundsOf: ({ x, y, properties }) => ({ x: x * 16, y: y * 16, width: properties.currentState === 'broken' ? 0 : 16, height: 16 }) })
  const hit = (target: MapObject, contactTag = 'blade', damage = 1) => responses.respond({ target, contactTag, damage })
  return { responses, hit, remove, onDestroyed, first: makeObject('a', 'dummy', 0, 0), second: makeObject('b', 'dummy', 1, 0) }
}

it('takes damage from the hit points of the placed object only', () => {
  const { hit, remove, first, second } = setup({})
  expect([hit(first), hit(first), hit(second)]).toEqual(['damaged', 'damaged', 'damaged'])
  expect(hit(first)).toBe('changed')
  expect(remove.mock.calls).toEqual([[first]])
})

it.each([3, 50])('is removed by a hit with %i damage at 3 hit points', (damage) => {
  const { hit, remove, first } = setup({})
  expect(hit(first, 'blade', damage)).toBe('changed')
  expect(remove).toHaveBeenCalledTimes(1)
})

it('goes to the state after a defeat, ignores damage there, and has all hit points when it comes back', () => {
  const { hit, remove, first } = setup({ defeatStateId: 'broken' })
  hit(first, 'blade', 2)
  expect(hit(first, 'blade', 2)).toBe('changed')
  expect([first.properties.currentState, hit(first, 'blade', 9)]).toEqual(['broken', 'none'])
  first.properties.currentState = 'whole'
  expect(hit(first, 'blade', 2)).toBe('damaged')
  expect(remove).not.toHaveBeenCalled()
})

it('is removed if the state after a defeat is missing', () => {
  const { hit, remove, first } = setup({ defeatStateId: 'gone' })
  hit(first, 'blade', 3)
  expect(remove).toHaveBeenCalledTimes(1)
})

it('shares the hit points between tags with damage, and switches the state without damage', () => {
  const { hit, first } = setup({ responses: [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'blunt', type: 'damage' }, { contactTag: 'fire', type: 'switch_state', stateId: 'broken' }] })
  expect([hit(first, 'blade', 2), hit(first, 'fire', 99), hit(first, 'fire', 99)]).toEqual(['damaged', 'changed', 'none'])
  expect(hit(first, 'blunt', 1)).toBe('changed')
})

it('has no effect with another tag, an ignored tag, no damage or no reactions', () => {
  const { hit, first } = setup({ responses: [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'fire', type: 'ignore' }] })
  expect([hit(first, 'Blade'), hit(first, 'fire'), hit(first, 'blade', 0)]).toEqual(['none', 'none', 'none'])
  expect(setup(null).hit(first)).toBe('none')
})

it('has all hit points again after a reset', () => {
  const { responses, hit, first } = setup({})
  hit(first, 'blade', 2)
  responses.reset(first)
  expect(hit(first, 'blade', 2)).toBe('damaged')
})

it('TESS-512: is destroyed at once without damage, and only once', () => {
  const { hit, remove, onDestroyed, first } = setup({ destructible: true, defeatStateId: 'broken', responses: [{ contactTag: 'song', type: 'destroy' }] })
  expect([hit(first, 'song', 0), hit(first, 'song', 0)]).toEqual(['changed', 'none'])
  expect(first.properties.currentState).toBe('broken')
  // With the bounds from before.
  expect(onDestroyed.mock.calls).toEqual([[first, { x: 0, y: 0, width: 16, height: 16 }]])
  expect(remove).not.toHaveBeenCalled()
})

it('TESS-512: keeps its settings without effect while it is not destructible', () => {
  const { hit, onDestroyed, first } = setup({ destructible: false, responses: [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'fire', type: 'destroy' }, { contactTag: 'hook', type: 'switch_state', stateId: 'broken' }] })
  expect([hit(first, 'blade', 9), hit(first, 'fire'), hit(first, 'hook')]).toEqual(['none', 'none', 'changed'])
  expect(onDestroyed).not.toHaveBeenCalled()
})

it('TESS-512: an object that comes back can be broken again, but counts again only after its reset', () => {
  const { responses, hit, onDestroyed, first } = setup({ defeatStateId: 'broken' })
  hit(first, 'blade', 3)
  first.properties.currentState = 'whole'
  responses.reset(first)
  expect(hit(first, 'blade', 3)).toBe('changed')
  expect(onDestroyed).toHaveBeenCalledTimes(1)
  first.properties.currentState = 'whole'
  responses.restore(first)
  hit(first, 'blade', 3)
  expect(onDestroyed).toHaveBeenCalledTimes(2)
})

it('TESS-512: does not count a partial hit or an ordinary switch to the outcome', () => {
  const { hit, onDestroyed, first } = setup({ defeatStateId: 'broken', responses: [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'fire', type: 'switch_state', stateId: 'broken' }] })
  expect([hit(first), hit(first, 'fire'), hit(first, 'blade', 9)]).toEqual(['damaged', 'changed', 'none'])
  expect(onDestroyed).not.toHaveBeenCalled()
})
