export type TileType = 'floor' | 'wall' | 'water' | 'object'
export type AssetType = 'environment' | 'character'
export type TileGroupCategory = 'GROUP' | 'CHARACTER_STATE'

export type Tileset = {
  id: number
  projectId: number
  name: string
  imageUrl: string
  assetType: AssetType
  type?: 'background' | 'object'
  tileWidth: number
  tileHeight: number
  columns: number
  rows: number
  composedWidth?: number
  composedHeight?: number
  margin: number
  spacing: number
  sourceImportId: number | null
  metadata?: Record<string, unknown>
  tileMap?: Record<string, ComposedTileMetadata>
  tiles: TilesetTile[]
  groups: TileGroup[]
  createdAt: string
  updatedAt: string
}

export type ComposedTileMetadata = {
  sourceRef?: string
  animated?: boolean
  frameCount?: number
  frameDuration?: number
  frameSlots?: Array<{ col: number; row: number }>
  /** Applied when the tile is drawn. The image keeps the original pixels. */
  blockedColors?: string[]
  deletedPixels?: string[]
  /** Unknown for tiles that were imported before source images were stored. */
  source?: SourceImageRegion
}

export type TileHitbox = {
  offsetX: number
  offsetY: number
  width: number
  height: number
}

export type TileMetadata = {
  tileType: TileType
  solid: boolean
  hitbox?: TileHitbox
  groupId?: number
  groupName?: string
  groupCategory?: string
  groupX?: number
  groupY?: number
  defaultSolid?: boolean
  defaultCollision?: string
}

export type TilesetTile = {
  id: number
  extractedTileId: number
  index: number
  imageUrl: string
  metadata: TileMetadata
}

export type TileRef = {
  tileId: number
  x: number
  y: number
  /** The tile was outside when its group got smaller. It remembers its cell, but is not in the grid and not in the palettes. */
  unplaced?: boolean
}

export type TileGroup = {
  id: number | string
  name: string
  type: AssetType | TileType | 'object' | string
  category?: TileGroupCategory
  tileRefs?: TileRef[]
  tileRefSlots?: string[]
  tiles?: string[]
  solid?: boolean
  metadata?: Record<string, unknown>
  orderIndex?: number
}

export type SourceOccurrence = {
  x: number
  y: number
}

/** An original image of the project that tiles are cut from. */
export type SourceImage = {
  id: number
  fileName: string
  imageUrl: string
  width: number
  height: number
}

export type SourceImageRegion = { imageId: number; x: number; y: number; width: number; height: number }

/** With an URL, the tile is drawn from the source image, because the tileset can still have other pixels. */
export type TileSource = SourceImageRegion & { url?: string }

export type ExtractedTile = {
  id: number
  index: number
  hash: string
  imageUrl: string
  sourceOccurrences: SourceOccurrence[]
  /** `imageUrl` shows only this tile. Older imports stored one image per tile. */
  hasOwnImage?: boolean
  /** The region of a source image that the tile was cut from, if it is known. */
  source?: TileSource
}
