import { describe, expect, it } from 'vitest'
import type { SpriteState } from '../sprite'
import type { Facing } from '../spriteActions'
import { pushAnimation, stillWalkAnimation } from '../spriteAnimation'

const DIRECTIONS: Facing[] = ['up', 'down', 'left', 'right']
const frame = { col: 0, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100 }
const state = (name: string, changes: Partial<SpriteState> = {}): SpriteState => ({ id: name, name, tag: 'custom', frames: [frame], ...changes })
const OTHERS = [state('idle'), ...DIRECTIONS.map((direction) => state(`walk_${direction}`))]

describe.each([['push', pushAnimation, undefined], ['walk', stillWalkAnimation, true]] as const)('finding the %s state', (base, find, isStill) => {
  const others = OTHERS.filter(({ name }) => !name.startsWith(base))
  const found = (name: string, mirrorX = false) => ({ name, mirrorX, ...(isStill && { isStill }) })

  it.each(DIRECTIONS)('of the direction: %s', (facing) => {
    const states = [...others, ...DIRECTIONS.map((direction) => state(`${base}_${direction}`))]
    expect(find({ states }, facing)).toEqual(found(`${base}_${facing}`))
  })

  it.each([['left', 'right'], ['right', 'left']] as const)('that mirrors the other side: %s', (facing, source) => {
    const states = [...others, state(`${base}_${source}`), state(`${base}_${facing}`, { frames: [], mirrorOf: `${base}_${source}` })]
    expect(find({ states }, facing)).toEqual(found(`${base}_${source}`, true))
  })

  it('returns nothing when it is missing, has no frames or has a broken link', () => {
    expect(find({ states: others }, 'left')).toBeNull()
    expect(find({ states: [...others, state(`${base}_right`)] }, 'left')).toBeNull()
    expect(find({ states: [...others, state(`${base}_left`, { frames: [] })] }, 'left')).toBeNull()
    expect(find({ states: [...others, state(`${base}_left`, { frames: [], mirrorOf: 'deleted' })] }, 'left')).toBeNull()
  })
})
