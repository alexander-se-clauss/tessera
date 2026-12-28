import { getSpriteFrameSourceRect, tilesetToSpriteDefinition, type SpriteDefinition, type SpriteFrame } from '../../model/sprite'
import type { PlacedFrame } from '../../model/spriteActions'
import { idlePose } from '../../model/spriteAnimation'
import type { Tileset } from '../../model/types'
import type { SpriteFrameSource, SpriteOption } from './types'

const PREVIEW_SIZE = 144

/**
 * Area and scale of the large preview. Its top left corner is the position of the actor, where the engine
 * draws the frame and measures the collision box from. A frame can be larger or smaller than the base frame.
 * All frames of an animation have the same scale.
 */
export function previewArea(frames: SpriteFrameSource[]) {
  const [first] = frames
  const width = Math.max(first?.frameW ?? 16, ...frames.map(({ srcW }) => srcW))
  const height = Math.max(first?.frameH ?? 16, ...frames.map(({ srcH }) => srcH))
  const fit = PREVIEW_SIZE / Math.max(width, height)
  const scale = fit >= 1 ? Math.floor(fit) : fit
  return { width: width * scale, height: height * scale, scale }
}

export function resolveFrameSource(sprite: SpriteDefinition, frame: SpriteFrame | null | undefined): SpriteFrameSource {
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
    mirrorX: frame?.flipX ?? frame?.flip ?? false,
    mirrorY: frame?.flipY ?? false,
  }
}

/** The same for a frame that was resolved for a direction. Its reflection already includes the flips of the frame. */
export function placedFrameSource(sprite: SpriteDefinition, { frame, mirrorX, mirrorY }: PlacedFrame): SpriteFrameSource {
  return resolveFrameSource(sprite, { ...frame, flipX: mirrorX, flipY: mirrorY })
}

/** A mirrored state only repeats another one. */
const ownStates = ({ states }: SpriteDefinition) => states.filter(({ mirrorOf }) => mirrorOf === undefined)

/** The front-facing idle pose, or the first frame of a sprite without one. */
export function pickPreviewFrame(sprite: SpriteDefinition): SpriteFrameSource {
  const placed = idlePose(sprite, 'down')
  return placed ? placedFrameSource(sprite, placed) : resolveFrameSource(sprite, ownStates(sprite).find(({ frames }) => frames.length > 0)?.frames[0])
}

function pickMovementFrames(sprite: SpriteDefinition) {
  const states = ownStates(sprite)
  const walkState =
    states.find((state) => state.name === 'walk_down') ??
    states.find((state) => state.tag === 'walk') ??
    states.find((state) => state.tag === 'idle') ??
    states[0]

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
