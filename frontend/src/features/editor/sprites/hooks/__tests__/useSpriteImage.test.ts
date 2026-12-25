import { expect, it } from 'vitest'
import { dataUrlLength } from '../useSpriteImage'

// The server allows 10,000,000 characters.
it.each([[7_499_982, 9_999_998], [7_499_983, 10_000_002], [0, 22]])('calculates the length of a data URL for %i bytes', (size, length) => {
  expect(dataUrlLength({ type: 'image/png', size } as File)).toBe(length)
})
