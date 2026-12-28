import { expect, it } from 'vitest'
import { makeGroup } from '../../__tests__/harness/fixtures'
import { areaMusic } from '../areaMusic'

const GROUPS = [makeGroup(5, 'Village', 'world', { music: 'custom:village' }), makeGroup(6, 'Caves', 'dungeon'), makeGroup(7, 'Crypt', 'dungeon', { music: 'off' })]

it.each([
  ['the own music of the map', 5, 'custom:shop', 'custom:shop'],
  ['the music of the group', 5, null, 'custom:village'],
  ['a silent map in a group', 5, 'off', null],
  ['the music of the project for a group without one', 6, null, 'custom:field'],
  ['a silent group', 7, null, null],
  ['the music of the project without a group', null, null, 'custom:field'],
  ['the music of the project for a deleted group', 99, null, 'custom:field'],
] as const)('TESS-481: %s', (_name, mapGroupId, music, expected) => {
  expect(areaMusic({ mapGroupId, music }, GROUPS, { areaMusic: 'custom:field' })).toBe(expected)
})
