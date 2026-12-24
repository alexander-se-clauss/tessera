import type { AssetType, TileType } from '../model/tileset'

export type TilesetRequest = {
  name: string
  type?: 'background' | 'object'
  imageUrl?: string
  assetType?: AssetType
  tileWidth: number
  tileHeight: number
  columns?: number
  rows?: number
  margin?: number
  spacing?: number
  metadata?: Record<string, unknown>
}

export type TilesetGroupRequest = {
  name?: string
  width?: number
  height?: number
  type?: TileType | 'object' | string
  orderIndex?: number
  metadata?: Record<string, unknown>
}

export type AssignTileToGroupRequest = {
  tilesetId: number
  groupId: string
  projectId: number
  sourceImage?: Blob
  tile: TileInstruction
}

export type RestitchTilesetTileRequest = {
  tilesetId: number
  projectId: number
  col: number
  row: number
  sourceImage?: Blob
  tile: TileInstruction
}

export type MoveTileToTilesetGroupRequest = {
  sourceTilesetId: number
  sourceGroupId: string
  projectId: number
  col: number
  row: number
  targetTilesetId: number
  targetGroupId: string
  duplicate?: boolean
}

/** Position on a stored source image. Without it, the pixels come from the uploaded image. */
type InstructionSource = { imageId: number; x: number; y: number }

/** Where the pixels of a tile come from, and how they are changed. */
export type TileInstruction = {
  clientId: string
  sourceX: number
  sourceY: number
  width: number
  height: number
  blockedColors?: string[]
  deletedPixels?: string[]
  animated?: boolean
  source?: InstructionSource
  frameDuration?: number
  frames?: Array<{ sourceX: number; sourceY: number; width: number; height: number; blockedColors?: string[]; deletedPixels?: string[]; source?: InstructionSource }> | null
}
