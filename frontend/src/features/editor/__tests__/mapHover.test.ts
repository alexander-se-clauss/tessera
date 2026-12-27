// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import type * as MapCellModule from '../components/MapCell'
import { AUTOSAVE_DELAY, renderEditor } from './harness/renderEditor'

const rendered = vi.hoisted(() => [] as string[])

vi.mock('../components/MapCell', async (importOriginal) => {
  const { memo } = await import('react')
  const { MapCell } = await importOriginal<typeof MapCellModule>()
  const { type: render, compare } = MapCell as typeof MapCell & { compare: Parameters<typeof memo>[1] }
  return {
    MapCell: memo((props: Parameters<typeof render>[0]) => {
      rendered.push(`${props.x},${props.y}`)
      return render(props)
    }, compare as never),
  }
})

/** Cells that were rendered since the last call. */
const renderedCells = () => [...new Set(rendered.splice(0))].sort()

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

it('TESS-244: renders only the affected cells while painting and after saving', async () => {
  const { api, editor } = await renderEditor()
  await editor.selectTile(1)
  await editor.moveTo([2, 0])
  renderedCells()

  await editor.press([2, 0])
  expect(renderedCells()).toEqual(['2,0'])
  await editor.moveTo([3, 0])
  expect(renderedCells()).toEqual(['2,0', '3,0'])
  await editor.release()

  // Saving loads the map again.
  await editor.wait(AUTOSAVE_DELAY + 1000)
  expect(api.requests('GET /api/maps/1')).toHaveLength(1)
  expect(renderedCells()).toEqual([])
})

it('TESS-244: renders only the affected cells while selecting cells of the Collision tab', async () => {
  const { editor } = await renderEditor()
  await editor.selectTab('Collision')
  await editor.moveTo([2, 0])
  renderedCells()

  await editor.click([2, 0])
  expect(renderedCells()).toEqual(['2,0'])
})

it('TESS-244: renders only the affected cells when an object is placed or erased', async () => {
  const { editor } = await renderEditor()
  await editor.selectTab('Objects')
  await editor.moveTo([3, 1]) // the crate
  renderedCells()

  await editor.rightClick([3, 1])
  expect(renderedCells()).toEqual(['0,3', '3,1']) // the table at 0,3 may be linked to the erased object
})
