// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { stubCanvas } from './harness/canvasStub'
import { HERO_ID, makeTileGroup, TERRAIN_ID, tileImageUrl } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'
import { createSpriteDialogDriver, makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'
import { setupTilesets } from './harness/tilesetDialog'

/** Many tests rely on these helpers. Here they have to choose between several similar controls. */
describe('editor harness', () => {
  it('selects the palette tile at a position, also while the inspector shows a tile', async () => {
    const { editor } = await renderEditor()
    const size = editor.paletteSize()
    expect(size).toBeGreaterThan(1)
    await editor.selectTile(1)
    expect(editor.paletteSize()).toBe(size)
    await editor.click([2, 0])
    await editor.selectTile(0)
    await editor.click([3, 0])
    expect([editor.shownTile([2, 0]), editor.shownTile([3, 0])]).toEqual([tileImageUrl(TERRAIN_ID, 1), tileImageUrl(TERRAIN_ID, 0)])
  })

  it('finds each animation frame of a tile beside its preview and the layout, also while a frame is picked', async () => {
    const animation = {
      animationFrames: [{ tileId: 1, tileIndex: 0, x: 0, y: 0 }, { tileId: 2, tileIndex: 1, x: 0, y: 0 }, { tileId: 3, tileIndex: 2, x: 0, y: 0 }],
      animationFrameTileIds: [1, 2, 3],
    }
    const { dialog } = await setupTilesets({
      outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 4, 1, ['0,0', '1,0', '2,0', '3,0'], { tileOverrides: { 1: animation } })],
    })
    await dialog.openImport('Outdoor')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    expect(dialog.frames()).toEqual(['0,0', '1,0', '2,0'])
    for (const [index, tile] of dialog.frames().entries()) {
      await dialog.selectFrame(index + 1)
      expect(dialog.preview()).toBe(tile)
    }
    await dialog.click('Add frame')
    expect(dialog.frames()).toEqual(['0,0', '1,0', '2,0'])
    expect([dialog.hasSettings([0, 0]), dialog.hasSettings([1, 0])]).toEqual([true, false])
  })

  it('finds the fields of one of several object states', async () => {
    const source = { stateDefs: [
      { id: 'a', name: 'Closed', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'solid' },
      { id: 'b', name: 'Open', sprite: { tileIndex: 0, x: 0, y: 0 }, collision: 'passable' },
    ], isStateful: true }
    const { dialog } = await setupTilesets({
      outdoorGroups: [
        makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0', '1,0']),
        makeTileGroup('objects', 'Objects', 'object', 1, 1, ['3,0'], { tileOverrides: { 4: source } }),
      ],
    })
    await dialog.openImport('Outdoor')
    await dialog.selectGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    await dialog.typeInState(2, 'name', 'Ajar')
    expect(dialog.states()).toEqual(['Closed 3,0 Solid', 'Ajar 0,0 Passable'])
    await expect(dialog.typeInState(1, 'x', '5')).rejects.toThrow('Not found: x of state 1')
  })

  it('finds the frames and states of a sprite', async () => {
    const { editor } = await renderEditor({
      data: (data) => setHero(data, makeSprite(HERO_ID, 'Hero', [
        makeState('idle', [makeFrame(0, 0), makeFrame(16, 0), makeFrame(32, 0)]),
        makeState('walk', [makeFrame(0, 16)]),
      ])),
    })
    stubCanvas()
    const dialog = createSpriteDialogDriver(editor)
    await dialog.openEdit('Hero')
    expect([dialog.activeState(), dialog.states()]).toEqual(['idle', ['idle', 'walk']])
    await dialog.selectFrame(3)
    expect(dialog.selectedFrame()).toBe(3)
    expect(dialog.timelineCanvases()).toHaveLength(3)
    await dialog.selectState('walk')
    expect([dialog.activeState(), dialog.selectedFrame()]).toEqual(['walk', 1])
  })

  it('reports a control that does not exist instead of using another one', async () => {
    const { editor } = await renderEditor()
    expect(() => editor.fieldValue('No such field')).toThrow('Not found: field "No such field"')
    await expect(editor.selectTile(99)).rejects.toThrow('Not found: palette tile 99')
    expect(editor.property('No such property')).toBeNull()
  })
})

it.each(['first', 'second'])('TESS-457: starts without the styles of earlier tests (%s)', async () => {
  const countStyles = () => document.querySelectorAll('style[data-emotion]').length
  const before = countStyles()
  await renderEditor()
  expect(before).toBeLessThan(countStyles() / 2)
})
