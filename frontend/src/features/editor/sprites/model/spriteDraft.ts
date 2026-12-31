import type { TilesetRequest } from '../../tilesets'
import type { SpriteAction } from '../../model/spriteActions'
import { mirrorSource, shownFrames } from '../../model/stateMirror'
import { getSpriteFrameSourceRect, type SpriteCategory, type SpriteFrame, type SpriteState } from '../types/sprite'
import { actionContent, actionError, limitOffset } from './actionDraft'
import { makeInitialStates, type SpriteDraft } from '../utils/spriteDefinition'

type FrameSize = { baseFrameWidth: number; baseFrameHeight: number }
type Draft = SpriteDraft & {
  activeStateId: string
  /** The action that is edited instead of the active state. */
  activeActionId: string | null
  currentFrameIndexByState: Record<string, number>
}

export function initialDraft(): Draft {
  const states = makeInitialStates()
  return {
    category: 'character', baseFrameWidth: 16, baseFrameHeight: 16, blockedColors: [], actions: [],
    states, activeStateId: states[0].id, activeActionId: null, currentFrameIndexByState: {},
  }
}

/** What the user can change, for comparing two drafts. New states get random IDs, so IDs do not count. */
export function draftContent({ category, baseFrameWidth, baseFrameHeight, blockedColors, states, actions }: SpriteDraft) {
  return JSON.stringify([
    category, baseFrameWidth, baseFrameHeight, blockedColors,
    states.map(({ name, tag, frames, mirrorOf }) => [name, tag, frames, mirrorOf && (states.find(({ id }) => id === mirrorOf)?.name ?? 'deleted')]),
    actions.map(actionContent),
  ])
}

type Action =
  | { type: 'reset'; draft: Draft }
  | { type: 'load'; draft: SpriteDraft }
  | { type: 'setCategory'; category: SpriteCategory }
  | { type: 'renameState'; id: string; name: string }
  | { type: 'addStates'; states: SpriteState[] }
  | { type: 'selectState' | 'deleteState'; id: string }
  | { type: 'linkState'; id: string; sourceId: string }
  | { type: 'unlinkState'; id: string }
  | { type: 'selectFrame' | 'removeFrame'; id: string; index: number }
  | { type: 'addAction' | 'updateAction'; action: SpriteAction }
  | { type: 'selectAction' | 'deleteAction'; id: string }
  | { type: 'addFrame'; id: string; frame: SpriteFrame }
  | { type: 'updateFrame'; id: string; index: number; updates: Partial<SpriteFrame> }
  | { type: 'addColor' | 'removeColor'; color: string }

