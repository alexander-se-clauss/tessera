import type { TilesetRequest } from '../../tilesets'
import type { SpriteAction } from '../../model/spriteActions'
import { getSpriteFrameSourceRect, type SpriteFrame, type SpriteState } from '../types/sprite'
import { actionContent, actionError } from './actionDraft'
import { makeInitialStates, type SpriteDraft } from '../utils/spriteDefinition'

type Fields = { spriteName: string; baseFrameWidth: number; baseFrameHeight: number }
type Draft = SpriteDraft & Fields & {
  activeStateId: string
  /** The action that is edited instead of the active state. */
  activeActionId: string | null
  currentFrameIndexByState: Record<string, number>
  frameIndexSnapshot: Record<string, number>
}

export function initialDraft(): Draft {
  const states = makeInitialStates()
  return {
    spriteName: '', baseFrameWidth: 16, baseFrameHeight: 16, blockedColors: [], actions: [],
    states, activeStateId: states[0].id, activeActionId: null, currentFrameIndexByState: {}, frameIndexSnapshot: {},
  }
}

/** What the user can change, for comparing two drafts. New states get random IDs, so IDs do not count. */
export function draftContent({ spriteName, baseFrameWidth, baseFrameHeight, blockedColors, states, actions }: SpriteDraft & Fields) {
  return JSON.stringify([
    spriteName, baseFrameWidth, baseFrameHeight, blockedColors,
    states.map(({ name, tag, frames }) => [name, tag, frames]),
    actions.map(actionContent),
  ])
}

type Action =
  | { type: 'reset'; draft: Draft }
  | { type: 'load'; name: string; draft: SpriteDraft }
  | { type: 'change'; fields: Partial<Fields> }
  | { type: 'addStates'; states: SpriteState[] }
  | { type: 'selectState' | 'deleteState'; id: string }
  | { type: 'selectFrame' | 'removeFrame'; id: string; index: number }
  | { type: 'addAction' | 'updateAction'; action: SpriteAction }
  | { type: 'selectAction' | 'deleteAction'; id: string }
  | { type: 'addFrame'; id: string; frame: SpriteFrame }
  | { type: 'updateFrame'; id: string; index: number; updates: Partial<SpriteFrame> }
  | { type: 'snapshot' }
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
        ...action.draft, spriteName: action.name, activeStateId: action.draft.states[0]?.id ?? '', activeActionId: null,
        currentFrameIndexByState: {}, frameIndexSnapshot: {},
      }
    case 'change': return { ...draft, ...action.fields }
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
    case 'snapshot': return { ...draft, frameIndexSnapshot: { ...indices } }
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

export function spriteGrid({ baseFrameWidth, baseFrameHeight }: Fields, size: ImageSize) {
  return {
    columns: Math.max(1, Math.floor(size.width / baseFrameWidth)),
    rows: Math.max(1, Math.floor(size.height / baseFrameHeight)),
  }
}

/** The same limits as `TilesetRequest` in the backend. */
const limits = { name: 120, frameSize: 256, gridSize: 512, imageCharacters: 10_000_000 }

export type UploadProblems = Partial<Record<keyof Fields | 'image', string>>

/** Values the server would reject, with a message for the field. */
export function uploadProblems(fields: Fields, imageSize: ImageSize, imageCharacters: number): UploadProblems {
  const { columns, rows } = spriteGrid(fields, imageSize)
  const problems: UploadProblems = {}
  if (fields.spriteName.length > limits.name) {
    problems.spriteName = `At most ${limits.name} characters, now ${fields.spriteName.length}.`
  }
  if (fields.baseFrameWidth > limits.frameSize) problems.baseFrameWidth = `At most ${limits.frameSize} px.`
  else if (columns > limits.gridSize) problems.baseFrameWidth = `At most ${limits.gridSize} columns, now ${columns}. Use wider frames.`
  if (fields.baseFrameHeight > limits.frameSize) problems.baseFrameHeight = `At most ${limits.frameSize} px.`
  else if (rows > limits.gridSize) problems.baseFrameHeight = `At most ${limits.gridSize} rows, now ${rows}. Use higher frames.`
  if (imageCharacters > limits.imageCharacters) problems.image = 'The image is too large. At most 7.5 MB are allowed.'
  return problems
}

/** Why the upload step is not complete, or null if it is. */
export function uploadBlocker({ spriteName }: Fields, hasImage: boolean, problems: UploadProblems) {
  if (Object.keys(problems).length > 0) return 'Correct the marked values.'
  if (!spriteName.trim()) return 'Enter a sprite name.'
  return hasImage ? null : 'Choose a PNG.'
}

/** Numbers of the frames that show nothing, because no part of them lies on the image. */
function framesOutside(frames: SpriteFrame[], { baseFrameWidth, baseFrameHeight }: Omit<Fields, 'spriteName'>, size: ImageSize) {
  return frames.flatMap((frame, index) => {
    const { x, y, width, height } = getSpriteFrameSourceRect(frame, baseFrameWidth, baseFrameHeight)
    return x >= size.width || y >= size.height || x + width <= 0 || y + height <= 0 ? [index + 1] : []
  })
}

/** Problems of each state and action by its ID, and the first reason why the states step is not complete. */
export function validateStates(states: SpriteState[], actions: SpriteAction[], frameSize: Omit<Fields, 'spriteName'>, imageSize: ImageSize) {
  const validationErrors = new Map<string, string>()
  const names = new Set<string>()
  for (const state of states) {
    if (!state.name.trim()) { validationErrors.set(state.id, 'Name is empty'); continue }
    const errors: string[] = []
    if (names.has(state.name)) errors.push('Duplicate name')
    names.add(state.name)
    if (state.frames.length === 0) errors.push('No frames')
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
  if (!names.has('idle')) blocker = 'A state named "idle" is required.'
  else if (invalid) blocker = `${invalid.name.trim() || 'State without a name'}: ${validationErrors.get(invalid.id)}`

  const invalidAction = actions.find((action) => validationErrors.has(action.id))
  if (!blocker && invalidAction) blocker = `${invalidAction.name.trim() || 'Action without a name'}: ${validationErrors.get(invalidAction.id)}`

  return { validationErrors, blocker }
}

export function spriteRequest(draft: Draft, imageUrl: string, size: ImageSize): TilesetRequest {
  const { spriteName, baseFrameWidth, baseFrameHeight, states, actions, blockedColors } = draft
  const { columns, rows } = spriteGrid(draft, size)
  return {
    name: spriteName,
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
      states,
      ...(actions.length > 0 && { actions }),
      blockedColors,
      baseFrameWidth,
      baseFrameHeight,
    },
  }
}
