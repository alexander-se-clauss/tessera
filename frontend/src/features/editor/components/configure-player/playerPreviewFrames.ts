import type { Tileset } from '../../model/types'
import type { SpriteDefinition, SpriteFrame } from '../../sprites/types/sprite'
import { getSpriteFrameSourceRect } from '../../sprites/types/sprite'
import { tilesetToSpriteDefinition } from '../../sprites/utils/spriteDefinition'
import type { SpriteFrameSource, SpriteOption } from './types'

const PREVIEW_SIZE = 144

/**
 * Area and scale of the large preview. Its top left corner is the position of the player, where the engine
 * draws the frame and measures the collision box from. The frame can be larger or smaller than the base frame.
 */
export function playerPreviewArea(frame: SpriteFrameSource | null) {
  const width = Math.max(frame?.frameW ?? 16, frame?.srcW ?? 0)
  const height = Math.max(frame?.frameH ?? 16, frame?.srcH ?? 0)
  const fit = PREVIEW_SIZE / Math.max(width, height)
  const scale = fit >= 1 ? Math.floor(fit) : fit
  return { width: width * scale, height: height * scale, scale }
}

function resolveFrameSource(sprite: SpriteDefinition, frame: SpriteFrame | null | undefined): SpriteFrameSource {
  const fallbackFrame = frame ?? {
    col: 0,
    row: 0,
    spanX: 1,
    spanY: 1,
    offsetX: 0,
    offsetY: 0,
    duration: 150,
  }
  const rect = getSpriteFrameSourceRect(fallbackFrame, sprite.baseFrameWidth, sprite.baseFrameHeight)

  return {
    imageUrl: sprite.imageUrl,
    blockedColors: sprite.blockedColors,
    srcX: rect.x,
    srcY: rect.y,
    srcW: rect.width,
    srcH: rect.height,
    frameW: sprite.baseFrameWidth,
    frameH: sprite.baseFrameHeight,
  }
}

function pickPreviewFrame(sprite: SpriteDefinition) {
  const preferredState =
    sprite.states.find((state) => state.tag === 'idle') ??
    sprite.states.find((state) => state.tag === 'walk') ??
    sprite.states[0]

  return resolveFrameSource(sprite, preferredState?.frames[0])
}

function pickMovementFrames(sprite: SpriteDefinition) {
  const walkState =
    sprite.states.find((state) => state.name === 'walk_down') ??
    sprite.states.find((state) => state.tag === 'walk') ??
    sprite.states.find((state) => state.tag === 'idle') ??
    sprite.states[0]

  const frames = walkState?.frames ?? []
  if (frames.length === 0) {
    return Array.from({ length: 4 }, () => resolveFrameSource(sprite, null))
  }

  return Array.from({ length: 4 }, (_, index) => resolveFrameSource(sprite, frames[index % frames.length]))
}

export function toSpriteOption(tileset: Tileset): SpriteOption {
  const sprite = tilesetToSpriteDefinition(tileset)
  return {
    id: tileset.id,
    name: tileset.name,
    tileset,
    sprite,
    previewFrame: pickPreviewFrame(sprite),
    movementFrames: pickMovementFrames(sprite),
  }
}