export function spriteDraftReducer(draft: Draft, action: Action): Draft {
  const { states, activeStateId, actions, activeActionId, blockedColors, currentFrameIndexByState: indices } = draft
  function editFrames(id: string, change: (frames: SpriteFrame[]) => SpriteFrame[]) {
    return states.map(s => s.id === id ? { ...s, frames: change(s.frames) } : s)
  }

  switch (action.type) {
    case 'reset': return action.draft
    case 'load':
      return {
        ...action.draft, activeStateId: action.draft.states[0]?.id ?? '', activeActionId: null,
        currentFrameIndexByState: {},
      }
    // Everything that was drawn stays. Only a sprite without any frames starts with the usual state of its category.
    case 'setCategory': {
      if (action.category === draft.category) return draft
      const isUntouched = states.length === 1 && states[0].frames.length === 0 && actions.length === 0
        && states[0].name === makeInitialStates(draft.category)[0].name
      const initial = isUntouched ? makeInitialStates(action.category) : null
      return { ...draft, category: action.category, ...(initial && { states: initial, activeStateId: initial[0].id, currentFrameIndexByState: {} }) }
    }
    case 'renameState':
      return { ...draft, states: states.map(state => state.id === action.id ? { ...state, name: action.name } : state) }
    case 'addStates':
      return { ...draft, states: [...states, ...action.states], activeStateId: action.states[0]?.id ?? activeStateId, activeActionId: null }
    case 'selectState': return { ...draft, activeStateId: action.id, activeActionId: null }
    case 'deleteState': {
      const remaining = states.filter(s => s.id !== action.id)
      const next = { ...indices }
      delete next[action.id]
      return {
        ...draft, states: remaining, currentFrameIndexByState: next,
        activeStateId: activeStateId === action.id ? remaining[0]?.id ?? '' : activeStateId,
      }
    }
    case 'linkState':
      return {
        ...draft, currentFrameIndexByState: { ...indices, [action.id]: 0 },
        states: states.map(s => s.id === action.id ? { ...s, frames: [], mirrorOf: action.sourceId } : s),
      }
    // The copies look the same, and later changes of the other side do not reach them.
    case 'unlinkState':
      return {
        ...draft, states: states.map(({ mirrorOf, ...s }) => {
          if (mirrorOf === undefined) return s
          return s.id === action.id ? { ...s, frames: shownFrames(states, { ...s, mirrorOf }, { width: draft.baseFrameWidth, height: draft.baseFrameHeight }).map(limitPlaces) } : { ...s, mirrorOf }
        }),
      }
    case 'addAction': return { ...draft, actions: [...actions, action.action], activeActionId: action.action.id }
    case 'updateAction':
      return { ...draft, actions: actions.map(a => a.id === action.action.id ? action.action : a) }
    case 'selectAction': return { ...draft, activeActionId: action.id }
    case 'deleteAction':
      return {
        ...draft, actions: actions.filter(a => a.id !== action.id),
        activeActionId: activeActionId === action.id ? null : activeActionId,
      }
    case 'selectFrame':
      return indices[action.id] === action.index ? draft
        : { ...draft, currentFrameIndexByState: { ...indices, [action.id]: action.index } }
    case 'addFrame': {
      const { id, frame } = action
      const index = states.find(s => s.id === id)?.frames.length ?? 0
      return {
        ...draft,
        states: editFrames(id, frames => [...frames, { ...frame, offsetX: frame.offsetX ?? 0, offsetY: frame.offsetY ?? 0 }]),
        currentFrameIndexByState: { ...indices, [id]: index },
      }
    }
    case 'removeFrame': {
      const { id, index } = action
      const count = states.find(s => s.id === id)?.frames.length ?? 0
      const current = indices[id] ?? 0
      const next = count <= 1 ? 0 : index < current ? current - 1 : Math.min(current, count - 2)
      return {
        ...draft, states: editFrames(id, frames => frames.filter((_, i) => i !== index)),
        currentFrameIndexByState: { ...indices, [id]: next },
      }
    }
    case 'updateFrame':
      return {
        ...draft,
        states: editFrames(action.id, frames => frames.map((f, i) => i === action.index ? { ...f, ...action.updates } : f)),
      }
    case 'addColor':
      return blockedColors.includes(action.color) ? draft : { ...draft, blockedColors: [...blockedColors, action.color] }
    case 'removeColor':
      return { ...draft, blockedColors: blockedColors.filter(c => c !== action.color) }
  }
}

type ImageSize = { width: number; height: number }

function spriteGrid({ baseFrameWidth, baseFrameHeight }: FrameSize, size: ImageSize) {
  return {
    columns: Math.max(1, Math.floor(size.width / baseFrameWidth)),
    rows: Math.max(1, Math.floor(size.height / baseFrameHeight)),
  }
}

/** The same limits as `TilesetRequest` in the backend. */
export function imageProblem(name: string, frameSize: FrameSize, size: ImageSize, characters: number) {
  if (!name || name.length > 120) return 'Enter a sprite name of 1 to 120 characters.'
  if (characters > 10_000_000) return 'The image is too large. At most 7.5 MB are allowed.'
  const { columns, rows } = spriteGrid(frameSize, size)
  if (columns > 512 || rows > 512) return 'Choose a sheet with at most 512 columns and 512 rows.'
  return null
}

