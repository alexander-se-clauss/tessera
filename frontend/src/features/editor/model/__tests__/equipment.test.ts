import { describe, expect, it } from 'vitest'
import { deletedContactSteps } from '../equipment'
import type { ActionSet } from '../itemActions'
import type { SpriteAction, SpriteActionStep } from '../spriteActions'

const step = (id: string): SpriteActionStep => ({ id, duration: 100, body: null, held: null })
const area = { x: 0, y: 0, width: 4, height: 4 }

const actionSet: ActionSet = {
  id: 'set', name: 'Strike', behavior: { type: 'directional_contact', contactTag: 'sharp', damage: 1, contactAreas: { a: area, b: area } },
}
const action = (steps: SpriteActionStep[]): SpriteAction => ({
  id: 'swing', name: 'Swing', sequences: { right: { steps }, left: { mirrorOf: 'right' } },
})

describe('deletedContactSteps', () => {
  it('finds nothing after steps were reordered or added', () => {
    expect(deletedContactSteps(actionSet, action([step('b'), step('new'), step('a')]))).toEqual([])
  })

  it('names a deleted step, although another one is at its position', () => {
    expect(deletedContactSteps(actionSet, action([step('a'), step('new')]))).toEqual(['b'])
  })
})
