import { expect, it } from 'vitest'
import { makeComposedTileset } from '../../__tests__/harness/fixtures'
import { tilesetKind } from '../tilesetKind'

it('TESS-558: is only the type of the tileset', () => {
  const kind = (type: 'background' | 'object' | undefined, metadata = {}) => tilesetKind(makeComposedTileset(1, 'Sheet', [], [], { type, metadata }))
  expect([kind('object'), kind('background'), kind(undefined)]).toEqual(['object', 'background', 'background'])
  expect([kind('background', { type: 'object' }), kind(undefined, { type: 'object' })]).toEqual(['background', 'background'])
})
