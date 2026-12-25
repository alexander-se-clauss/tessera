// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { TERRAIN_ID, tileImageUrl, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'

const VILLAGE_TILES = ['0,0:10/0', '1,0:10/0']
const VILLAGE_COLLISION = ['4,3:null/0']

/** Waits for the autosave and returns the tiles of both paintable layers as stored on the server. */
async function savedTiles({ api, editor }: Awaited<ReturnType<typeof renderEditor>>) {
  await editor.wait(AUTOSAVE_DELAY + 100)
  const map = api.storedMap(VILLAGE_ID)
  return { background: tilesOf(map, 'background'), collision: tilesOf(map, 'collision') }
}

describe('Background tab', () => {
  it('paints the selected tile with a click', async () => {
    const app = await renderEditor()
    await app.editor.selectTile(1)
    await app.editor.click([2, 1])

    expect(app.editor.shownTile([2, 1])).toBe(tileImageUrl(TERRAIN_ID, 1))
    expect(await savedTiles(app)).toEqual({ background: [...VILLAGE_TILES, '2,1:10/1'], collision: VILLAGE_COLLISION })
  })

  it('replaces the tile that is already in the cell', async () => {
    const app = await renderEditor()
    await app.editor.selectTile(2)
    await app.editor.click([0, 0])

    expect((await savedTiles(app)).background).toEqual(['0,0:10/2', '1,0:10/0'])
  })

  it('paints every cell the pointer enters while the button is down', async () => {
    const app = await renderEditor()
    await app.editor.selectTile(1)
    await app.editor.drag([1, 1], [2, 1], [2, 2])
    await app.editor.moveTo([3, 2])

    expect((await savedTiles(app)).background).toEqual([...VILLAGE_TILES, '1,1:10/1', '2,1:10/1', '2,2:10/1'])
  })

  it.each([
    ['straight', [0, 1], [3, 1], ['0,1', '1,1', '2,1', '3,1']],
    ['diagonal', [4, 3], [2, 1], ['2,1', '3,2', '4,3']],
  ] as const)('TESS-60: paints the cells that a fast %s drag jumps over', async (_name, from, to, cells) => {
    const app = await renderEditor()
    await app.editor.selectTile(1)
    await app.editor.drag(from, to)

    expect((await savedTiles(app)).background).toEqual([...VILLAGE_TILES, ...cells.map((cell) => `${cell}:10/1`)].sort())
  })

  it('TESS-60: paints all cells that are entered before the next render', async () => {
    const app = await renderEditor()
    await app.editor.selectTile(1)
    await app.editor.press([1, 1])
    await app.editor.moveQuicklyTo([2, 1], [2, 2], [2, 3])
    await app.editor.release()

    expect((await savedTiles(app)).background).toEqual([...VILLAGE_TILES, '1,1:10/1', '2,1:10/1', '2,2:10/1', '2,3:10/1'])
  })

  it('TESS-60: starts each stroke without a line to the previous one', async () => {
    const app = await renderEditor()
    await app.editor.selectTile(1)
    await app.editor.click([0, 2])
    await app.editor.click([4, 2])

    expect((await savedTiles(app)).background).toEqual(['0,0:10/0', '0,2:10/1', '1,0:10/0', '4,2:10/1'])
  })

  it('TESS-58: only selects the cell with the brush when no tile is selected', async () => {
    const app = await renderEditor()
    await app.editor.click([0, 0])
    expect(app.editor.property('Layer')).toBe('Background')
    await app.editor.drag([0, 0], [1, 0])

    expect((await savedTiles(app)).background).toEqual(VILLAGE_TILES)
    expect(app.api.calls).toEqual([])
  })

  it.each(['Select', 'Brush', 'Eraser', 'Rect'] as const)('TESS-70: only opens the menu on Ctrl+click with the %s tool', async (tool) => {
    const app = await renderEditor()
    await app.editor.selectTile(1)
    await app.editor.selectTool(tool)
    await app.editor.rightClick([0, 0], { button: 0, ctrlKey: true })
    expect(app.editor.hasText('Erase tile')).toBe(true)
    expect(app.editor.property('Layer')).toBe('—')

    await app.editor.moveTo([1, 0])
    expect(await savedTiles(app)).toEqual({ background: VILLAGE_TILES, collision: VILLAGE_COLLISION })
    expect(app.api.calls).toEqual([])
  })

  it('erases one cell with the eraser', async () => {
    const app = await renderEditor()
    await app.editor.selectTool('Eraser')
    await app.editor.click([0, 0])

    expect(await savedTiles(app)).toEqual({ background: ['1,0:10/0'], collision: VILLAGE_COLLISION })
  })

  it('erases a rectangle with the eraser when the button is released', async () => {
    const app = await renderEditor()
    await app.editor.selectTool('Eraser')
    await app.editor.press([1, 1])
    await app.editor.moveTo([0, 0])
    expect(app.editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 0))

    await app.editor.release()
    expect(app.editor.shownTile([0, 0])).toBeNull()
    expect((await savedTiles(app)).background).toEqual([])
  })

  it('fills the selected rectangle when a tile is chosen', async () => {
    const app = await renderEditor()
    await app.editor.selectTool('Rect')
    await app.editor.drag([3, 2], [2, 1])
    await app.editor.wait(AUTOSAVE_DELAY)
    expect(app.api.saves(VILLAGE_ID)).toHaveLength(0)

    await app.editor.selectTile(1)
    expect((await savedTiles(app)).background).toEqual([...VILLAGE_TILES, '2,1:10/1', '2,2:10/1', '3,1:10/1', '3,2:10/1'])
  })

  it('fills a rectangle only once', async () => {
    const app = await renderEditor()
    await app.editor.selectTool('Rect')
    await app.editor.drag([2, 1], [3, 1])
    await app.editor.selectTile(1)
    await app.editor.selectTile(2)

    expect((await savedTiles(app)).background).toEqual([...VILLAGE_TILES, '2,1:10/1', '3,1:10/1'])
  })

  it('shows the selected cell in the inspector without changing the map', async () => {
    const app = await renderEditor()
    expect(app.editor.property('Layer')).toBe('—')
    await app.editor.selectTool('Select')
    await app.editor.click([0, 0])

    expect(app.editor.property('Layer')).toBe('Background')
    expect(app.editor.property('Type')).toBe('Floor')
    await app.editor.wait(AUTOSAVE_DELAY)
    expect(app.api.calls).toEqual([])
  })
})

