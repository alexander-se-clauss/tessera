// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { SpriteFrame } from '../sprites/types/sprite'
import { HERO_ID } from './harness/fixtures'
import { commonParent, ownStyle, required } from './harness/elements'
import { pixelColor, stubCanvas } from './harness/canvasStub'
import { renderEditor } from './harness/renderEditor'
import { createSpriteDialogDriver, HERO_IMAGE, makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

/** Opens a 64x32 sheet with 16x16 frames. The state "idle" is active. */
async function openPicker(idle: SpriteFrame[] = [], walk: SpriteFrame[] = [], size = { width: 64, height: 32 }) {
  const { editor } = await renderEditor({
    data: (data) => setHero(data, makeSprite(HERO_ID, 'Hero', [makeState('idle', idle), makeState('walk_down', walk)])),
  })
  stubCanvas({ sizes: { [HERO_IMAGE]: size } })
  const dialog = createSpriteDialogDriver(editor)
  await dialog.openEdit('Hero')
  return { editor, dialog }
}

describe('selecting frames', () => {
  it('offers one tool for each way to select', async () => {
    await openPicker()
    const toolbar = commonParent(document.querySelector('button[aria-label="Pan"]')!, document.querySelector('button[aria-label="Snap to grid"]')!)
    expect([...toolbar.querySelectorAll('button')].map((button) => button.getAttribute('aria-label')))
      .toEqual(['Pan', 'Single frame', 'Drag region', 'Remove color', 'Snap to grid', 'Zoom out', 'Zoom in', 'Fit to view'])
  })

  it.each<[string, [number, number]]>([['first', [32, 0]], ['a middle', [41, 13]], ['last', [47.9, 15.9]]])('"Single frame" selects the grid cell below the pointer: %s pixel', async (_name, point) => {
    const { dialog } = await openPicker()
    await dialog.clickSheet(point)
    expect(dialog.frames()).toEqual(['32,0 16x16'])
  })

  it('"Single frame" starts at the clicked pixel without "Snap to grid"', async () => {
    const { editor, dialog } = await openPicker()
    await editor.clickButton('Snap to grid')
    await dialog.clickSheet([41, 13])
    expect(dialog.frames()).toEqual(['41,13 16x16'])
  })

  it('selects only complete cells of the grid', async () => {
    const { dialog } = await openPicker([], [], { width: 60, height: 30 })
    await dialog.clickSheet([58, 28])
    expect(dialog.frames()).toEqual(['32,0 16x16'])
  })

  it.each([true, false])('"Single frame" stays inside the image (snapping: %s)', async (isSnapping) => {
    const { editor, dialog } = await openPicker()
    if (!isSnapping) await editor.clickButton('Snap to grid')
    await dialog.clickSheet([63, 31])
    expect(dialog.frames()).toEqual(['48,16 16x16'])
  })

  it('"Single frame" uses the position where the button is released', async () => {
    const { editor, dialog } = await openPicker()
    await dialog.drag([0, 0], [20, 8])
    expect(dialog.frames()).toEqual(['16,0 16x16'])
    await dialog.clickSheet([20, 8])
    await editor.clickButton('Snap to grid')
    await dialog.drag([0, 0], [20, 8])
    expect(dialog.frames()).toEqual(['20,8 16x16'])
  })

  it('"Drag region" selects exactly the dragged pixels', async () => {
    const { editor, dialog } = await openPicker()
    await editor.clickButton('Drag region')
    await dialog.drag([4, 5], [10, 10], [24, 12])
    await dialog.drag([60, 30], [40, 20])
    expect(dialog.frames()).toEqual(['4,5 20x7', '40,20 20x10'])
  })

  it('shows the selection while dragging', async () => {
    const { editor, dialog } = await openPicker()
    await editor.clickButton('Drag region')
    expect(dialog.selection()).toBeNull()
    await dialog.sheetMouse('mousedown', [4, 4])
    await dialog.sheetMouse('mousemove', [12, 20])
    expect(dialog.selection()).toBe('4,4 8x16')
    await dialog.sheetMouse('mouseup', [12, 20])
    expect(dialog.selection()).toBeNull()
  })

  it('removes a frame of the active state on click', async () => {
    const { dialog } = await openPicker([makeFrame(0, 0), makeFrame(16, 0)])
    await dialog.clickSheet([20, 4])
    expect(dialog.frames()).toEqual(['0,0 16x16'])
  })

  it('removes a frame when exactly the same one is selected again', async () => {
    const { editor, dialog } = await openPicker([makeFrame(4, 4, { pixelW: 20, pixelH: 10 })])
    await editor.clickButton('Drag region')
    // Both ends lie just outside the frame, because its right and bottom borders do not belong to it.
    await dialog.drag([4, 14], [24, 4])
    expect(dialog.frames()).toEqual([])
  })

  it('ignores frames of other states', async () => {
    const { dialog } = await openPicker([], [makeFrame(16, 0)])
    await dialog.clickSheet([16, 0])
    expect(dialog.frames()).toEqual(['16,0 16x16'])
    expect(dialog.framesOfOtherStates()).toEqual(['16,0 16x16'])
  })

  it('ignores clicks beside the image', async () => {
    const { dialog } = await openPicker()
    await dialog.clickSheet([-1, 5])
    await dialog.clickSheet([5, 33])
    expect(dialog.frames()).toEqual([])
  })

  it.each([
    ['the active state', [makeFrame(32, 0)], []],
    ['another state', [], [makeFrame(32, 0)]],
  ])('ends a region over a frame of %s', async (_name, idle, walk) => {
    const { editor, dialog } = await openPicker(idle, walk)
    await editor.clickButton('Drag region')
    await dialog.drag([4, 4], [36, 8])
    expect(dialog.selection()).toBeNull()
    expect(dialog.frames()).toEqual([...idle.map(() => '32,0 16x16'), '4,4 32x4'])

    // No button is pressed any more.
    await dialog.sheetMouse('mousemove', [20, 20])
    expect(dialog.selection()).toBeNull()
  })

  it.each([
    ['left', [-40, 20], '0,10 30x10'],
    ['right', [100, 20], '30,10 34x10'],
    ['top', [40, -30], '30,0 10x10'],
    ['bottom', [40, 60], '30,10 10x22'],
  ] as const)('ends a region at the border when dragged beyond the image: %s', async (_side, end, frame) => {
    const { editor, dialog } = await openPicker()
    await editor.clickButton('Drag region')
    await dialog.drag([30, 10], [35, 12], end)
    expect(dialog.frames()).toEqual([frame])
  })

  it('ends a region when the button is released outside of the sheet', async () => {
    const { editor, dialog } = await openPicker()
    await editor.clickButton('Drag region')
    await dialog.sheetMouse('mousedown', [4, 4])
    await dialog.windowMouse('mousemove', [200, 12])
    expect(dialog.selection()).toBe('4,4 60x8')
    await dialog.windowMouse('mouseup', [200, 12])
    expect(dialog.selection()).toBeNull()
    expect(dialog.frames()).toEqual(['4,4 60x8'])
  })
})

describe('"Remove color"', () => {
  it('adds the color of the clicked pixel once and removes it again', async () => {
    const { editor, dialog } = await openPicker()
    await editor.clickButton('Remove color')
    await dialog.clickSheet([5, 3])
    await dialog.clickSheet([5, 3])
    await dialog.clickSheet([40, 20])
    expect(editor.hasText(pixelColor(40, 20))).toBe(true)
    expect(dialog.frames()).toEqual([])

    // `clickText` also checks that the color is listed only once.
    await editor.clickText(pixelColor(5, 3))
    await editor.clickText(pixelColor(40, 20))
    const canvas = required(document.querySelector('[role="region"][aria-label="Source image"]'), 'source canvas')
    expect(canvas.textContent).toContain('No colors removed.')
  })
})

describe('moving and zooming', () => {
  it('"Pan" moves the sheet and selects nothing', async () => {
    const { editor, dialog } = await openPicker()
    await editor.clickButton('Pan')
    expect(dialog.view()).toBe('-8,-4 25%')
    await dialog.drag([0, 0], [16, 8])
    expect(dialog.view()).toBe('-4,-2 25%')
    expect(dialog.frames()).toEqual([])
  })

  it('stops moving when the button is released over a frame', async () => {
    const { dialog } = await openPicker([makeFrame(16, 0)])
    await dialog.sheetMouse('mousedown', [0, 0], { button: 2 })
    await dialog.sheetMouse('mousemove', [16, 8])
    await dialog.sheetMouse('mouseup', [20, 4], { button: 2 })
    await dialog.sheetMouse('mousemove', [40, 20])
    expect(dialog.view()).toBe('-4,-2 25%')
    expect(dialog.frames()).toEqual(['16,0 16x16'])
  })

  it('moves the sheet with the right button in every mode', async () => {
    const { dialog } = await openPicker()
    await dialog.sheetMouse('mousedown', [0, 0], { button: 2 })
    await dialog.sheetMouse('mousemove', [16, 8])
    await dialog.sheetMouse('mouseup', [16, 8])
    expect(dialog.view()).toBe('-4,-2 25%')
    expect(dialog.frames()).toEqual([])
  })

  it('selects the cell below the pointer at every zoom level and position', async () => {
    const { editor, dialog } = await openPicker()
    await editor.clickButton('Zoom in')
    await dialog.clickSheet([17, 1])
    await dialog.sheetMouse('mousedown', [0, 0], { button: 2 })
    await dialog.sheetMouse('mousemove', [7, 5])
    await dialog.sheetMouse('mouseup', [7, 5])
    await dialog.clickSheet([63, 31])
    await dialog.wheel(-1)
    await dialog.clickSheet([47, 16])
    expect(dialog.frames()).toEqual(['16,0 16x16', '48,16 16x16', '32,16 16x16'])
  })

  it('selects the right pixels at every zoom level', async () => {
    const { editor, dialog } = await openPicker()
    await editor.clickButton('Snap to grid')
    await editor.clickButton('Zoom out')
    expect(dialog.view()).toBe('-8,-4 25%')
    await editor.clickButton('Zoom in')
    expect(dialog.view()).toBe('-16,-8 50%')
    await dialog.clickSheet([20, 10])
    await dialog.wheel(-1)
    expect(dialog.view()).toBe('-24,-12 75%')
    await dialog.clickSheet([0, 0])
    expect(dialog.frames()).toEqual(['20,10 16x16', '0,0 16x16'])

    await dialog.wheel(1)
    expect(dialog.view()).toBe('-16,-8 50%')
    await editor.clickButton('Fit to view')
    expect(dialog.view()).toBe('-8,-4 25%')
  })

  it('"Drag region" selects the right pixels when zoomed in', async () => {
    const { editor, dialog } = await openPicker()
    await editor.clickButton('Drag region')
    await editor.clickButton('Zoom in')
    await dialog.drag([5, 3], [18, 21])
    expect(dialog.frames()).toEqual(['5,3 13x18'])
  })

  it('TESS-393: keeps the grid over complete image cells at every zoom', async () => {
    const { editor } = await openPicker([], [], { width: 51, height: 33 })
    const grid = required(document.querySelector('[data-testid="frame-grid"]'), 'sprite grid')
    expect([ownStyle(grid, 'width'), ownStyle(grid, 'height')]).toEqual(['48px', '32px'])
    await editor.clickButton('Zoom in')
    expect(ownStyle(grid, 'background-size')).toBe('16px 16px')
    expect(grid.parentElement?.querySelector('img[alt="sprite sheet"]')).toBeTruthy()
  })

  it('shows the grid only while frames snap to it', async () => {
    const { editor } = await openPicker()
    const grids = () => document.querySelectorAll('[data-testid="frame-grid"]').length
    expect(grids()).toBe(1)
    await editor.clickButton('Snap to grid')
    expect(grids()).toBe(0)
    await editor.clickButton('Snap to grid')
    expect(grids()).toBe(1)
  })
})

describe('using a tool on top of a frame', () => {
  const FRAMES = [makeFrame(0, 0), makeFrame(16, 0)]

  it.each(['Single frame', 'Drag region'])('"%s" removes the frame on click', async (tool) => {
    const { editor, dialog } = await openPicker(FRAMES)
    await editor.clickButton(tool)
    await dialog.clickSheet([20, 4])
    expect(dialog.frames()).toEqual(['0,0 16x16'])
  })

  it('"Pan" moves the sheet and keeps the frame', async () => {
    const { editor, dialog } = await openPicker(FRAMES)
    await editor.clickButton('Pan')
    await dialog.clickSheet([20, 4])
    expect(dialog.view()).toBe('-8,-4 25%')
    // The sheet moves with the mouse, so the button is released over the same frame.
    await dialog.sheetMouse('mousedown', [18, 4])
    await dialog.sheetMouse('mousemove', [26, 8])
    await dialog.sheetMouse('mouseup', [18, 4])
    expect(dialog.view()).toBe('-6,-3 25%')
    expect(dialog.frames()).toEqual(['0,0 16x16', '16,0 16x16'])
  })

  it('"Remove color" picks the color and keeps the frame', async () => {
    const { editor, dialog } = await openPicker(FRAMES)
    await editor.clickButton('Remove color')
    await dialog.clickSheet([20, 4])
    await dialog.drag([4, 4], [24, 4])
    expect(editor.hasText(pixelColor(20, 4))).toBe(true)
    expect(editor.hasText(pixelColor(4, 4))).toBe(true)
    expect(dialog.frames()).toEqual(['0,0 16x16', '16,0 16x16'])
  })
})
