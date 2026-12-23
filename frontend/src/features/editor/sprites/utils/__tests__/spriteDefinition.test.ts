import { describe, expect, it } from 'vitest'
import { HERO_ID, makeTileset, PROJECT_ID } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { Tileset } from '../../../model/types'
import { readSpriteDraft, tilesetToSpriteDefinition } from '../spriteDefinition'

const STATES = [makeState('idle', [makeFrame(0, 0)])]
const COMPLETE = { states: STATES, blockedColors: ['#ff00ff'], baseFrameWidth: 24, baseFrameHeight: 32 }
const INITIAL_STATES = [{ id: expect.any(String), name: 'idle', tag: 'idle', frames: [] }]

const sprite = (metadata: Tileset['metadata']) => makeTileset(HERO_ID, 'Hero', 0, {
  assetType: 'character', tileWidth: 12, tileHeight: 14, columns: 4, rows: 2, metadata,
})

describe('tilesetToSpriteDefinition', () => {
  it('reads complete metadata', () => {
    const tileset = sprite(COMPLETE)
    expect(tilesetToSpriteDefinition(tileset)).toEqual({
      ...COMPLETE,
      id: String(HERO_ID),
      projectId: String(PROJECT_ID),
      name: 'Hero',
      imageUrl: tileset.imageUrl,
      columns: 4,
      rows: 2,
      createdAt: tileset.createdAt,
      updatedAt: tileset.updatedAt,
    })
  })

  it('uses the tile size and no states for empty metadata', () => {
    expect(tilesetToSpriteDefinition(sprite({}))).toMatchObject({ states: [], blockedColors: [], baseFrameWidth: 12, baseFrameHeight: 14 })
  })

  it('fails without metadata', () => {
    expect(() => tilesetToSpriteDefinition(sprite(undefined))).toThrow(TypeError)
  })

  it('does not check types', () => {
    const wrong = { states: 'idle', blockedColors: [1], baseFrameWidth: '24', baseFrameHeight: false }
    expect(tilesetToSpriteDefinition(sprite(wrong))).toMatchObject(wrong)
  })
})

describe('readSpriteDraft', () => {
  it('reads complete metadata', () => {
    expect(readSpriteDraft(sprite(COMPLETE))).toEqual(COMPLETE)
  })

  it.each([
    ['missing', undefined],
    ['empty', {}],
    ['without states', { states: [] }],
  ])('starts with an empty idle state and the tile size when the metadata is %s', (_, metadata) => {
    expect(readSpriteDraft(sprite(metadata))).toEqual({ states: INITIAL_STATES, blockedColors: [], baseFrameWidth: 12, baseFrameHeight: 14 })
  })

  it('replaces wrong types and converts sizes to numbers', () => {
    expect(readSpriteDraft(sprite({ states: 'idle', blockedColors: ['#ff00ff', 1, null], baseFrameWidth: '24', baseFrameHeight: 'tall' })))
      .toEqual({ states: INITIAL_STATES, blockedColors: ['#ff00ff'], baseFrameWidth: 24, baseFrameHeight: NaN })
    expect(readSpriteDraft(sprite({ blockedColors: '#ff00ff' })).blockedColors).toEqual([])
  })
})
