import { getSpriteFrameSourceRect, type SpriteDefinition, type SpriteFrame, type SpriteState } from './sprite'
import { FACINGS, type Facing } from './spriteActions'
import { mirrorRect, type PlacedFrame, placePart, type Size } from './spritePlacement'
import { isComposed } from './spriteParts'
import { mirrorSource, stateMirrorAxis } from './stateMirror'

export type ResolvedAnimation = Reflection & {
  name: string
  /** The walk animation replaces a missing idle animation, so only its first frame is shown. */
  isStill?: boolean
}

type Reflection = Pick<PlacedFrame, 'mirrorX' | 'mirrorY'>

type AnimatedSprite = Pick<SpriteDefinition, 'states'>

/** Parts of a mirrored frame are reflected about the base frame. */
type DrawnSprite = AnimatedSprite & Pick<SpriteDefinition, 'baseFrameWidth' | 'baseFrameHeight'>

export const baseFrameOf = ({ baseFrameWidth, baseFrameHeight }: Pick<SpriteDefinition, 'baseFrameWidth' | 'baseFrameHeight'>): Size => ({ width: baseFrameWidth, height: baseFrameHeight })

/** Which state shows an actor that stands or walks. */
export function resolveAnimation(sprite: AnimatedSprite, facing: Facing, moving: boolean): ResolvedAnimation {
  const walkState = resolveDirectionalState(sprite, 'walk', facing)
  const idleState = resolveDirectionalState(sprite, 'idle', facing)

  if (moving) {
    return walkState ?? { name: 'idle', mirrorX: false }
  }

  if (idleState) return idleState
  const plainIdle = findState(sprite, 'idle')
  if (plainIdle && plainIdle.frames.length > 0) return { name: plainIdle.name, mirrorX: false }
  if (walkState) return { ...walkState, isStill: true }
  return { name: 'idle', mirrorX: false }
}

/** Which state shows an actor that pushes against something solid, or null without frames for the direction. */
export function pushAnimation(sprite: AnimatedSprite, facing: Facing): ResolvedAnimation | null {
  return withFrames(sprite, resolveDirectionalState(sprite, 'push', facing))
}

/** Which state shows an actor in water, or null without frames for the direction. A still one keeps its first frame. */
export function swimAnimation(sprite: AnimatedSprite, facing: Facing, moving: boolean): ResolvedAnimation | null {
  const swim = withFrames(sprite, resolveDirectionalState(sprite, 'swim', facing))
  return swim && { ...swim, isStill: !moving }
}

/** The first walk frame of the direction, or null if there is none. */
export function stillWalkAnimation(sprite: AnimatedSprite, facing: Facing): ResolvedAnimation | null {
  const walk = withFrames(sprite, resolveDirectionalState(sprite, 'walk', facing))
  return walk && { ...walk, isStill: true }
}

/** The directions without an own or mirrored walk animation. An actor that walks there shows another animation or nothing. */
export function missingWalkDirections(sprite: AnimatedSprite): Facing[] {
  return FACINGS.filter((facing) => stillWalkAnimation(sprite, facing) === null)
}

/** The first frame that an actor shows at the start of the game, before it walks. */
export function standingFrame(sprite: DrawnSprite, facing: Facing): PlacedFrame | null {
  const animation = resolveAnimation(sprite, facing, false)
  const [frame] = animationFrames(sprite, animation.name)
  return frame ? placeFrame(frame, animation, baseFrameOf(sprite)) : null
}

/** The frames that an actor shows one after the other while it walks. */
export function walkFrames(sprite: DrawnSprite, facing: Facing): PlacedFrame[] {
  const animation = resolveAnimation(sprite, facing, true)
  return animationFrames(sprite, animation.name).map((frame) => placeFrame(frame, animation, baseFrameOf(sprite)))
}

/** The frames for a defeated actor, or none. */
export const dieFrames = (sprite: DrawnSprite, facing: Facing): PlacedFrame[] => framesToPlayOnce(sprite, 'die', facing)

/** The frames of the state with the tag, or none. A state of the direction has priority. */
export function framesToPlayOnce(sprite: DrawnSprite, tag: 'die' | 'drown', facing: Facing): PlacedFrame[] {
  const tagged = sprite.states.filter((state) => state.tag === tag)
  const directional = resolveDirectionalState({ states: tagged }, tag, facing)
  const animation = directional ?? { name: tagged.find(({ frames }) => frames.length > 0)?.name ?? '', mirrorX: false }
  return (findState({ states: tagged }, animation.name)?.frames ?? []).map((frame) => placeFrame(frame, animation, baseFrameOf(sprite)))
}

/** The frame of a sequence that is played once at a time in milliseconds, or null when it is over. */
export function frameAt(frames: readonly PlacedFrame[], elapsed: number): PlacedFrame | null {
  let rest = elapsed
  for (const placed of frames) {
    rest -= placed.frame.duration
    if (rest < 0) return placed
  }
  return null
}

