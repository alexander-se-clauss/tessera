import type { ObjectType, TileHitbox, Tileset } from '../model/types'
import { tileAssetKey, type TileHitboxMap } from './engine/types'

export function buildTileHitboxMap(tilesets: Tileset[]): TileHitboxMap {
  const tileHitboxMap: TileHitboxMap = new Map()
  for (const tileset of tilesets) {
    const fullTile: TileHitbox = { offsetX: 0, offsetY: 0, width: tileset.tileWidth, height: tileset.tileHeight }

    if (tileset.tileMap && Object.keys(tileset.tileMap).length > 0) {
      for (const group of tileset.groups ?? []) {
        const groupSolid = Boolean(
          group.solid ??
          group.metadata?.solid ??
          (String(group.metadata?.defaultCollision ?? 'none') === 'solid' || group.type === 'wall'),
        )
        const tileOverrides = (group.metadata?.tileOverrides ?? {}) as Record<string, { solid?: boolean; hitbox?: TileHitbox; collisionMask?: boolean[] }>
        for (const [slotIndex, slot] of (group.tiles ?? []).entries()) {
          const [colRaw, rowRaw] = slot.split(',')
          const col = Number(colRaw) || 0
          const row = Number(rowRaw) || 0
          const tileIndex = row * Math.max(1, tileset.columns) + col
          const tileRef = group.tileRefs?.[slotIndex]
          const override = tileRef ? tileOverrides[String(tileRef.tileId)] : undefined
          const solid = override?.solid ?? groupSolid
          if (!solid) continue
          const key = tileAssetKey(tileset.id, tileIndex)
          if (!key) continue
          tileHitboxMap.set(key, override?.hitbox ?? hitboxFromMask(override?.collisionMask, tileset.tileWidth, tileset.tileHeight) ?? fullTile)
        }
      }
      continue
    }

    for (const tile of tileset.tiles) {
      if (!tile.metadata?.solid) continue
      const key = tileAssetKey(tileset.id, tile.index)
      if (!key) continue
      tileHitboxMap.set(key, tile.metadata.hitbox ?? fullTile)
    }
  }
  return tileHitboxMap
}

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
