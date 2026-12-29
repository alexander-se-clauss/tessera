import { describe, expect, it } from 'vitest'
import { makeMap } from '../../__tests__/harness/fixtures'
import { findPhaseConflicts, NO_EDITS, type PhaseEdits, type PlacementEdits, resolveMap, revertPlacement } from '../phases'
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
    const crate = { id: 'crate', objectTypeId: '100', x: 0, y: 0, properties: { currentState: 'closed', movement: null, solidOverride: true } } as unknown as MapObject
    const map = { ...mapWith([]), objects: [crate], phases: [{ ...npcs('search', {}), objects: { ...NO_EDITS, changed: [{ id: 'crate', fields: { properties: { currentState: 'open', solidOverride: null } } }] } }] }
    expect(resolveMap(map, STORY, 'search').objects[0].properties).toEqual({ currentState: 'open', movement: null })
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
