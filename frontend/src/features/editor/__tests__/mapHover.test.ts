// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { getCellDisplay } from '../model/utils'
import { renderEditor } from './harness/renderEditor'

vi.mock('../model/utils', { spy: true })

/** Cells that were rendered since the last call. Every cell reads its tiles when it renders. */
function renderedCells() {
  const calls = vi.mocked(getCellDisplay).mock.calls.map(([, x, y]) => `${x},${y}`)
  vi.mocked(getCellDisplay).mockClear()
  return [...new Set(calls)].sort()
}

it('TESS-63: renders only the cells that the mouse enters and leaves', async () => {
  const { editor } = await renderEditor()
  expect(renderedCells()).toHaveLength(20)

  await editor.moveTo([0, 0])
  expect(renderedCells()).toEqual(['0,0'])
  await editor.moveTo([1, 0])
  expect(renderedCells()).toEqual(['0,0', '1,0'])
  await editor.leaveMap()
  expect(renderedCells()).toEqual(['1,0'])
})

it('TESS-63: renders only the affected cells while an object is hovered on the Objects tab', async () => {
  const { editor } = await renderEditor()
  await editor.selectTab('Objects')
  await editor.moveTo([2, 0])
  renderedCells()

  await editor.moveTo([1, 3]) // second cell of the table at 0,3
  expect(renderedCells()).toEqual(['0,3', '1,3', '2,0'])
})