describe('saving', () => {
  it('saves a stroke and an erased rectangle once each', async () => {
    const { api, editor } = await renderEditor()
    await editor.selectTile(1)
    await editor.drag([1, 1], [2, 1], [2, 2])
    await editor.wait(AUTOSAVE_DELAY + 500)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)

    await editor.selectTool('Eraser')
    await editor.drag([4, 3], [2, 1], [1, 1])
    await editor.wait(AUTOSAVE_DELAY + 500)
    expect(api.saves(VILLAGE_ID)).toHaveLength(2)
    expect(tilesOf(api.storedMap(VILLAGE_ID), 'background')).toEqual(VILLAGE_TILES)
  })

  it.each(['Background', 'Objects', 'Collision'] as const)('TESS-302: sends nothing after erasing empty cells on the tab "%s"', async (tab) => {
    const { api, editor } = await renderEditor()
    await editor.selectTab(tab)
    await editor.selectTool('Eraser')
    await editor.click([4, 1])
    await editor.drag([4, 1], [4, 2])
    if (tab !== 'Objects') {
      await editor.rightClick([4, 1])
      await editor.clickMenuItem('Erase tile')
    }
    await editor.wait(AUTOSAVE_DELAY + 500)
    expect(api.calls).toEqual([])
  })
})

