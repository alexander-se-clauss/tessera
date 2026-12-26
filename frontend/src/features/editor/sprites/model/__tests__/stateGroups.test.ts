import { describe, expect, it } from 'vitest'
import { FACINGS } from '../../../model/spriteActions'
import type { SpriteState } from '../../types/sprite'
import { linkableState, stateGroups } from '../stateGroups'

const frame = { col: 0, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100 }
const drawn = (name: string): SpriteState => ({ id: name, name, tag: 'custom', frames: [frame] })
const empty = (name: string): SpriteState => ({ ...drawn(name), frames: [] })
const link = (name: string, mirrorOf: string): SpriteState => ({ ...empty(name), mirrorOf })

/** The directions of the state "walk" that offer a mirror. */
const offered = (...states: SpriteState[]) => {
  const group = stateGroups(states).find(({ name }) => name === 'walk')!
  return FACINGS.filter((facing) => linkableState(group, facing))
}

describe('TESS-417: linkableState', () => {
  it.each([['left', 'right'], ['right', 'left'], ['up', 'down'], ['down', 'up']] as const)('offers "%s" to mirror "%s" while that has frames', (facing, source) => {
    const [side, other] = [`walk_${facing}`, `walk_${source}`]
    expect(offered(drawn(other), empty(side))).toEqual([facing])
    expect(offered(empty(other), empty(side))).toEqual([])
    expect(offered(drawn(other), drawn(side)).toSorted()).toEqual([facing, source].toSorted())
    expect(offered(drawn(other), link(side, other))).toEqual([])
    expect(offered(drawn(`idle_${source}`), empty(side))).toEqual([])
  })

  it('decides about each pair on its own', () => {
    expect(offered(drawn('walk_up'), link('walk_down', 'walk_up'), drawn('walk_left'), empty('walk_right'))).toEqual(['right'])
  })
})
