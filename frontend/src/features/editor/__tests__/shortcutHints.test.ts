// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { HERO_ID } from './harness/fixtures'
import { stubCanvas } from './harness/canvasStub'
import { renderEditor, type EditorDriver } from './harness/renderEditor'
import { createSpriteDialogDriver, HERO_IMAGE, makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const TRANSITION = 500

const findButton = (name: string) => {
  const isNamed = (button: Element) => (button.getAttribute('aria-label') ?? button.textContent) === name
  const button = [...document.querySelectorAll('button')].filter(isNamed).at(-1)
  if (!button) throw new Error(`No button "${name}"`)
  return button
}

/** The tooltip of a button while the pointer is on it, or null. */
async function hintOf(editor: EditorDriver, name: string) {
  const button = findButton(name)
  await act(async () => { button.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })) })
  await editor.wait(TRANSITION)
  const hint = document.querySelector('[role="tooltip"]')?.textContent ?? null
  await act(async () => { button.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })) })
  await editor.wait(TRANSITION)
  return hint
}

describe('TESS-347: tooltips show the shortcut of a control', () => {
  it('F10 for Play and Pause, Esc for closing the preview', async () => {
    const { editor } = await renderEditor()
    expect(await hintOf(editor, 'Play')).toBe('Play (F10)')
    await editor.pressKey('F10')
    expect(await hintOf(editor, 'Pause')).toBe('Pause (F10)')
    expect(await hintOf(editor, '×')).toBe('Close preview (Esc)')
    await editor.pressKey('Escape')
    expect(editor.hasButton('×')).toBe(false)
  })

  it.each([['Brush', 'Brush'], ['Eraser', 'Eraser'], ['Grid', 'Hide grid'], ['Add map', 'Add map']])('no key for "%s"', async (name, hint) => {
    const { editor } = await renderEditor()
    expect(await hintOf(editor, name)).toBe(hint)
  })

  it('Esc for closing a dialog', async () => {
    const { editor } = await renderEditor()
    await editor.openMenu('Maps', 'New Map…')
    await editor.wait(TRANSITION)
    expect(await hintOf(editor, 'Close')).toBe('Close (Esc)')
    const paper = document.querySelector('[role="dialog"]')!
    await act(async () => { paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    await editor.wait(TRANSITION)
    expect(editor.openDialogs()).toEqual([])
  })

  it('Enter and Esc for the name of a group', async () => {
    const { editor } = await renderEditor()
    await editor.clickTree('Overworld')
    await editor.clickIcon('EditIcon')
    expect(await hintOf(editor, 'Save name')).toBe('Save name (Enter)')
    expect(await hintOf(editor, 'Cancel')).toBe('Cancel (Esc)')
  })

  it('Enter for the grid size of a group, only while there is a change to apply', async () => {
    const { editor } = await renderEditor()
    await editor.clickTree('Overworld')
    expect(await hintOf(editor, 'Apply')).toBeNull()
    await editor.typeInto('Columns', '9')
    expect(await hintOf(editor, 'Apply')).toBe('Apply (Enter)')
    await editor.pressKeyIn('Columns', 'Enter')
    await editor.wait(TRANSITION)
    expect(editor.isButtonDisabled('Apply')).toBe(true)
  })

  it('Enter for a custom sprite state, only while it can be added', async () => {
    const { editor } = await renderEditor({ data: (data) => setHero(data, makeSprite(HERO_ID, 'Hero', [makeState('idle', [makeFrame(0, 0)])])) })
    stubCanvas({ sizes: { [HERO_IMAGE]: { width: 64, height: 32 } } })
    const dialog = createSpriteDialogDriver(editor)
    await dialog.openEdit('Hero')
    await editor.clickButton('Add state')
    await editor.wait(TRANSITION)
    expect(await hintOf(editor, 'Add')).toBeNull()
    await dialog.typeStateName('idle')
    expect(await hintOf(editor, 'Add')).toBeNull()
    await dialog.typeStateName('dance')
    expect(await hintOf(editor, 'Add')).toBe('Add (Enter)')
  })
})
