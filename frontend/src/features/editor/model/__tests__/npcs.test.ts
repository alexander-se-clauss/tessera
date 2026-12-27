import { expect, it } from 'vitest'
import { npcFrameOffset } from '../npcs'

const map = { tileWidth: 16, tileHeight: 16 }

it.each([
  ['fills a cell', { width: 16, height: 16 }, { x: 0, y: 0 }],
  ['is taller and reaches into the cell above', { width: 16, height: 24 }, { x: 0, y: -8 }],
  ['is wider and stays in the middle', { width: 32, height: 32 }, { x: -8, y: -16 }],
  ['is smaller and stands on the lower edge', { width: 8, height: 10 }, { x: 4, y: 6 }],
])('a frame that %s', (_, frame, offset) => {
  expect(npcFrameOffset(frame, map)).toEqual(offset)
})
