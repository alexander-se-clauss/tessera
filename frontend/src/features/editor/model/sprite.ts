import type { SpriteAction, SpritePart } from './spriteActions'
import type { Tileset } from './types'

export type SpriteStateTag =
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall'
  | 'attack' | 'hurt' | 'die' | 'drown' | 'swim'
  | 'climb' | 'push' | 'carry' | 'sit' | 'sleep' | 'custom'

/** What a sprite is made for: the player, enemies and NPCs, or visual effects. */
export type SpriteCategory = 'character' | 'effect'

export interface SpriteFrame {
  col: number
  row: number
  spanX: number
  spanY: number
  offsetX: number
  offsetY: number
  pixelX?: number
  pixelY?: number
  pixelW?: number
  pixelH?: number
  duration: number
  /** Shows the frame mirrored, within the same area. Only for the frames of states. */
  flipX?: boolean
  /** Legacy horizontal flip on unlinked directions. */
  flip?: boolean
  /** The same upside down, for a copy of the other side of up and down. */
  flipY?: boolean
  /** More pictures behind and in front of the frame. Only for the frames of states. */
  parts?: SpritePart[]
  /** Moves the frame from the upper left corner of the base frame, for a frame with parts. Can be negative. */
  placeX?: number
  placeY?: number
}

export interface SpriteState {
  id: string
  name: string
  tag: SpriteStateTag
  /** Empty while the state mirrors another one. */
  frames: SpriteFrame[]
  /** ID of the state of the opposite side whose frames are shown mirrored. */
  mirrorOf?: string
}

export interface SpriteDefinition {
  id: string
  projectId: string
  name: string
  imageUrl: string
  blockedColors: string[]
  baseFrameWidth: number
  baseFrameHeight: number
  columns: number
  rows: number
  states: SpriteState[]
  actions: SpriteAction[]
  createdAt: string
  updatedAt: string
}

/** The area of a frame on the image of the sprite, in pixels. */
export function getSpriteFrameSourceRect(
  frame: SpriteFrame,
  baseFrameWidth: number,
  baseFrameHeight: number,
) {
  if (
    frame.pixelX !== undefined &&
    frame.pixelY !== undefined &&
    frame.pixelW !== undefined &&
    frame.pixelH !== undefined
  ) {
    return {
      x: frame.pixelX + frame.offsetX,
      y: frame.pixelY + frame.offsetY,
      width: frame.pixelW,
      height: frame.pixelH,
    }
  }

  return {
    x: frame.col * baseFrameWidth + frame.offsetX,
    y: frame.row * baseFrameHeight + frame.offsetY,
    width: frame.spanX * baseFrameWidth,
    height: frame.spanY * baseFrameHeight,
  }
}

/** The frame with the same size at another position on the image. */
export function moveFrameOnSheet(frame: SpriteFrame, position: { x?: number; y?: number }, baseFrameWidth: number, baseFrameHeight: number): SpriteFrame {
  const { x, y, width, height } = getSpriteFrameSourceRect(frame, baseFrameWidth, baseFrameHeight)
  return { ...frame, offsetX: 0, offsetY: 0, pixelX: position.x ?? x, pixelY: position.y ?? y, pixelW: width, pixelH: height }
}

/** Sprites from before there were categories have none. They are characters. */
export const spriteCategory = ({ metadata }: Pick<Tileset, 'metadata'>): SpriteCategory => (metadata?.category === 'effect' ? 'effect' : 'character')

/** Sprites are stored as tilesets with their states in `metadata`. Does not check the types of the metadata. */
export function tilesetToSpriteDefinition(tileset: Tileset): SpriteDefinition {
  const meta = tileset.metadata as {
    states?: SpriteDefinition['states']
    actions?: SpriteDefinition['actions']
    blockedColors?: string[]
    baseFrameWidth?: number
    baseFrameHeight?: number
  }

  return {
    id: String(tileset.id),
    projectId: String(tileset.projectId),
    name: tileset.name,
    imageUrl: tileset.imageUrl,
    blockedColors: meta.blockedColors ?? [],
    baseFrameWidth: meta.baseFrameWidth ?? tileset.tileWidth,
    baseFrameHeight: meta.baseFrameHeight ?? tileset.tileHeight,
    columns: tileset.columns,
    rows: tileset.rows,
    states: meta.states ?? [],
    actions: meta.actions ?? [],
    createdAt: tileset.createdAt,
    updatedAt: tileset.updatedAt,
  }
}
