import type { MapObject, ObjectType, Tileset } from './types'

/**
 * Whether an object blocks the player, in the preview and in the Collision tab.
 * `objectType` must come from `resolveObjectTypeSolidity`, which adds the settings of its tileset.
 */
export function objectIsSolid(obj: MapObject, objectType: ObjectType): boolean {
  // New stateful model: use current state's collision flag
  if (objectType.config.isStateful && objectType.config.stateDefs?.length) {
    const currentId = obj.properties.currentState ?? obj.properties.initialStateId ?? objectType.config.stateDefs[0].id
    const stateDef = objectType.config.stateDefs.find((s) => s.id === currentId || s.name === currentId)
    if (stateDef) return stateDef.collision === 'solid'
  }

  // Legacy door model
  if (obj.properties.interaction?.type === 'door') {
    return obj.properties.currentState !== 'open'
  }

  return obj.properties.solidOverride ?? objectType.config.defaultSolid
}

/** Makes object types solid by default if their tile is solid in its tileset. */
export function resolveObjectTypeSolidity(objectTypes: ObjectType[], tilesets: Tileset[]): ObjectType[] {
  return objectTypes.map((objectType) => {
    if (objectType.config.defaultSolid) return objectType
    const tileset = tilesets.find((candidate) => candidate.id === objectType.tilesetId)
    if (!composedTileIsSolid(tileset, objectType.config.visual.tileIndex)) return objectType
    return {
      ...objectType,
      config: {
        ...objectType.config,
        defaultSolid: true,
      },
    }
  })
}

function composedTileIsSolid(tileset: Tileset | undefined, tileIndex: number): boolean {
  if (!tileset?.tileMap || Object.keys(tileset.tileMap).length === 0) return false
  const slot = `${tileIndex % Math.max(1, tileset.columns)},${Math.floor(tileIndex / Math.max(1, tileset.columns))}`
  for (const group of tileset.groups ?? []) {
    const slotIndex = (group.tiles ?? []).indexOf(slot)
    if (slotIndex < 0) continue
    const tileRef = group.tileRefs?.[slotIndex]
    const overrides = (group.metadata?.tileOverrides ?? {}) as Record<string, { solid?: boolean }>
    const override = tileRef ? overrides[String(tileRef.tileId)] : undefined
    return Boolean(
      override?.solid ??
      group.solid ??
      group.metadata?.solid ??
      (String(group.metadata?.defaultCollision ?? 'none') === 'solid' || group.type === 'wall' || tileset.type === 'object'),
    )
  }
  return false
}
