import { expect, it } from 'vitest'
import { makeComposedTileset, makeObjectType, PROPS_ID } from '../../__tests__/harness/fixtures'
import { type ContactReactions, isDestructible, nextContactTag, noReactions, responseTo, withoutState } from '../contactReactions'
import { resolveObjectTypes } from '../objectSolidity'

const REACTIONS: ContactReactions = {
  hitPoints: 3, defeatStateId: 'cut',
  responses: [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'fire', type: 'switch_state', stateId: 'burnt' }],
}

it('finds the response by the exact tag, and ignores all other tags', () => {
  expect(responseTo(REACTIONS, 'blade')).toEqual({ contactTag: 'blade', type: 'damage' })
  expect(responseTo(REACTIONS, 'fire')).toEqual({ contactTag: 'fire', type: 'switch_state', stateId: 'burnt' })
  expect(responseTo(REACTIONS, 'Blade').type).toBe('ignore')
  expect(responseTo(undefined, 'blade').type).toBe('ignore')
})

it('TESS-511: an older tile is destructible if it takes damage, and the setting wins otherwise', () => {
  expect(isDestructible(REACTIONS)).toBe(true)
  expect(isDestructible({ ...REACTIONS, responses: [REACTIONS.responses[1]] })).toBe(false)
  expect(isDestructible({ ...REACTIONS, destructible: false })).toBe(false)
  expect(isDestructible({ ...noReactions, destructible: true })).toBe(true)
  expect(isDestructible(noReactions)).toBe(false)
})

it('does not refer to a deleted state anymore', () => {
  expect(withoutState(REACTIONS, 'cut')).toEqual({ ...REACTIONS, defeatStateId: null })
  expect(withoutState(REACTIONS, 'burnt')).toEqual({ ...REACTIONS, responses: [REACTIONS.responses[0], { contactTag: 'fire', type: 'ignore' }] })
  expect(withoutState(REACTIONS, 'other')).toEqual(REACTIONS)
})

it('suggests a tag of the project that has no response yet, else a new one', () => {
  expect(nextContactTag(REACTIONS, ['blade', 'hook'])).toBe('hook')
  expect(nextContactTag(REACTIONS, ['blade', 'blade'])).toBe('tag 1')
  expect(nextContactTag({ ...noReactions, responses: [{ contactTag: 'tag 1', type: 'ignore' }] }, [])).toBe('tag 2')
})

it('object types get the reactions of their tile, with and without states', () => {
  const states = { isStateful: true, stateDefs: [{ id: 'cut', name: 'Cut', collision: 'passable', sprite: { tileIndex: 1 } }] }
  const typeWith = (settings: object, tileIndex = 0) => {
    const tileset = makeComposedTileset(PROPS_ID, 'Props', ['0,0', '1,0'], [{ id: 'g', name: 'G', type: 'object', tiles: ['0,0', '1,0'], tileRefs: [{ tileId: 7, x: 0, y: 0 }, { tileId: 8, x: 1, y: 0 }], metadata: { tileOverrides: { 7: settings } } }])
    return resolveObjectTypes([makeObjectType('bush', 'Bush', tileIndex)], [tileset])[0].config
  }
  expect(typeWith({ contactReactions: REACTIONS })).toMatchObject({ contactReactions: REACTIONS, isStateful: false })
  expect(typeWith({ contactReactions: REACTIONS, ...states })).toMatchObject({ contactReactions: REACTIONS, ...states })
  expect(typeWith({ contactReactions: REACTIONS }, 1).contactReactions).toBeUndefined()
  expect(typeWith({}).contactReactions).toBeUndefined()
})
