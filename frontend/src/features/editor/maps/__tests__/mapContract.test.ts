import { expect, it } from 'vitest'
import load from '../../../../../../backend/src/test/resources/contracts/map/load.json'
import loadMinimal from '../../../../../../backend/src/test/resources/contracts/map/load-minimal.json'
import save from '../../../../../../backend/src/test/resources/contracts/map/save.json'
import saveMinimal from '../../../../../../backend/src/test/resources/contracts/map/save-minimal.json'
import type { PhaseEdits } from '../../model/phases'
import type { GameMap, MapLayer, MapObject, PlacedEnemy, PlacedNpc } from '../../model/types'
import { toMapUpdateRequest, type MapUpdateRequest } from '..'

/*
 * `MapContractTest` in the backend checks the same files. The objects here have the types of the editor, so the build fails
 * when a type has a field that its object does not have, or the other way round. The tests compare the objects with the files.
 */

/** Also requires the optional fields. The backend stores `properties` and `fields` without checking all their keys. */
type WithAllFields<T> =
  T extends readonly (infer Item)[] ? WithAllFields<Item>[]
  : T extends object ? { [Key in keyof T]-?: Key extends 'properties' | 'fields' ? T[Key] : WithAllFields<T[Key]> }
  : T

const id = (number: number) => `00000000-0000-0000-0000-${String(number).padStart(12, '0')}`

const LAYER: WithAllFields<MapLayer> = {
  id: 1, name: 'Background', type: 'background', visible: true, locked: false, order: 0,
  tiles: [{ x: 1, y: 2, tilesetId: 4, tileIndex: 3 }, { x: 2, y: 2, tilesetId: null, tileIndex: 0 }],
}
const object = (number: number): WithAllFields<MapObject> => ({
  id: id(number), objectTypeId: id(100), x: 3, y: 1,
  properties: { objectTypeId: id(100), movement: { pattern: 'push_once' }, resetBehavior: 'on_room_exit' },
})
const enemy = (number: number): WithAllFields<PlacedEnemy> => ({
  id: id(number), enemyTypeId: id(200), x: 4, y: 1, facing: 'left', triggerId: 'gate', returns: 'on_respawn',
  music: 'battle', isBoss: true, drops: { heart: 50, rupee1: 0, rupee5: 10, rupee10: 0 },
})
const npc = (number: number): WithAllFields<PlacedNpc> => ({ id: id(number), spriteId: 5, x: 0, y: 3, facing: 'up', messageId: 6 })

const PHASE: WithAllFields<PhaseEdits> = {
  phaseId: 'rescue',
  objects: { added: [object(4)], changed: [{ id: id(1), fields: { x: 2, y: 1, properties: { resetBehavior: null } } }], removed: [] },
  enemies: { added: [enemy(5)], changed: [], removed: [id(2)] },
  npcs: { added: [npc(6)], changed: [], removed: [id(3)] },
}
const MAP: WithAllFields<GameMap> = {
  id: 1, projectId: 2, name: 'Town', width: 5, height: 4, tileWidth: 16, tileHeight: 8,
  layers: [LAYER], objects: [object(1)], enemies: [enemy(2)], npcs: [npc(3)], phases: [PHASE], spawnPoint: { x: 1, y: 3 },
  mapGroupId: 3, gridCol: 1, gridRow: 2, music: 'town', fightMusic: 'off', version: 7,
  createdAt: '2026-01-02T03:04:05Z', updatedAt: '2026-01-02T03:04:06Z',
}

it('knows every field of a loaded map', () => {
  expect(MAP).toStrictEqual(load)
})

it('knows which fields of a loaded map can be null', () => {
  const map: GameMap = {
    ...MAP,
    layers: [{ ...LAYER, tiles: [] }],
    enemies: [{ ...enemy(2), triggerId: null, music: null, isBoss: false, drops: null }],
    npcs: [{ ...npc(3), messageId: null }],
    phases: [], spawnPoint: null, mapGroupId: null, gridCol: null, gridRow: null, music: null, fightMusic: null, version: 0,
  }
  expect(map).toStrictEqual(loadMinimal)
})

it('saves every field of a changed map', () => {
  const request: WithAllFields<MapUpdateRequest> = {
    name: 'Town', width: 5, height: 4, tileWidth: 16, tileHeight: 8,
    layers: [LAYER], objects: [object(1)], enemies: [enemy(2)], npcs: [npc(3)], phases: [PHASE], spawnPoint: { x: 1, y: 3 }, version: 7,
  }
  expect(request).toStrictEqual(save)
  expect(toMapUpdateRequest(MAP, 7)).toStrictEqual(save)
})

it('can leave out the optional fields of a saved map', () => {
  const request: MapUpdateRequest = {
    name: 'Town', width: 5, height: 4, tileWidth: 16, tileHeight: 8,
    layers: [{ ...LAYER, tiles: [] }], objects: [object(1)],
    enemies: [{ id: id(2), enemyTypeId: id(200), x: 4, y: 1, facing: 'left', returns: 'on_respawn' }],
    npcs: [{ id: id(3), spriteId: 5, x: 0, y: 3, facing: 'up' }],
    phases: [], spawnPoint: null, version: 0,
  }
  expect(request).toStrictEqual(saveMinimal)
})
