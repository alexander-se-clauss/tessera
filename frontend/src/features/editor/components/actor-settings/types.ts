import type { Tileset } from '../../model/types'
import type { SpriteDefinition } from '../../model/sprite'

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
}

export type SpriteOption = {
  id: number
  name: string
  tileset: Tileset
  sprite: SpriteDefinition
  previewFrame: SpriteFrameSource
  movementFrames: SpriteFrameSource[]
}
