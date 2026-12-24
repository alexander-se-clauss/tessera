import type { ReactNode } from 'react'
import type { AssetType, ExtractedTile, ItemRequirement, TileRef, TileType, Tileset } from '../../model/types'

export type TileHitbox = {
  offsetX: number
  offsetY: number
  width: number
  height: number
}

export type AnimationFrameRef = {
  tileId: number
  tileIndex: number
  x: number
  y: number
}

export type TileOverride = {
  tileType?: TileType
  solid?: boolean
  blockedColors?: string[]
  deletedPixels?: string[]
  hitbox?: TileHitbox
  collisionMask?: boolean[][]
  objectCategory?: string
  objectKind?: 'object' | 'door'
  interactionType?: string
  movementPattern?: string
  movementDirection?: string
  animationFrames?: AnimationFrameRef[]
  animationFrameTileIds?: number[]
  animationFrameDuration?: number
  animationLoop?: boolean
  isStateful?: boolean
  stateDefs?: ObjectStateDraftDef[]
  stateTransitions?: ObjectStateTransitionDraft[]
}

export type GroupDraft = {
  id: string
  name: string
  type: AssetType
  tileRefs: TileRef[]
  metadata: Record<string, unknown>
}

export type TilesetImportDialogProps = {
  open: boolean
  projectId: number
  availableTilesets?: Tileset[]
  /** Selected when the dialog opens. Can still be missing in the available tilesets if it was just created. */
  initialTilesetId?: number | null
  onClose: () => void
}

/** Fields for the position of a tile on its source image, or a hint if that is not known. The owner of a frame is its tile. */
export type RenderRegion = (tile: ExtractedTile, ownerId?: number) => ReactNode

export type ObjectStateDraftDef = {
  id: string
  name: string
  sprite: { tileIndex: number; x?: number; y?: number }
  collision: 'solid' | 'passable'
  absent?: boolean
}

export type ObjectStateTransitionDraft = {
  id: string
  fromStateId: string
  toStateId: string
  condition: 'on_interact' | 'on_touched' | 'on_pushed' | 'on_trigger'
  requirement?: ItemRequirement
}
