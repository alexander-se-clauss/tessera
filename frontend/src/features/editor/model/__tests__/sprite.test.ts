import { describe, expect, it } from 'vitest'
import { HERO_ID, makeTileset, PROJECT_ID } from '../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../__tests__/harness/spriteDialog'
import type { Tileset } from '../types'
import { tilesetToSpriteDefinition } from '../sprite'

const STATES = [makeState('idle', [makeFrame(0, 0)])]
const COMPLETE = { states: STATES, blockedColors: ['#ff00ff'], baseFrameWidth: 24, baseFrameHeight: 32 }

const sprite = (metadata: Tileset['metadata']) => makeTileset(HERO_ID, 'Hero', 0, {
  assetType: 'character', tileWidth: 12, tileHeight: 14, columns: 4, rows: 2, metadata,
})

describe('tilesetToSpriteDefinition', () => {
  it('reads complete metadata', () => {
    const tileset = sprite(COMPLETE)
    expect(tilesetToSpriteDefinition(tileset)).toEqual({
      ...COMPLETE,
      actions: [],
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
