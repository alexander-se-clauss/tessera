import type { PhaseEdits } from '../model/phases'
import type { GameMap, MapLayer, MapObject, PlacedEnemy, PlacedNpc, SpawnPoint } from '../model/types'

export type AssignMapToGroupRequest = {
  mapGroupId: number | null
  gridCol: number | null
  gridRow: number | null
}

export type MapCreateRequest = {
  name: string
  width?: number
  height?: number
  tileWidth?: number
  tileHeight?: number
  layers?: MapLayer[]
  objects?: MapObject[]
  mapGroupId?: number | null
}

export type MapUpdateRequest = {
  name: string
  width: number
  height: number
  tileWidth: number
  tileHeight: number
  layers: MapLayer[]
  objects: MapObject[]
  enemies: PlacedEnemy[]
  npcs: PlacedNpc[]
  phases: PhaseEdits[]
  spawnPoint: SpawnPoint | null
  /** The version that the changes are based on. */
  version: number
}

/** Everything of a map that is saved with it. The group and the music have their own requests. */
export function toMapUpdateRequest(map: GameMap, version: number): MapUpdateRequest {
  return {
    name: map.name,
    width: map.width,
    height: map.height,
    tileWidth: map.tileWidth,
    tileHeight: map.tileHeight,
    layers: map.layers,
    objects: map.objects ?? [],
    enemies: map.enemies,
    npcs: map.npcs,
    phases: map.phases,
    spawnPoint: map.spawnPoint ?? null,
    version,
  }
}
