import { expect, it } from 'vitest'
import { drawText, shortenText, textWidth } from '../pixelText'
import { pixelCanvas } from './harness/pixelCanvas'

it('draws every character that it has a picture for, without the font of the browser', () => {
  const { ctx, fallbackTexts, findText } = pixelCanvas()
  const lines = ['ABCDEFGHIJKLM', 'NOPQRSTUVWXYZ', '0123456789', "a b/c.d,e:f!g?h+i-j_k(l)m'n…"]
  lines.forEach((line, index) => drawText(ctx, line, 2, 2 + index * 8))
  expect(fallbackTexts).toEqual([])
  for (const line of lines) expect(findText(line)).not.toBeNull()
})

it('uses the font of the browser for other names, so that they stay readable', () => {
  const { ctx, fallbackTexts } = pixelCanvas()
  drawText(ctx, 'Zauberstäbe 剣', 0, 0)
  expect(fallbackTexts).toEqual(['Zauberstäbe 剣'])
})

it('aligns to the left, the center and the right', () => {
  const { ctx, findText } = pixelCanvas()
  drawText(ctx, '12', 10, 0)
  drawText(ctx, '34', 80, 10, 'ink', 'center')
  drawText(ctx, '56', 150, 20, 'ink', 'right')
  expect([findText('12')?.x, findText('34')?.x, findText('56')?.x]).toEqual([10, 76, 141])
})

it('gives all numbers with the same number of digits the same width', () => {
  const { ctx } = pixelCanvas()
  expect(new Set(['1111', '0000', '9999'].map((text) => textWidth(ctx, text))).size).toBe(1)
})

it('shortens only what is too wide', () => {
  const { ctx } = pixelCanvas()
  expect(shortenText(ctx, 'Bow', 60)).toBe('Bow')
  const short = shortenText(ctx, 'golden_master_sword', 60)
  expect(short).toMatch(/^golden_.*…$/)
  expect(textWidth(ctx, short)).toBeLessThanOrEqual(60)
})
