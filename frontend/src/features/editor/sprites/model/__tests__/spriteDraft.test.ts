import { expect, it } from 'vitest'
import { canUpload, initialDraft, spriteDraftReducer as reduce, spriteRequest, validateStates } from '../spriteDraft'

const frame = { col: 0, row: 1, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 80 }
const idle = { id: 'a', name: 'idle', tag: 'idle' as const, frames: [frame] }
const walk = { ...idle, id: 'b', name: 'walk' }
const metadata = { states: [idle], baseFrameWidth: 10, baseFrameHeight: 20, blockedColors: ['#abcdef'] }
const loaded = reduce(initialDraft(), { type: 'load', draft: metadata, name: 'Hero' })

it('loads editing fields, updates dimensions and resets to a fresh idle state', () => {
  expect(loaded).toMatchObject({ ...metadata, activeStateId: 'a', spriteName: 'Hero' })
  const changed = reduce(loaded, { type: 'change', fields: { baseFrameWidth: 32, spriteName: 'New' } })
  expect(changed).toMatchObject({ baseFrameWidth: 32, spriteName: 'New', baseFrameHeight: 20 })
  const reset = reduce(changed, { type: 'reset', draft: initialDraft() })
  expect(reset).toMatchObject({ spriteName: '', states: [{ name: 'idle', frames: [] }], blockedColors: [] })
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

it('tracks appended and removed frames independently of the confirmation snapshot', () => {
  const added = reduce(loaded, { type: 'addFrame', id: 'a', frame })
  expect(added.currentFrameIndexByState.a).toBe(1)
  const updated = reduce(added, { type: 'updateFrame', id: 'a', index: 1, updates: { duration: 120 } })
  const snapshot = reduce(updated, { type: 'snapshot' })
  const removed = reduce(snapshot, { type: 'removeFrame', id: 'a', index: 0 })
  expect(removed.states[0].frames).toEqual([{ ...frame, duration: 120 }])
  expect(removed.currentFrameIndexByState.a).toBe(0)
  expect(removed.frameIndexSnapshot.a).toBe(1)
})

it('deduplicates and removes blocked colors', () => {
  const color = '#111111'
  const added = reduce(loaded, { type: 'addColor', color })
  expect(added.blockedColors).toEqual(['#abcdef', color])
  expect(reduce(added, { type: 'addColor', color })).toBe(added)
  expect(reduce(added, { type: 'removeColor', color })).toEqual(loaded)
})

it('requires an image, name, positive dimensions and populated unique states including idle', () => {
  expect(canUpload(loaded, true)).toBe(true)
  expect(canUpload(loaded, false)).toBe(false)
  expect(canUpload({ ...loaded, spriteName: ' ' }, true)).toBe(false)
  expect(canUpload({ ...loaded, baseFrameHeight: 0 }, true)).toBe(false)
  expect(validateStates([idle, walk]).canAdvanceStep2).toBe(true)
  expect(validateStates([walk]).canAdvanceStep2).toBe(false)
  const result = validateStates([idle, { ...walk, name: 'idle', frames: [] }])
  expect(result.canAdvanceStep2).toBe(false)
  expect(result.validationErrors.get('b')).toBe('Duplicate name No frames')
  expect(validateStates([{ ...idle, name: ' ' }]).validationErrors.get('a')).toBe('Name is empty')
})

it('builds a character request with whole columns and at least one row', () => {
  expect(spriteRequest(loaded, 'image', { width: 29, height: 5 })).toEqual({
    name: 'Hero', imageUrl: 'image', assetType: 'character', tileWidth: 10, tileHeight: 20,
    margin: 0, spacing: 0, columns: 2, rows: 1, metadata: { ...metadata, kind: 'sprite' },
  })
})
