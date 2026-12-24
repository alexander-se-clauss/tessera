import type { SourceRegion } from './sourceRegionTiles'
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
  sourceOffsetX?: number
  sourceOffsetY?: number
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

export type TilesetOrganizeCollisionStepProps = {
  allTiles: ExtractedTile[]
  approvedTiles: ExtractedTile[]
  sourceImageUrl?: string
  sourceImageWidth?: number
  sourceImageHeight?: number
  sourceGridW?: number
  sourceGridH?: number
  hasTargetTileset?: boolean
  sourceToolbarContent?: ReactNode
  targetSelector?: ReactNode
  crossTilesetTargets?: Array<{ tilesetId: number; tilesetName: string; groups: Array<{ id: string; name: string; width: number; height: number }> }>
  onToggleSourceRegion?: (regions: Array<{ sourceX: number; sourceY: number; width: number; height: number; imageUrl: string }>) => void
  onPickStateSprite: (region: SourceRegion, tileId: number, stateId: string) => void
  onCreateSourceRegionTile?: (region: { sourceX: number; sourceY: number; width: number; height: number; imageUrl: string }) => ExtractedTile | null
  activeGroup: GroupDraft | null
  groups: GroupDraft[]
  organizeSelectedTileIds: number[]
  selectedLayoutTileId: number | null
  draggedLayoutItem: { tileId: number | null; x: number; y: number } | null
  onSetSelectedLayoutTileId: (tileId: number | null) => void
  onSetDraggedLayoutItem: (item: { tileId: number | null; x: number; y: number } | null) => void
  onDeleteGroup: (groupId: string) => void
  onAssignSelectedToGroup: () => void
  onUpdateGroupDimension: (groupId: string, key: 'width' | 'height', value: number) => void
  onUpdateGroupTileType: (groupId: string, tileType: TileType) => void
  onUpdateTileOverride: (tileId: number, groupId: string, updates: Partial<TileOverride>) => void
  onAppendAnimationFrame: (baseTileId: number, groupId: string, frame: AnimationFrameRef) => void
  onMoveLayoutItem: (source: { tileId: number | null; x: number; y: number }, target: { tileId: number | null; x: number; y: number }) => void
  onRemoveTileFromGroup: (tileId: number) => void
  onMoveTileToGroup: (tileId: number, sourceGroupId: string, targetGroupId: string) => void
  onMoveTileToTilesetGroup?: (tileId: number, sourceGroupId: string, targetTilesetId: number, targetGroupId: string) => void
  onDuplicateTileToGroup: (tileId: number, sourceGroupId: string, targetGroupId: string) => void
  onRemoveTileFromSpecificGroup: (tileId: number, groupId: string) => void
}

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