/** The frames of the state, or of the next best one. */
export function animationFrames(sprite: AnimatedSprite, stateName: string): SpriteFrame[] {
  const state =
    findState(sprite, stateName) ??
    sprite.states.find((s) => s.tag === 'idle') ??
    sprite.states[0]
  return state?.frames ?? []
}

/**
 * The first frame of a standing actor that looks in a direction. Used for the steps of an action that have no pose.
 * The plain idle state usually faces the front. For the other directions, the first walk frame is therefore better.
 */
export function idlePose(sprite: DrawnSprite, facing: Facing): PlacedFrame | null {
  const plainIdle = { name: 'idle', mirrorX: false }
  const walk = resolveDirectionalState(sprite, 'walk', facing)
  const candidates = [
    resolveDirectionalState(sprite, 'idle', facing),
    ...(facing === 'down' ? [plainIdle, walk] : [walk, plainIdle]),
  ]
  for (const candidate of candidates) {
    const frame = candidate && findState(sprite, candidate.name)?.frames[0]
    if (frame) return placeFrame(frame, candidate, baseFrameOf(sprite))
  }
  const frame = animationFrames(sprite, plainIdle.name)[0]
  return frame ? placeFrame(frame, plainIdle, baseFrameOf(sprite)) : null
}

/** The state whose frames a state shows, and how. A linked state mirrors its source. Null if the link is broken. */
export function stateArt(states: SpriteState[], state: SpriteState): (Reflection & { source: SpriteState }) | null {
  if (state.mirrorOf === undefined) return { source: state, mirrorX: false }
  const source = mirrorSource(states, state)
  if (!source) return null
  return stateMirrorAxis(state) === 'x' ? { source, mirrorX: true } : { source, mirrorX: false, mirrorY: true }
}

/**
 * Where a frame of a state is drawn. A flipped frame that is mirrored looks like the original. A simple frame always
 * starts in the upper left corner of the base frame. With parts, the whole picture is reflected about the base frame.
 */
export function placeFrame(frame: SpriteFrame, { mirrorX, mirrorY = false }: Reflection, baseFrame: Size): PlacedFrame {
  const isUpsideDown = mirrorY !== (frame.flipY ?? false)
  const flips = { mirrorX: mirrorX !== (frame.flipX ?? false), ...(isUpsideDown && { mirrorY: true }) }
  if (!isComposed(frame)) return { frame, x: 0, y: 0, ...flips }

  const axis = mirrorX ? 'x' : mirrorY ? 'y' : null
  const { width, height } = getSpriteFrameSourceRect(frame, baseFrame.width, baseFrame.height)
  const { x, y } = mirrorRect({ x: frame.placeX ?? 0, y: frame.placeY ?? 0, width, height }, axis, baseFrame)
  return { frame, x, y, ...flips, parts: frame.parts?.map((part) => placePart(part, axis, baseFrame)) }
}

function withFrames(sprite: AnimatedSprite, animation: ResolvedAnimation | null): ResolvedAnimation | null {
  return animation && findState(sprite, animation.name)?.frames.length ? animation : null
}

function resolveDirectionalState(sprite: AnimatedSprite, baseName: string, facing: Facing): ResolvedAnimation | null {
  const state = findDirectionalState(sprite, baseName, facing)
  if (!state) return null
  // A broken link counts as a missing direction.
  const art = stateArt(sprite.states, state)
  if (!art) return null
  const { source, ...reflection } = art
  return { name: source.name, ...reflection }
}

function findState(sprite: AnimatedSprite, name: string): SpriteState | undefined {
  const normalizedName = normalizeStateName(name)
  return sprite.states.find((s) => normalizeStateName(s.name) === normalizedName)
}

function findDirectionalState(sprite: AnimatedSprite, baseName: string, facing: Facing): SpriteState | undefined {
  const exact = findState(sprite, `${baseName}_${facing}`)
  if (exact) return exact

  const normalizedBase = normalizeStateName(baseName)
  const normalizedDirection = normalizeStateName(facing)

  const namedMatch = sprite.states.find((state) => {
    const normalizedName = normalizeStateName(state.name)
    return (
      normalizedName === `${normalizedBase}_${normalizedDirection}` ||
      normalizedName === `${normalizedDirection}_${normalizedBase}` ||
      normalizedName.includes(`${normalizedBase}_${normalizedDirection}`) ||
      normalizedName.includes(`${normalizedDirection}_${normalizedBase}`)
    )
  })
  if (namedMatch) return namedMatch

  return sprite.states.find((state) => {
    const normalizedName = normalizeStateName(state.name)
    return state.tag === baseName && (
      normalizedName === normalizedDirection ||
      normalizedName === `${normalizedDirection}_${normalizedBase}` ||
      normalizedName === `${normalizedBase}_${normalizedDirection}` ||
      normalizedName.startsWith(`${normalizedDirection}_`) ||
      normalizedName.endsWith(`_${normalizedDirection}`)
    )
  })
}

function normalizeStateName(name: string): string {
  return name.trim().toLowerCase().replace(/[\s-]+/g, '_')
}
