import { describe, expect, it } from 'vitest'
import { makeMap } from '../../__tests__/harness/fixtures'
import { convertTileInAllPhases, editInPhase, findOrigin, findPhaseConflicts, findRemoved, findRevertConflict, NO_EDITS, type PhaseEdits, type PlacementEdits, resolveMap, revertPlacement, withoutDefaults } from '../phases'
import type { GameMap, MapObject, PlacedNpc } from '../types'

const STORY = [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }, { id: 'feast', name: 'Feast' }]
const scout: PlacedNpc = { id: 'scout', spriteId: 30, x: 1, y: 1, facing: 'down', messageId: 5 }
const guard: PlacedNpc = { ...scout, id: 'guard' }

const npcs = (phaseId: string, edits: Partial<PlacementEdits<PlacedNpc>>): PhaseEdits => ({ phaseId, objects: NO_EDITS, enemies: NO_EDITS, npcs: { ...NO_EDITS, ...edits } })
const mapWith = (standard: PlacedNpc[], ...phases: PhaseEdits[]): GameMap => makeMap(1, 'Village', { width: 5, height: 4, npcs: standard, phases })
const npcsIn = (map: GameMap, phaseId: string | null) => resolveMap(map, STORY, phaseId).npcs

describe('resolveMap', () => {
  it('is the same map without changes', () => {
    const map = mapWith([scout])
    expect(resolveMap(map, STORY, null)).toBe(map)
    expect(resolveMap(map, STORY, 'feast')).toBe(map)
  })

  it('inherits a move forward and never backward', () => {
    const map = mapWith([scout], npcs('homecoming', { changed: [{ id: 'scout', fields: { x: 3, y: 2 } }] }))
    expect(npcsIn(map, null)).toEqual([scout])
    expect(npcsIn(map, 'search')).toEqual([scout])
    expect(npcsIn(map, 'homecoming')).toEqual([{ ...scout, x: 3, y: 2 }])
    expect(npcsIn(map, 'feast')).toEqual([{ ...scout, x: 3, y: 2 }])
  })

  it('takes untouched fields from earlier phases, also when they change later', () => {
    const phases = [
      npcs('search', { changed: [{ id: 'scout', fields: { x: 3, y: 2 } }] }),
      npcs('homecoming', { changed: [{ id: 'scout', fields: { messageId: null } }] }),
    ]
    expect(npcsIn(mapWith([{ ...scout, facing: 'left' }], ...phases), 'homecoming')).toEqual([{ ...scout, facing: 'left', x: 3, y: 2, messageId: null }])
  })

  it('replaces a placement with one of its own identity', () => {
    const map = mapWith([scout], npcs('search', { removed: ['scout'], added: [guard] }), npcs('homecoming', { changed: [{ id: 'guard', fields: { x: 0, y: 0 } }] }))
    expect(npcsIn(map, 'search')).toEqual([guard])
    expect(npcsIn(map, 'homecoming')).toEqual([{ ...guard, x: 0, y: 0 }])
  })

  it('changes the properties of an object one by one', () => {
    const crate = { id: 'crate', objectTypeId: '100', x: 0, y: 0, properties: { initialStateId: 'closed', movement: null, solidOverride: true } } as unknown as MapObject
    const map = { ...mapWith([]), objects: [crate], phases: [{ ...npcs('search', {}), objects: { ...NO_EDITS, changed: [{ id: 'crate', fields: { properties: { initialStateId: 'open', solidOverride: null } } }] } }] }
    expect(resolveMap(map, STORY, 'search').objects[0].properties).toEqual({ initialStateId: 'open', movement: null })
  })
})

describe('revertPlacement', () => {
  it('shows the inherited placement again', () => {
    const map = mapWith([scout], npcs('search', { removed: ['scout'], added: [guard] }))
    const reverted = revertPlacement(map, 'search', 'npcs', 'scout')
    expect(npcsIn(reverted, 'search')).toEqual([scout, guard])
    expect(revertPlacement(reverted, 'search', 'npcs', 'guard').phases).toEqual([])
  })

  it('keeps the map if the phase does nothing with it', () => {
    const map = mapWith([scout], npcs('search', { removed: ['scout'] }))
    expect(revertPlacement(map, 'search', 'npcs', 'guard')).toBe(map)
    expect(revertPlacement(map, 'homecoming', 'npcs', 'scout')).toBe(map)
  })
})

