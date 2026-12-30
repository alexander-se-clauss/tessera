import { describe, expect, it } from 'vitest'
import { makeComposedTileset, makeMap, makeObject, makeObjectType, makeTileGroup } from '../../__tests__/harness/fixtures'
import type { ContactReactions } from '../contactReactions'
import { resolveObjectTypes } from '../objectSolidity'
import { editInPhase, NO_EDITS, resolveMap } from '../phases'
import { effectiveResetBehavior } from '../resetBehavior'
import type { GameMap, MapObject, ResetBehavior } from '../types'

const BUSH: ContactReactions = { destructible: true, hitPoints: 1, defeatStateId: null, responses: [] }
const OLDER_BUSH: ContactReactions = { hitPoints: 1, defeatStateId: null, responses: [{ contactTag: 'blade', type: 'damage' }] }
const ALL: ResetBehavior[] = ['never', 'on_room_exit', 'on_group_exit', 'on_respawn']

describe('TESS-526: when an object resets', () => {
  it.each([undefined, ...ALL])('a destructible object with the older value %s follows its tile', (resetBehavior) => {
    expect(effectiveResetBehavior({ resetBehavior }, BUSH)).toBe('on_room_exit')
    expect(effectiveResetBehavior({ resetBehavior }, OLDER_BUSH)).toBe('on_room_exit')
    for (const tileDefault of ALL) expect(effectiveResetBehavior({ resetBehavior }, { ...BUSH, resetBehavior: tileDefault })).toBe(tileDefault)
  })

  it.each(ALL)('the override "%s" replaces every default', (resetOverride) => {
    for (const tileDefault of [undefined, ...ALL]) {
      expect(effectiveResetBehavior({ resetOverride, resetBehavior: 'on_respawn' }, { ...BUSH, resetBehavior: tileDefault })).toBe(resetOverride)
    }
  })

  it.each([undefined, { ...BUSH, destructible: false, resetBehavior: 'on_room_exit' as const }])('other objects keep their own value: %j', (reactions) => {
    expect(effectiveResetBehavior({}, reactions)).toBe('never')
    expect(effectiveResetBehavior({ resetBehavior: 'on_group_exit', resetOverride: 'on_respawn' }, reactions)).toBe('on_group_exit')
  })

  it('a destructible tile has its default also before it has a response', () => {
    const tileset = makeComposedTileset(40, 'Outdoor', ['0,0'], [
      makeTileGroup('bushes', 'Bushes', 'object', 1, 1, ['0,0'], { tileOverrides: { 1: { contactReactions: { ...BUSH, resetBehavior: 'on_respawn' } } } }),
    ])
    const [type] = resolveObjectTypes([{ ...makeObjectType('bush', 'Bush', 0), tilesetId: 40 }], [tileset])
    expect(effectiveResetBehavior({}, type.config.contactReactions)).toBe('on_respawn')
  })

  it('a phase can change the override and take it back, and its older values do not count', () => {
    const story = [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }]
    const bush = makeObject('bush', 'bush', 0, 0)
    const older: GameMap = makeMap(1, 'Village', {
      objects: [{ ...bush, properties: { ...bush.properties, resetOverride: 'never' } }],
      phases: [{ phaseId: 'search', enemies: NO_EDITS, npcs: NO_EDITS, objects: {
        ...NO_EDITS, added: [{ ...makeObject('new', 'bush', 1, 0), properties: { ...bush.properties, resetBehavior: 'on_group_exit' } }],
        changed: [{ id: 'bush', fields: { properties: { resetBehavior: 'on_respawn' } } }],
      } }],
    })
    const override = (map: GameMap, phaseId: string, resetOverride: ResetBehavior | undefined) => editInPhase(map, story, phaseId, (resolved) => ({
      ...resolved, objects: resolved.objects.map((object): MapObject => (object.id === 'bush' ? { ...object, properties: { ...object.properties, resetOverride } } : object)),
    }))
    const effective = (map: GameMap, phaseId: string | null) => resolveMap(map, story, phaseId).objects.map(({ properties }) => effectiveResetBehavior(properties, BUSH))
    expect([null, 'search'].map((phase) => effective(older, phase))).toEqual([['never'], ['never', 'on_room_exit']])
    // As it is saved and loaded again.
    const next = JSON.parse(JSON.stringify(override(override(older, 'search', 'on_group_exit'), 'homecoming', undefined))) as GameMap
    expect([null, 'search', 'homecoming'].map((phase) => effective(next, phase)[0])).toEqual(['never', 'on_group_exit', 'on_room_exit'])
  })
})
