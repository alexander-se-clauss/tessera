import { expect, it } from 'vitest'
import type { SpriteState } from '../../types/sprite'
import { draftContent, initialDraft, spriteDraftReducer as reduce, spriteRequest, imageProblem, validateStates } from '../spriteDraft'

const frame = { col: 0, row: 1, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 80 }
const idle = { id: 'a', name: 'idle', tag: 'idle' as const, frames: [frame] }
const walk = { ...idle, id: 'b', name: 'walk' }
const frameSize = { baseFrameWidth: 10, baseFrameHeight: 20 }
const validate = (states: SpriteState[], imageSize = { width: 100, height: 100 }) => validateStates(states, [], frameSize, imageSize)
const metadata = { states: [idle], baseFrameWidth: 10, baseFrameHeight: 20, blockedColors: ['#abcdef'] }
const loaded = reduce(initialDraft(), { type: 'load', draft: { ...metadata, category: 'character', actions: [] } })

it('preserves stored dimensions and resets to a fresh 16×16 idle state', () => {
  expect(loaded).toMatchObject({ ...metadata, activeStateId: 'a' })
  const reset = reduce(loaded, { type: 'reset', draft: initialDraft() })
  expect(reset).toMatchObject({ baseFrameWidth: 16, baseFrameHeight: 16, states: [{ name: 'idle', frames: [] }], blockedColors: [] })
  expect(reset.activeStateId).toBe(reset.states[0].id)
})

it('selects added states and drops deleted selections', () => {
  const added = reduce(loaded, { type: 'addStates', states: [walk] })
  expect(added.activeStateId).toBe('b')
  const selected = reduce(added, { type: 'selectState', id: 'a' })
  expect(selected.activeStateId).toBe('a')
  const indexed = reduce(selected, { type: 'selectFrame', id: 'a', index: 0 })
  expect(indexed.currentFrameIndexByState).toEqual({ a: 0 })
  expect(reduce(indexed, { type: 'deleteState', id: 'a' })).toMatchObject({
    activeStateId: 'b', states: [walk], currentFrameIndexByState: {},
  })
})

it('links a state, unlinks it into flipped copies, and names broken links', () => {
  const left = { ...walk, id: 'l', name: 'walk_left' }
  const right = { ...walk, id: 'r', name: 'walk_right', frames: [frame, frame] }
  const draft = { ...loaded, states: [idle, left, right], currentFrameIndexByState: { r: 1 } }
  const linked = reduce(draft, { type: 'linkState', id: 'r', sourceId: 'l' })
  expect(linked.states).toEqual([idle, left, { ...right, frames: [], mirrorOf: 'l' }])
  expect(linked.currentFrameIndexByState.r).toBe(0)
  expect(draftContent(linked)).not.toBe(draftContent(draft))
  expect(validate(linked.states).blocker).toBeNull()

  const unlinked = reduce(linked, { type: 'unlinkState', id: 'r' })
  expect(unlinked.states).toEqual([idle, left, { ...right, frames: [{ ...frame, flipX: true }] }])

  expect(validate(reduce(linked, { type: 'deleteState', id: 'l' }).states).blocker).toBe('walk_right: Mirrors a deleted direction')
  const empty = validate(reduce(linked, { type: 'removeFrame', id: 'l', index: 0 }).states)
  expect(empty.validationErrors.get('l')).toBe('No frames')
  expect(empty.validationErrors.get('r')).toBe('Mirrors walk_left, which has no frames')
})

it('tracks appended and removed frames', () => {
  const added = reduce(loaded, { type: 'addFrame', id: 'a', frame })
  expect(added.currentFrameIndexByState.a).toBe(1)
  const updated = reduce(added, { type: 'updateFrame', id: 'a', index: 1, updates: { duration: 120 } })
  const removed = reduce(updated, { type: 'removeFrame', id: 'a', index: 0 })
  expect(removed.states[0].frames).toEqual([{ ...frame, duration: 120 }])
  expect(removed.currentFrameIndexByState.a).toBe(0)
})

it.each([
  ['before the selected one', 2, 0, 1],
  ['after the selected one', 0, 2, 0],
  ['that is selected', 1, 1, 1],
  ['that is selected and the last one', 2, 2, 1],
])('keeps a sensible selection after removing a frame %s', (_name, selected, removed, nowSelected) => {
  const frames = [1, 2, 3].map((duration) => ({ ...frame, duration }))
  const draft = reduce({ ...loaded, states: [{ ...idle, frames }] }, { type: 'selectFrame', id: 'a', index: selected })
  const next = reduce(draft, { type: 'removeFrame', id: 'a', index: removed })
  expect(next.states[0].frames).toEqual(frames.filter((_, index) => index !== removed))
  expect(next.currentFrameIndexByState.a).toBe(nowSelected)
})

it('deduplicates and removes blocked colors', () => {
  const color = '#111111'
  const added = reduce(loaded, { type: 'addColor', color })
  expect(added.blockedColors).toEqual(['#abcdef', color])
  expect(reduce(added, { type: 'addColor', color })).toBe(added)
  expect(reduce(added, { type: 'removeColor', color })).toEqual(loaded)
})

it('checks image size, grid and filename limits before save', () => {
  const size = { width: 8192, height: 8192 }
  const draft = initialDraft()
  expect(imageProblem('x'.repeat(120), draft, size, 10_000_000)).toBeNull()
  expect(imageProblem('x'.repeat(121), draft, size, 0)).toContain('120 characters')
  expect(imageProblem('Hero', draft, size, 10_000_001)).toContain('7.5 MB')
  expect(imageProblem('Hero', draft, { ...size, width: 8208 }, 0)).toContain('512 columns')
  expect(imageProblem('Hero', draft, { ...size, height: 8208 }, 0)).toContain('512 rows')
})