describe('findPhaseConflicts', () => {
  const guardAt = (x: number, y: number) => npcs('search', { added: [{ ...guard, x, y }] })

  it('finds nothing wrong with separate cells and duplicates of an older map', () => {
    expect(findPhaseConflicts(mapWith([scout], guardAt(3, 3)), STORY)).toEqual([])
    expect(findPhaseConflicts(mapWith([scout, guard], npcs('search', { changed: [{ id: 'scout', fields: { facing: 'up' } }] })), STORY)).toEqual([])
  })

  it('finds an earlier change that takes the cell of a later phase', () => {
    expect(findPhaseConflicts(mapWith([scout], guardAt(1, 1)), STORY)).toEqual([
      { phaseId: 'search', kind: 'npcs', placementId: 'guard', cell: { x: 1, y: 1 }, reason: 'occupied' },
    ])
  })

  it('finds a change of something that is gone and a place outside of the map', () => {
    const map = mapWith([], npcs('homecoming', { changed: [{ id: 'scout', fields: { x: 2, y: 0 } }], added: [{ ...guard, x: 5, y: 0 }] }))
    expect(findPhaseConflicts(map, STORY)).toMatchObject([
      { phaseId: 'homecoming', placementId: 'scout', cell: { x: 2, y: 0 }, reason: 'missing' },
      { phaseId: 'homecoming', placementId: 'guard', cell: { x: 5, y: 0 }, reason: 'outside' },
    ])
  })
})

describe('editInPhase', () => {
  const edit = (map: GameMap, phaseId: string | null, change: (npcs: PlacedNpc[]) => PlacedNpc[]) => (
    editInPhase(map, STORY, phaseId, (resolved) => ({ ...resolved, npcs: change(resolved.npcs) }))
  )
  const changeScout = (changes: Partial<PlacedNpc>) => (list: PlacedNpc[]) => list.map((npc) => (npc.id === 'scout' ? { ...npc, ...changes } : npc))

  it('changes the map itself in the built-in phase', () => {
    expect(edit(mapWith([scout]), null, changeScout({ x: 3 }))).toEqual(mapWith([{ ...scout, x: 3 }]))
  })

  it('keeps the same map if nothing changes', () => {
    const map = mapWith([scout])
    expect(editInPhase(map, STORY, 'search', (resolved) => resolved)).toBe(map)
    expect(edit(map, 'search', changeScout({ facing: 'down' })).phases).toEqual([])
  })

  it('stores only what differs, and the position as a whole', () => {
    const map = edit(mapWith([scout]), 'search', changeScout({ x: 3 }))
    expect(map.npcs).toEqual([scout])
    expect(map.phases).toEqual([npcs('search', { changed: [{ id: 'scout', fields: { x: 3, y: 1 } }] })])
  })

  it('drops a value that is the inherited one again, and keeps the others', () => {
    const map = edit(edit(mapWith([scout]), 'search', changeScout({ x: 3, facing: 'up' })), 'search', changeScout({ x: 1 }))
    expect(map.phases[0].npcs.changed).toEqual([{ id: 'scout', fields: { facing: 'up' } }])
    expect(edit(map, 'search', changeScout({ facing: 'down' })).phases).toEqual([])
  })

  it('compares with the phase before, not with the built-in one', () => {
    const searched = edit(mapWith([scout]), 'search', changeScout({ x: 3 }))
    const back = edit(searched, 'homecoming', changeScout({ x: 1 }))
    expect(back.phases).toEqual([searched.phases[0], npcs('homecoming', { changed: [{ id: 'scout', fields: { x: 1, y: 1 } }] })])
  })

  it('removes a changed placement, and changes an added one in place', () => {
    const changed = edit(mapWith([scout]), 'search', changeScout({ facing: 'up' }))
    const replaced = edit(changed, 'search', () => [guard])
    expect(replaced.phases).toEqual([npcs('search', { removed: ['scout'], added: [guard] })])
    expect(edit(replaced, 'search', () => [{ ...guard, x: 4 }]).phases).toEqual([npcs('search', { removed: ['scout'], added: [{ ...guard, x: 4 }] })])
    expect(edit(replaced, 'search', () => []).phases).toEqual([npcs('search', { removed: ['scout'] })])
  })

  it('stores the changed properties of an object, and null for a removed one', () => {
    const crate = { id: 'crate', objectTypeId: '100', x: 0, y: 0, properties: { objectTypeId: '100', dialogue: 'Hi', initialStateId: 'closed', movement: null } } as MapObject
    const map = { ...mapWith([]), objects: [crate] }
    const setProperties = (current: GameMap, properties: object) => editInPhase(current, STORY, 'search', (resolved) => (
      { ...resolved, objects: [{ ...resolved.objects[0], properties: properties as MapObject['properties'] }] }
    ))
    const next = setProperties(map, { objectTypeId: '100', initialStateId: 'open', solidOverride: null })
    expect(next.phases[0].objects.changed).toEqual([{ id: 'crate', fields: { properties: { initialStateId: 'open', dialogue: null } } }])
    expect(next.objects).toEqual([crate])
    expect(setProperties(next, crate.properties).phases).toEqual([])
  })

  it('changes tiles in all phases', () => {
    const map = mapWith([scout], npcs('search', { removed: ['scout'] }))
    const next = editInPhase(map, STORY, 'search', (resolved) => ({ ...resolved, layers: [] }))
    expect(next).toEqual({ ...map, layers: [] })
  })
})

