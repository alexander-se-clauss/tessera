import type { SpriteDefinition, SpriteFrame, SpriteState } from './sprite'
import type { Facing, PlacedFrame } from './spriteActions'
import type { MirrorMovements } from './types'

export type ResolvedAnimation = {
  name: string
  mirrorX: boolean
  /** The walk animation replaces a missing idle animation, so only its first frame is shown. */
  isStill?: boolean
}

type AnimatedSprite = Pick<SpriteDefinition, 'states'>

/** Which state shows an actor that stands or walks. */
export function resolveAnimation(sprite: AnimatedSprite, facing: Facing, moving: boolean, mirror?: MirrorMovements): ResolvedAnimation {
  const walkState = resolveDirectionalState(sprite, 'walk', facing, mirror)
  const idleState = resolveDirectionalState(sprite, 'idle', facing, mirror)

  if (moving) {
    return walkState ?? { name: 'idle', mirrorX: false }
  }

  if (idleState) return idleState
  const plainIdle = findState(sprite, 'idle')
  if (plainIdle && plainIdle.frames.length > 0) return { name: plainIdle.name, mirrorX: false }
  if (walkState) return { ...walkState, isStill: true }
  return { name: 'idle', mirrorX: false }
}

/** The frames of the state, or of the next best one. */
export function animationFrames(sprite: AnimatedSprite, stateName: string): SpriteFrame[] {
  const state =
    findState(sprite, stateName) ??
    sprite.states.find((s) => s.tag === 'idle') ??
    sprite.states[0]
  return state?.frames ?? []
}

/** The first frame of a standing actor. Used for the steps of an action that have no pose. */
export function idlePose(sprite: AnimatedSprite, facing: Facing, mirror?: MirrorMovements): PlacedFrame | null {
  const { name, mirrorX } = resolveAnimation(sprite, facing, false, mirror)
  const frame = animationFrames(sprite, name)[0]
  return frame ? { frame, x: 0, y: 0, mirrorX } : null
}

function resolveDirectionalState(sprite: AnimatedSprite, baseName: string, facing: Facing, mirror?: MirrorMovements): ResolvedAnimation | null {
  const state = findDirectionalState(sprite, baseName, facing)
  if (state) return { name: state.name, mirrorX: false }

  if (facing === 'right' && mirror?.leftToRight) {
    const mirroredState = findDirectionalState(sprite, baseName, 'left')
    if (mirroredState) return { name: mirroredState.name, mirrorX: true }
  }

  if (facing === 'left' && mirror?.rightToLeft) {
    const mirroredState = findDirectionalState(sprite, baseName, 'right')
    if (mirroredState) return { name: mirroredState.name, mirrorX: true }
  }

  return null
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