it('requires populated unique states including idle, and names the first problem', () => {
  expect(validate([idle, walk]).blocker).toBeNull()
  expect(validate([walk]).blocker).toBe('A state named "idle" is required.')
  expect(validate([{ ...idle, frames: [] }, walk]).blocker).toBe('idle: No frames')
  expect(validate([idle, walk, { ...walk, id: 'c' }]).blocker).toBe('walk: Duplicate name')
  const result = validate([idle, { ...walk, name: 'idle', frames: [] }])
  expect(result.blocker).toBe('idle: Duplicate name, No frames')
  expect(result.validationErrors.get('b')).toBe('Duplicate name, No frames')
  const unnamed = validate([idle, { ...walk, name: ' ' }])
  expect(unnamed.validationErrors.get('b')).toBe('Name is empty')
  expect(unnamed.blocker).toBe('State without a name: Name is empty')
})

it('builds a character request with whole columns and at least one row', () => {
  expect(spriteRequest(loaded, 'Hero', 'image', { width: 29, height: 5 })).toEqual({
    name: 'Hero', imageUrl: 'image', assetType: 'character', tileWidth: 10, tileHeight: 20,
    margin: 0, spacing: 0, columns: 2, rows: 1, metadata: { ...metadata, kind: 'sprite' },
  })
})

it.each([
  ['at the right border', { pixelX: 40, pixelY: 0 }, 'Frame 2 is outside the image'],
  ['below the image', { pixelX: 0, pixelY: 30 }, 'Frame 2 is outside the image'],
  ['moved out by its offset', { pixelX: 39, pixelY: 0, offsetX: 1 }, 'Frame 2 is outside the image'],
  ['moved out to the left', { pixelX: 0, pixelY: 0, offsetX: -10 }, 'Frame 2 is outside the image'],
  ['moved in by its offset', { pixelX: 40, pixelY: 0, offsetX: -1 }, undefined],
  ['partly visible on the right', { pixelX: 39, pixelY: 29 }, undefined],
  ['partly visible on the left', { pixelX: 0, pixelY: 0, offsetX: -9 }, undefined],
])('checks whether a frame lies on the image: %s', (_name, position, message) => {
  const placed = { ...frame, row: 0, pixelW: 10, pixelH: 20, ...position }
  const result = validate([{ ...idle, frames: [{ ...frame, row: 0 }, placed] }], { width: 40, height: 30 })
  expect(result.validationErrors.get('a')).toBe(message)
  expect(result.blocker).toBe(message ? `idle: ${message}` : null)
})

it('names all frames outside the image', () => {
  const outside = { ...frame, row: 9 }
  expect(validate([{ ...idle, frames: [outside, { ...frame, row: 0 }, outside] }], { width: 40, height: 30 }).validationErrors.get('a'))
    .toBe('Frames 1, 3 are outside the image')
})

it('keeps the actions of a sprite', () => {
  const actions = [{ id: 'swing', name: 'Swing', sequences: { right: { steps: [{ id: 's1', duration: 90, body: null, held: null }] }, left: { mirrorOf: 'right' as const } } }]
  const draft = reduce(initialDraft(), { type: 'load', draft: { ...metadata, category: 'character', actions } })
  expect(spriteRequest(draft, 'Hero', 'image', { width: 29, height: 5 }).metadata).toEqual({ ...metadata, actions, kind: 'sprite' })
})

it('TESS-525: an unlinked state keeps its parts within the limits', () => {
  const part = { spriteId: 7, frame: { ...frame, spanX: 3 }, offsetX: 512, offsetY: 0, order: 'front' as const }
  const left = { ...walk, id: 'l', name: 'walk_left', frames: [{ ...frame, parts: [part] }] }
  const unlinked = reduce({ ...loaded, states: [idle, left, { ...walk, id: 'r', name: 'walk_right', frames: [], mirrorOf: 'l' }] }, { type: 'unlinkState', id: 'r' })
  expect(unlinked.states[2].frames[0].parts).toEqual([{ ...part, offsetX: -512, flip: true }])
})

it('TESS-528: a sprite without frames gets the first state of its category', () => {
  const effect = reduce(initialDraft(), { type: 'setCategory', category: 'effect' })
  expect(effect).toMatchObject({ category: 'effect', states: [{ name: 'effect', tag: 'custom' }], activeStateId: effect.states[0].id })
  expect(reduce(effect, { type: 'setCategory', category: 'character' })).toMatchObject({ category: 'character', states: [{ name: 'idle', tag: 'idle' }] })
})

it('TESS-528: another category keeps everything that was drawn', () => {
  const actions = [{ id: 'swing', name: 'Swing', sequences: {} }]
  const effect = reduce({ ...loaded, actions }, { type: 'setCategory', category: 'effect' })
  expect(effect).toEqual({ ...loaded, actions, category: 'effect' })
  expect(draftContent(effect)).not.toBe(draftContent({ ...loaded, actions }))
  expect(spriteRequest(effect, 'Puff', 'image', { width: 29, height: 5 }).metadata).toEqual({ ...metadata, actions, kind: 'sprite', category: 'effect' })
})

it('TESS-528: only characters need an idle state', () => {
  const blocker = (states: SpriteState[], category: 'character' | 'effect') => validateStates(states, [], frameSize, { width: 100, height: 100 }, category).blocker
  expect(blocker([walk], 'effect')).toBeNull()
  expect(blocker([walk], 'character')).toBe('A state named "idle" is required.')
  expect(blocker([], 'effect')).toBe('Add a state first.')
})
