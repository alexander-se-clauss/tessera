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

it('TESS-505: shows a hint instead of empty rows while no tile is selected', async () => {
  const { editor } = await renderEditor()
  const hasRows = () => editor.hasText('Layer')
  const HINT = 'Select a tile of the palette or the map to see its properties.'
  expect([editor.hasText(HINT), hasRows()]).toEqual([true, false])
  await editor.selectTool('Select')
  await editor.click([0, 0])
  expect([editor.hasText(HINT), hasRows()]).toEqual([false, true])
  await editor.click([4, 0])
  expect([editor.hasText(HINT), hasRows()]).toEqual([true, false])
})
