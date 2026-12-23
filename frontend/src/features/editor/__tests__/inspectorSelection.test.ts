// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { renderEditor } from './harness/renderEditor'

it('inspects the selected cell and returns to the palette tile with Brush', async () => {
  const { editor } = await renderEditor({
    data(data) {
      data.tilesets[0].tiles[1].metadata = { tileType: 'water', solid: false }
    },
  })
  await editor.selectTile(1)
  expect(editor.property('Type')).toBe('Water')
  await editor.selectTool('Select')
  await editor.click([0, 0])
  expect(editor.property('Layer')).toBe('Background')
  expect(editor.property('Type')).toBe('Floor')
  await editor.selectTool('Brush')
  expect(editor.property('Layer')).toBe('—')
  expect(editor.property('Type')).toBe('Water')
})
