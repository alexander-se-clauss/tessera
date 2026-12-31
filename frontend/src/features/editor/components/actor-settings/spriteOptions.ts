import { getSpriteFrameSourceRect, spriteCategory, tilesetToSpriteDefinition, type SpriteCategory, type SpriteDefinition, type SpriteFrame } from '../../model/sprite'
import type { PlacedFrame } from '../../model/spriteActions'
import { baseFrameOf, idlePose, placeFrame } from '../../model/spriteAnimation'
import { frameBounds } from '../../model/actionDrawing'
import { isComposed } from '../../model/spriteParts'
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
  const composed = frames.flatMap(({ composed }) => (composed ? [frameBounds(composed.placed, composed.baseFrame)] : []))
  const fit = PREVIEW_SIZE / Math.max(width, height, ...composed.flatMap((bounds) => [bounds.width, bounds.height]))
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

/**
 * The same for a frame that was resolved for a direction. Its reflection already includes the flips of the frame.
 * `sprites` are the ones that its parts can be cut from.
 */
export function placedFrameSource(sprite: SpriteDefinition, placed: PlacedFrame, sprites: SpriteDefinition[]): SpriteFrameSource {
  const { frame, mirrorX, mirrorY } = placed
  const source = resolveFrameSource(sprite, { ...frame, flipX: mirrorX, flipY: mirrorY })
  return isComposed(frame) ? { ...source, composed: { placed, baseFrame: baseFrameOf(sprite), sprites } } : source
}

/** A mirrored state only repeats another one. */
const ownStates = ({ states }: SpriteDefinition) => states.filter(({ mirrorOf }) => mirrorOf === undefined)

/** A frame of a state as it is, without a direction. */
const ownFrameSource = (sprite: SpriteDefinition, frame: SpriteFrame | undefined, sprites: SpriteDefinition[]) => (
  frame ? placedFrameSource(sprite, placeFrame(frame, { mirrorX: false }, baseFrameOf(sprite)), sprites) : resolveFrameSource(sprite, null)
)

/** The front-facing idle pose, or the first frame of a sprite without one. */
export function pickPreviewFrame(sprite: SpriteDefinition, sprites: SpriteDefinition[]): SpriteFrameSource {
  const placed = idlePose(sprite, 'down')
  return placed ? placedFrameSource(sprite, placed, sprites) : ownFrameSource(sprite, ownStates(sprite).find(({ frames }) => frames.length > 0)?.frames[0], sprites)
}

function pickMovementFrames(sprite: SpriteDefinition, sprites: SpriteDefinition[]) {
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

  return Array.from({ length: 4 }, (_, index) => ownFrameSource(sprite, frames[index % frames.length], sprites))
}

/** What can be chosen for something that needs this category. The sprite that it already has stays in the list. */
export function selectableSprites<Option extends Pick<SpriteOption, 'id' | 'tileset'>>(options: Option[], category: SpriteCategory, currentId?: number | '' | null): Option[] {
  return options.filter(({ id, tileset }) => id === currentId || spriteCategory(tileset) === category)
}

/** The sprites of a project. Their pictures can have parts of each other. */
export function toSpriteOptions(tilesets: Tileset[]): SpriteOption[] {
  const sprites = tilesets.map(tilesetToSpriteDefinition)
  return tilesets.map((tileset, index) => ({
    id: tileset.id,
    name: tileset.name,
    tileset,
    sprite: sprites[index],
    previewFrame: pickPreviewFrame(sprites[index], sprites),
    movementFrames: pickMovementFrames(sprites[index], sprites),
  }))
}
