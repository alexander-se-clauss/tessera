import { expect, it } from 'vitest'
import { stripImportOffsets } from '../tilesetImportUtils'

it('strips both import offsets without changing the source override', () => {
  const tile = { sourceOffsetX: 0, sourceOffsetY: 8, solid: false }
  expect(stripImportOffsets({ a: tile })).toStrictEqual({ a: { solid: false } })
  expect(tile).toEqual({ sourceOffsetX: 0, sourceOffsetY: 8, solid: false })
})
