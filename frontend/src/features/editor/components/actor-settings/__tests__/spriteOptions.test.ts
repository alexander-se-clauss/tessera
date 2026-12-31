import { describe, expect, it } from 'vitest'
import { makeFrame, makeSprite, makeState } from '../../../__tests__/harness/spriteDialog'
import type { SpriteState } from '../../../model/sprite'
import { previewArea, selectableSprites, toSpriteOptions } from '../spriteOptions'

function source(srcW: number, srcH: number, frameW = 16, frameH = 16) {
  return { imageUrl: '', blockedColors: [], srcX: 0, srcY: 0, srcW, srcH, frameW, frameH }
}

it.each([
  [16, 16, { width: 144, height: 144, scale: 9 }],
  [16, 32, { width: 64, height: 128, scale: 4 }],
  [32, 32, { width: 128, height: 128, scale: 4 }],
  [48, 24, { width: 144, height: 72, scale: 3 }],
])('contains the complete frame of %ix%i px', (width, height, area) => {
  expect(previewArea([source(width, height)])).toEqual(area)
})

it('contains the base frame when the frame is smaller', () => {
  expect(previewArea([source(8, 8, 16, 24)])).toEqual({ width: 96, height: 144, scale: 6 })
})

it('scales very large frames down', () => {
  expect(previewArea([source(256, 128)])).toEqual({ width: 144, height: 72, scale: 144 / 256 })
})

it('has the default frame size without a sprite', () => {
  expect(previewArea([])).toEqual({ width: 144, height: 144, scale: 9 })
})

it('has one scale for all frames of an animation', () => {
  expect(previewArea([source(16, 16), source(16, 32)])).toEqual({ width: 64, height: 128, scale: 4 })
})

describe('TESS-475: the picture of a sprite', () => {
  const pictureOf = (states: SpriteState[]) => {
    const { srcX, srcY, mirrorX } = toSpriteOptions([makeSprite(30, 'Hero', states)])[0].previewFrame
    return `${srcX},${srcY}${mirrorX ? ' mirrored' : ''}`
  }

  it('faces the front, although another idle state is the first one', () => {
    expect(pictureOf([makeState('idle_up', [makeFrame(0, 0)]), makeState('idle_down', [makeFrame(16, 0)])])).toBe('16,0')
  })

  it('is mirrored like the game shows it', () => {
    expect(pictureOf([makeState('idle_down', [makeFrame(16, 0, { flipX: true })])])).toBe('16,0 mirrored')
  })

  it('falls back to walking, then to the first frame that exists', () => {
    expect(pictureOf([makeState('attack', [makeFrame(0, 0)]), makeState('walk_down', [makeFrame(32, 0)])])).toBe('32,0')
    expect(pictureOf([makeState('attack', []), makeState('hurt', [makeFrame(48, 0)])])).toBe('48,0')
    expect(pictureOf([])).toBe('0,0')
  })
})

it('TESS-528: offers one category, and the sprite that is used already', () => {
  const options = toSpriteOptions([makeSprite(1, 'Hero', []), makeSprite(2, 'Puff', [], { category: 'effect' }), makeSprite(3, 'Imp', [], { category: 'character' })])
  const ids = (...args: [category: 'character' | 'effect', currentId?: number]) => selectableSprites(options, ...args).map(({ id }) => id)
  expect([ids('character'), ids('effect'), ids('effect', 1), ids('character', 2)]).toEqual([[1, 3], [2], [1, 2], [1, 2, 3]])
})
