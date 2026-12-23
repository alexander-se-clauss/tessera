import { expect, it } from 'vitest'
import { makeMap } from '../../__tests__/harness/fixtures'
import { sortMaps } from '../mapGroups'

it('sorts maps by name with numbers in natural order, then by id, without changing the input', () => {
  const maps = [makeMap(1, 'map_10'), makeMap(4, 'Cave'), makeMap(2, 'map_2'), makeMap(3, 'Cave'), makeMap(5, 'map_1')]
  expect(sortMaps(maps).map((map) => map.id)).toEqual([3, 4, 5, 2, 1])
  expect(maps.map((map) => map.id)).toEqual([1, 4, 2, 3, 5])
})
