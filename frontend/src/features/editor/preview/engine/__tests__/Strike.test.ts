import { expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { Rect, ResolvedItemAction } from '../../../model/itemActions'
import { CollisionMap } from '../CollisionMap'
import { Strike } from '../Strike'

const step = (id: string, contactArea: Rect | null) => ({ id, duration: 50, body: null, held: null, contactArea })
const ACTION: ResolvedItemAction = {
  actionSetId: 'a', spriteActionId: 's', facing: 'right',
  behavior: { type: 'directional_contact', contactTag: 'blade', damage: 3, contactAreas: {} },
  steps: [step('wait', null), step('short', { x: 16, y: 4, width: 8, height: 4 }), step('long', { x: 16, y: 4, width: 24, height: 4 })],
}

it('reports each target once per strike, for any actor', () => {
  const map = makeMap(1, 'Test', { objects: [makeObject('enemy', 'grass', 0, 0), makeObject('near', 'grass', 1, 0), makeObject('far', 'grass', 2, 0)] })
  const world = { map, objectTypes: new Map([['grass', makeObjectType('grass', 'Grass', 0)]]), collision: new CollisionMap(map, new Map()) }
  const source = { id: 'enemy', box: { x: 0, y: 0, width: 16, height: 16 }, ground: { x: 0, y: 0, width: 16, height: 16 }, origin: { x: 0, y: 0 } }
  const play = () => {
    const strike = new Strike()
    return ACTION.steps.map((current) => strike.activate(current, ACTION, source, world).objects.map(({ target }) => target.id))
  }
  expect(play()).toEqual([[], ['near'], ['far']])
  expect(play()).toEqual([[], ['near'], ['far']])
  expect(new Strike().activate(ACTION.steps[1], ACTION, source, world).objects).toEqual([{
    sourceId: 'enemy', target: map.objects![1], facing: 'right', contactTag: 'blade', damage: 3, point: { x: 16, y: 6 }, isSolid: false,
  }])
})
