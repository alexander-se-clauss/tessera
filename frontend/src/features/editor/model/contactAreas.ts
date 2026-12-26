import type { Rect } from './itemActions'
import { type Facing, mirrorSpan, type Size, type SpriteAction, type SpriteActionStep } from './spriteActions'

/** The active areas by the ID of the step, as authored for the facing that owns the step. */
export type ContactAreas = Record<string, Rect>

/** The same limit as in `EquipmentValidation` of the backend. */
export const MAX_AREA_PIXELS = 512

/** Null removes the area, so that the step hits nothing. */
export function setContactArea(areas: ContactAreas, stepId: string, area: Rect | null): ContactAreas {
  const next = { ...areas }
  if (area) next[stepId] = limitArea(area)
  else delete next[stepId]
  return next
}

const limit = (value: number, min: number) => Math.max(min, Math.min(MAX_AREA_PIXELS, Math.round(value)))

function limitArea({ x, y, width, height }: Rect): Rect {
  return { x: limit(x, -MAX_AREA_PIXELS), y: limit(y, -MAX_AREA_PIXELS), width: limit(width, 1), height: limit(height, 1) }
}

/** As large as the actor, directly in front of it. */
export function defaultContactArea(facing: Facing, { width, height }: Size): Rect {
  const x = { up: 0, down: 0, left: -width, right: width }[facing]
  const y = { up: -height, down: height, left: 0, right: 0 }[facing]
  return { x, y, width, height }
}

/** Gives the area of a deleted step to another one. */
export function moveContactArea(areas: ContactAreas, fromStepId: string, toStepId: string): ContactAreas {
  const { [fromStepId]: area, ...others } = areas
  return area ? { ...others, [toStepId]: area } : areas
}

/**
 * Areas for a side whose own steps have none, mirrored from the opposite side, step by step. This is the state after a
 * link was replaced by own steps. Null if the sides do not match.
 */
export function mirroredContactAreas(areas: ContactAreas, action: SpriteAction, facing: Facing, baseFrame: Size): ContactAreas | null {
  if (facing !== 'left' && facing !== 'right') return null
  const own = stepsOf(action, facing)
  const opposite = stepsOf(action, facing === 'left' ? 'right' : 'left')
  if (own.length !== opposite.length || own.some(({ id }) => Object.hasOwn(areas, id))) return null
  const entries = opposite.flatMap(({ id }, index) => {
    if (!Object.hasOwn(areas, id)) return []
    const area = areas[id]
    return [[own[index].id, { ...area, x: mirrorSpan(area.x, area.width, baseFrame.width) }] as const]
  })
  return entries.length > 0 ? Object.fromEntries(entries) : null
}

function stepsOf({ sequences }: SpriteAction, facing: Facing): SpriteActionStep[] {
  const sequence = sequences[facing]
  return sequence && 'steps' in sequence ? sequence.steps : []
}
