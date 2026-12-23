import type { Tileset } from '../../model/types'
import type { SpriteDefinition, SpriteFrame } from '../../sprites/types/sprite'
import { getSpriteFrameSourceRect } from '../../sprites/types/sprite'
import { tilesetToSpriteDefinition } from '../../sprites/utils/spriteDefinition'
import type { SpriteFrameSource, SpriteOption } from './types'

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
