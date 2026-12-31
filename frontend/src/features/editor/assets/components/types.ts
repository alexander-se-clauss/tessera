import type { ReactNode } from 'react'
import type { ContactReactions } from '../../model/contactReactions'
import type { DropChances } from '../../model/drops'
import type { SoundChoice } from '../../model/soundCues'
import type { CollisionMask } from '../../model/tileCollision'
import type { AssetType, ExtractedTile, TileRef, TileType } from '../../model/types'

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
  collisionMask?: CollisionMask
  objectCategory?: string
  objectKind?: 'object' | 'door'
  /** Only in the open dialog. The slots of the tileset store the frames. */
  animationFrames?: AnimationFrameRef[]
  animationFrameDuration?: number
  animationLoop?: boolean
  isStateful?: boolean
  stateDefs?: ObjectStateDraftDef[]
  stateTransitions?: ObjectStateTransitionDraft[]
  contactReactions?: ContactReactions
  drops?: DropChances
}

export type GroupDraft = {
  id: string
  name: string
  type: AssetType
  tileRefs: TileRef[]
  metadata: Record<string, unknown>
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
  sound?: SoundChoice | null
}
