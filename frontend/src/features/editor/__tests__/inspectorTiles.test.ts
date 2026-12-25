// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeComposedTileset, makeTileGroup, TERRAIN_ID } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

it('shows composed group defaults on the map and tile overrides in the palette', async () => {
  const { editor } = await renderEditor({
    data(data) {
      const group = makeTileGroup('stone', 'Stone', 'wall', 2, 1, ['0,0', '1,0'], {
        tileOverrides: { 8: { solid: false, tileType: 'water' } },
      })
      group.tileRefs = [{ tileId: 7, x: 0, y: 0 }, { tileId: 8, x: 1, y: 0 }]
      data.tilesets[0] = makeComposedTileset(TERRAIN_ID, 'Terrain', ['0,0', '1,0', '2,0'], [group])
    },
  })
  const properties = () => ['Type', 'Solid', 'Group'].map(editor.property)
  await editor.selectTool('Select')
  await editor.click([0, 0])
  expect(properties()).toEqual(['Wall', 'Yes', 'Stone'])
  await editor.selectTool('Brush')
  await editor.selectTile(1)
  expect(properties()).toEqual(['Water', 'No', 'Stone'])
})

it('pairs references with tileRefSlots, not with the position in tiles', async () => {
  const { editor } = await renderEditor({
    data(data) {
      const group = makeTileGroup('stone', 'Stone', 'wall', 3, 1, ['2,0', '1,0', '0,0'], {
        tileOverrides: { 7: { solid: false, tileType: 'water' } },
      })
      group.tileRefs = [{ tileId: 7, x: 0, y: 0 }, { tileId: 8, x: 1, y: 0 }]
      group.tileRefSlots = ['0,0', '1,0']
      data.tilesets[0] = makeComposedTileset(TERRAIN_ID, 'Terrain', ['0,0', '1,0', '2,0'], [group])
    },
  })
  const properties = () => ['Type', 'Solid'].map(editor.property)
  await editor.selectTile(0)
  expect(properties()).toEqual(['Water', 'No'])
  await editor.selectTile(2)
  expect(properties()).toEqual(['Wall', 'Yes'])
})

it('still reads imported tile metadata', async () => {
  const { editor } = await renderEditor()
  await editor.selectTile(0)
  expect(editor.property('Type')).toBe('Floor')
  expect(editor.property('Solid')).toBe('No')
})

it('leaves group properties blank for an ungrouped composed map tile', async () => {
  const { editor } = await renderEditor({
    data(data) {
      data.tilesets[0] = makeComposedTileset(TERRAIN_ID, 'Terrain', ['0,0'], [])
    },
  })
  await editor.selectTool('Select')
  await editor.click([0, 0])
  expect(editor.property('Layer')).toBe('Background')
  expect(['Type', 'Solid', 'Group'].map(editor.property)).toEqual(['—', '—', '—'])
})