describe('the changes of a phase', () => {
  const map = mapWith([scout, { ...guard, x: 4 }],
    npcs('search', { changed: [{ id: 'scout', fields: { x: 3, y: 2 } }], removed: ['guard'] }),
    npcs('homecoming', { changed: [{ id: 'scout', fields: { facing: 'up' } }] }))

  it('says where a placement comes from', () => {
    expect(findOrigin(map, STORY, 'search', 'npcs', 'scout')).toEqual({ status: 'changed', inheritedFrom: null, fields: ['x', 'y'] })
    expect(findOrigin(map, STORY, 'homecoming', 'npcs', 'scout')).toEqual({ status: 'changed', inheritedFrom: STORY[0], fields: ['facing'] })
    expect(findOrigin(map, STORY, 'feast', 'npcs', 'scout')).toEqual({ status: 'inherited', inheritedFrom: STORY[1], fields: [] })
  })

  it('lists what is removed in this phase only', () => {
    expect(findRemoved(map, STORY, 'search', 'npcs').map(({ id }) => id)).toEqual(['guard'])
    expect(findRemoved(map, STORY, 'homecoming', 'npcs')).toEqual([])
  })

  it('does not restore into a cell that is taken by now, also in a later phase', () => {
    expect(findRevertConflict(map, STORY, 'search', 'npcs', 'guard')).toBeNull()
    const taken = { ...map, phases: [...map.phases, npcs('feast', { added: [{ ...guard, id: 'smith', x: 4 }] })] }
    expect(findRevertConflict(taken, STORY, 'search', 'npcs', 'guard')).toMatchObject({ phaseId: 'feast', cell: { x: 4, y: 1 }, reason: 'occupied' })
  })
})

it('leaves out defaults that the user did not change', () => {
  const stored = { a: 1 } as Record<string, unknown>
  expect(withoutDefaults(stored, { a: 1, reset: 'never', state: null }, { a: 1, reset: 'never', state: 'open' })).toEqual({ a: 1, state: 'open' })
})

it('does not turn a shared tile into an object where a later phase has one', () => {
  const object = { id: 'new', objectTypeId: '100', x: 2, y: 2 } as MapObject
  const map = mapWith([])
  expect(convertTileInAllPhases(map, STORY, object).objects).toEqual([object])
  const taken = { ...map, phases: [{ ...npcs('feast', {}), objects: { ...NO_EDITS, added: [{ ...object, id: 'other' }] } }] }
  expect(convertTileInAllPhases(taken, STORY, object)).toBe(taken)
})
