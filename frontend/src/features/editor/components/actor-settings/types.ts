import type { Tileset } from '../../model/types'
import type { SpriteDefinition } from '../../model/sprite'
import type { PlacedFrame, Size } from '../../model/spritePlacement'

export type SpriteFrameSource = {
  imageUrl: string
  blockedColors: string[]
  srcX: number
  srcY: number
  srcW: number
  srcH: number
  frameW: number
  frameH: number
  mirrorX?: boolean
  mirrorY?: boolean
  /** For a frame with parts, which can come from the other sprites. */
  composed?: { placed: PlacedFrame; baseFrame: Size; sprites: SpriteDefinition[] }
}

export type SpriteOption = {
  id: number
  name: string
  tileset: Tileset
  sprite: SpriteDefinition
  previewFrame: SpriteFrameSource
  movementFrames: SpriteFrameSource[]
}
