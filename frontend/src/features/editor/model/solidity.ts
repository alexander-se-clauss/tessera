import type { MapObject, ObjectType, TileHitbox, Tileset } from './types'
import type { getCellDisplay } from './utils'

export const findSolidObjectAtCell = (objects: MapObject[], objectTypes: ObjectType[], tilesets: Tileset[], x: number, y: number) => (
  [...objects].reverse().find((object) => {
    const objectType = objectTypes.find((candidate) => String(candidate.id) === String(object.objectTypeId))
    if (!objectType) return false
    const solid = objectIsSolid(object, objectType) || (
      object.properties.solidOverride == null &&
      composedTileSolidFallback(tilesets, objectType.tilesetId, objectType.config.visual.tileIndex)
    )
    if (!solid) return false
    const spanX = objectType.config.visual.spanX ?? objectType.spanX ?? 1
    const spanY = objectType.config.visual.spanY ?? objectType.spanY ?? 1
    return x >= object.x && x < object.x + spanX && y >= object.y && y < object.y + spanY
  }) ?? null
)

function objectIsSolid(object: MapObject, objectType: ObjectType): boolean {
  if (object.properties.interaction?.type === 'door') {
    const stateName = object.properties.currentState === 'open' ? 'open' : 'closed'
    const collision = object.properties.states?.[stateName]?.collision
    if (collision) return collision === 'solid'
    return stateName === 'closed'
  }
  return object.properties.solidOverride ?? objectType.config.defaultSolid
}

function composedTileSolidFallback(tilesets: Tileset[], tilesetId: number, tileIndex: number): boolean {
  const tileset = tilesets.find((candidate) => candidate.id === tilesetId)
  const solid = solidTileResult(tilesets, tilesetId, tileIndex)
  return Boolean(solid || tileset?.type === 'object')
}

type SolidTileResult = { tile: { metadata?: { hitbox?: TileHitbox } } | null; tileset: Tileset | null }

export function solidTileResult(tilesets: Tileset[], tilesetId: number | null | undefined, tileIndex: number): SolidTileResult | null {
  if (!tilesetId) return null
  const tileset = tilesets.find((candidate) => candidate.id === tilesetId)
  if (!tileset) return null

  const legacyTile = tileset.tiles.find((tile) => tile.index === tileIndex)
  if (legacyTile?.metadata?.solid) return { tile: legacyTile, tileset }

  if (!tileset.tileMap || Object.keys(tileset.tileMap).length === 0) return null
  const slot = `${tileIndex % Math.max(1, tileset.columns)},${Math.floor(tileIndex / Math.max(1, tileset.columns))}`
  for (const group of tileset.groups ?? []) {
    const slotIndex = (group.tiles ?? []).indexOf(slot)
    if (slotIndex < 0) continue
    const tileRef = group.tileRefs?.[slotIndex]
    const tileOverrides = (group.metadata?.tileOverrides ?? {}) as Record<string, { solid?: boolean; hitbox?: TileHitbox; collisionMask?: boolean[] }>
    const override = tileRef ? tileOverrides[String(tileRef.tileId)] : undefined
    const groupSolid = Boolean(
      group.solid ??
      group.metadata?.solid ??
      (String(group.metadata?.defaultCollision ?? 'none') === 'solid' || group.type === 'wall'),
    )
    const solid = override?.solid ?? groupSolid
    if (!solid) return null
    return { tile: { metadata: { hitbox: override?.hitbox ?? hitboxFromMask(override?.collisionMask, tileset.tileWidth, tileset.tileHeight) ?? undefined } }, tileset }
  }
  return null
}

function hitboxFromMask(mask: boolean[] | undefined, tileWidth: number, tileHeight: number): TileHitbox | null {
  if (!mask?.some(Boolean)) return null
  const maskSize = Math.sqrt(mask.length)
  if (!Number.isInteger(maskSize) || maskSize <= 0) return null
  let minX = maskSize
  let minY = maskSize
  let maxX = -1
  let maxY = -1
  mask.forEach((solid, index) => {
    if (!solid) return
    const x = index % maskSize
    const y = Math.floor(index / maskSize)
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  })
  if (maxX < minX || maxY < minY) return null
  const cellW = tileWidth / maskSize
  const cellH = tileHeight / maskSize
  return {
    offsetX: Math.floor(minX * cellW),
    offsetY: Math.floor(minY * cellH),
    width: Math.ceil((maxX - minX + 1) * cellW),
    height: Math.ceil((maxY - minY + 1) * cellH),
  }
}

export function cellSolidity(display: ReturnType<typeof getCellDisplay>, solidObject: MapObject | null, tilesets: Tileset[]): SolidTileResult | null {
  if (solidObject || display.collision) return { tile: null, tileset: null }
  for (const cell of [display.background, display.foreground]) {
    if (!cell?.tilesetId) continue
    const solidTile = solidTileResult(tilesets, cell.tilesetId, cell.tileIndex)
    if (solidTile) return solidTile
  }
  return null
}
