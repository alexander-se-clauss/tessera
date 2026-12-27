import { expect, it } from 'vitest'
import { makeMap } from '../../../__tests__/harness/fixtures'
import { cellArea, paintTiles } from '../../../model/mapEdits'
import { CollisionMap } from '../CollisionMap'

it('TESS-59: blocks the whole cell that was marked solid in the editor', () => {
  const map = paintTiles(makeMap(1, 'Map'), 'collision', cellArea(2, 1), { tilesetId: null, tileIndex: 0 })
  const collisionMap = new CollisionMap(map, new Map())

  expect(collisionMap.getHitbox(2, 1)).toEqual({ offsetX: 0, offsetY: 0, width: 16, height: 16 })
  expect(collisionMap.getHitbox(1, 1)).toBeNull()
})
