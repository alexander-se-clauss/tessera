import { describe, expect, it } from 'vitest'
import { HERO_ID, makeTileset } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { Tileset } from '../../../model/types'
import { readSpriteDraft } from '../spriteDefinition'

const STATES = [makeState('idle', [makeFrame(0, 0)])]
const ACTIONS = [{ id: 'swing', name: 'Swing', sequences: {} }]
const COMPLETE = { states: STATES, actions: ACTIONS, blockedColors: ['#ff00ff'], baseFrameWidth: 24, baseFrameHeight: 32 }
const INITIAL_STATES = [{ id: expect.any(String), name: 'idle', tag: 'idle', frames: [] }]

const sprite = (metadata: Tileset['metadata']) => makeTileset(HERO_ID, 'Hero', 0, {
  assetType: 'character', tileWidth: 12, tileHeight: 14, columns: 4, rows: 2, metadata,
})

describe('readSpriteDraft', () => {
  it('reads complete metadata', () => {
    expect(readSpriteDraft(sprite(COMPLETE))).toEqual({ ...COMPLETE, category: 'character' })
  })

  it.each([
    ['missing', undefined],
    ['empty', {}],
    ['without states', { states: [] }],
  ])('starts with an empty idle state and the tile size when the metadata is %s', (_, metadata) => {
    expect(readSpriteDraft(sprite(metadata))).toEqual({ category: 'character', states: INITIAL_STATES, actions: [], blockedColors: [], baseFrameWidth: 12, baseFrameHeight: 14 })
  })

  it('replaces wrong types and converts sizes to numbers', () => {
    expect(readSpriteDraft(sprite({ states: 'idle', actions: 'swing', blockedColors: ['#ff00ff', 1, null], baseFrameWidth: '24', baseFrameHeight: 'tall' })))
      .toEqual({ category: 'character', states: INITIAL_STATES, actions: [], blockedColors: ['#ff00ff'], baseFrameWidth: 24, baseFrameHeight: NaN })
    expect(readSpriteDraft(sprite({ blockedColors: '#ff00ff' })).blockedColors).toEqual([])
  })

  it('TESS-528: reads the category, and starts an empty effect with a state of its own', () => {
    expect(readSpriteDraft(sprite({ category: 'effect' }))).toMatchObject({ category: 'effect', states: [{ name: 'effect', tag: 'custom', frames: [] }] })
    expect(readSpriteDraft(sprite({ category: 'other' })).category).toBe('character')
  })
})