/** The reflection of a large picture can be farther away than the limit. */
function limitPlaces(frame: SpriteFrame): SpriteFrame {
  return {
    ...frame,
    ...(frame.placeX !== undefined && { placeX: limitOffset(frame.placeX) }), ...(frame.placeY !== undefined && { placeY: limitOffset(frame.placeY) }),
    ...(frame.parts && { parts: frame.parts.map((part) => ({ ...part, offsetX: limitOffset(part.offsetX), offsetY: limitOffset(part.offsetY) })) }),
  }
}

/** Numbers of the frames that show nothing, or have a picture of this sheet that shows nothing, because it is not on the image. */
function framesOutside(frames: SpriteFrame[], { baseFrameWidth, baseFrameHeight }: FrameSize, size: ImageSize) {
  const isOutside = (frame: SpriteFrame) => {
    const { x, y, width, height } = getSpriteFrameSourceRect(frame, baseFrameWidth, baseFrameHeight)
    return x >= size.width || y >= size.height || x + width <= 0 || y + height <= 0
  }
  return frames.flatMap((frame, index) => (
    [frame, ...(frame.parts ?? []).filter(({ spriteId }) => spriteId === null).map((part) => part.frame)].some(isOutside) ? [index + 1] : []
  ))
}

export function stateNameError(name: string, otherNames: Set<string>) {
  if (!name.trim()) return 'Name is empty'
  return otherNames.has(name) ? 'Duplicate name' : null
}

/** Problems of each state and action by its ID, and the first reason why saving is blocked. */
export function validateStates(states: SpriteState[], actions: SpriteAction[], frameSize: FrameSize, imageSize: ImageSize, category: SpriteCategory = 'character') {
  const validationErrors = new Map<string, string>()
  const names = new Set<string>()
  for (const state of states) {
    const error = stateNameError(state.name, names)
    if (error && !state.name.trim()) { validationErrors.set(state.id, error); continue }
    const errors: string[] = error ? [error] : []
    names.add(state.name)
    if (state.mirrorOf !== undefined) {
      const source = states.find(({ id }) => id === state.mirrorOf)
      if (!source) errors.push('Mirrors a deleted direction')
      else if (!mirrorSource(states, state)) errors.push(`Mirrors ${source.name}, which has no frames`)
    } else if (state.frames.length === 0) errors.push('No frames')
    const outside = framesOutside(state.frames, frameSize, imageSize)
    if (outside.length === 1) errors.push(`Frame ${outside[0]} is outside the image`)
    if (outside.length > 1) errors.push(`Frames ${outside.join(', ')} are outside the image`)
    if (errors.length > 0) validationErrors.set(state.id, errors.join(', '))
  }
  for (const action of actions) {
    const error = actionError(action)
    if (error) validationErrors.set(action.id, error)
  }
  const invalid = states.find((state) => validationErrors.has(state.id))
  let blocker: string | null = null
  if (states.length === 0) blocker = 'Add a state first.'
  else if (category === 'character' && !names.has('idle')) blocker = 'A state named "idle" is required.'
  else if (invalid) blocker = `${invalid.name.trim() || 'State without a name'}: ${validationErrors.get(invalid.id)}`

  const invalidAction = actions.find((action) => validationErrors.has(action.id))
  if (!blocker && invalidAction) blocker = `${invalidAction.name.trim() || 'Action without a name'}: ${validationErrors.get(invalidAction.id)}`

  return { validationErrors, blocker }
}

export function spriteRequest(draft: Draft, name: string, imageUrl: string, size: ImageSize): TilesetRequest {
  const { category, baseFrameWidth, baseFrameHeight, states, actions, blockedColors } = draft
  const { columns, rows } = spriteGrid(draft, size)
  return {
    name,
    imageUrl,
    assetType: 'character',
    tileWidth: baseFrameWidth,
    tileHeight: baseFrameHeight,
    columns,
    rows,
    margin: 0,
    spacing: 0,
    metadata: {
      kind: 'sprite',
      ...(category === 'effect' && { category }),
      states,
      ...(actions.length > 0 && { actions }),
      blockedColors,
      baseFrameWidth,
      baseFrameHeight,
    },
  }
}