describe('TESS-76: hover highlight', () => {
  it('follows the mouse and disappears when it leaves the map', async () => {
    const { editor } = await renderEditor()
    await editor.moveTo([2, 1])
    expect(editor.isHighlighted([2, 1])).toBe(true)
    await editor.moveTo([3, 1])
    expect(editor.isHighlighted([2, 1])).toBe(false)
    expect(editor.isHighlighted([3, 1])).toBe(true)

    await editor.leaveMap()
    expect(editor.isHighlighted([3, 1])).toBe(false)
  })

  it('disappears when another map is opened', async () => {
    const { editor } = await renderEditor()
    await editor.moveTo([2, 1])
    await editor.clickText('Forest')
    await editor.wait(100)
    expect(editor.isHighlighted([2, 1])).toBe(false)
  })

  it('does not end a drag when the mouse leaves the map and returns', async () => {
    const app = await renderEditor()
    await app.editor.selectTile(1)
    await app.editor.press([2, 1])
    await app.editor.leaveMap()
    await app.editor.moveTo([2, 3])
    await app.editor.release()
    expect((await savedTiles(app)).background).toEqual([...VILLAGE_TILES, '2,1:10/1', '2,3:10/1'])

    await app.editor.selectTool('Eraser')
    await app.editor.press([2, 1])
    await app.editor.leaveMap()
    await app.editor.moveTo([2, 3])
    await app.editor.release()
    expect((await savedTiles(app)).background).toEqual(VILLAGE_TILES)
  })
})

describe('Collision tab', () => {
  it('TESS-59: marks a cell solid with the brush', async () => {
    const app = await renderEditor()
    await app.editor.selectTile(1)
    await app.editor.selectTab('Collision')
    expect(app.editor.isShownSolid([2, 1])).toBe(false)
    await app.editor.click([2, 1])

    expect(app.editor.isShownSolid([2, 1])).toBe(true)
    expect(await savedTiles(app)).toEqual({ background: VILLAGE_TILES, collision: ['2,1:null/0', ...VILLAGE_COLLISION] })
  })

  it('TESS-59: marks every cell the pointer enters with the brush, and the eraser clears them', async () => {
    const app = await renderEditor()
    await app.editor.selectTab('Collision')
    await app.editor.drag([1, 1], [2, 1], [2, 2])
    expect((await savedTiles(app)).collision).toEqual(['1,1:null/0', '2,1:null/0', '2,2:null/0', ...VILLAGE_COLLISION])

    await app.editor.selectTool('Eraser')
    await app.editor.drag([1, 1], [2, 2])
    expect(await savedTiles(app)).toEqual({ background: VILLAGE_TILES, collision: VILLAGE_COLLISION })
  })

  it('TESS-59: keeps a solid cell solid with the brush', async () => {
    const app = await renderEditor()
    await app.editor.selectTab('Collision')
    await app.editor.click([4, 3])

    expect(await savedTiles(app)).toEqual({ background: VILLAGE_TILES, collision: VILLAGE_COLLISION })
  })

  it('clears a solid cell with the eraser', async () => {
    const app = await renderEditor()
    await app.editor.selectTab('Collision')
    await app.editor.selectTool('Eraser')
    await app.editor.click([4, 3])

    expect(await savedTiles(app)).toEqual({ background: VILLAGE_TILES, collision: [] })
  })

  it('clears a rectangle of solid cells with the eraser and keeps the background', async () => {
    const app = await renderEditor()
    await app.editor.selectTab('Collision')
    await app.editor.selectTool('Eraser')
    await app.editor.drag([0, 0], [4, 3])

    expect(await savedTiles(app)).toEqual({ background: VILLAGE_TILES, collision: [] })
  })

  it.each(['over the map', 'outside the map'])('TESS-59: marks a rectangle solid when the button is released %s', async (place) => {
    const app = await renderEditor()
    await app.editor.selectTab('Collision')
    await app.editor.selectTool('Rect')
    await app.editor.press([4, 3])
    await app.editor.moveTo([3, 2])
    expect(app.editor.isShownSolid([3, 2])).toBe(false)
    if (place === 'outside the map') await app.editor.leaveMap()
    await app.editor.release()

    expect(app.editor.isShownSolid([3, 2])).toBe(true)
    expect(await savedTiles(app)).toEqual({ background: VILLAGE_TILES, collision: ['3,2:null/0', '3,3:null/0', '4,2:null/0', '4,3:null/0'] })
    expect(app.api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  it('shows the selected cell in the inspector without changing the map', async () => {
    const app = await renderEditor()
    await app.editor.selectTab('Collision')
    await app.editor.selectTool('Select')
    await app.editor.click([4, 3])

    expect(app.editor.property('Layer')).toBe('Collision')
    await app.editor.wait(AUTOSAVE_DELAY)
    expect(app.api.calls).toEqual([])
  })
})
