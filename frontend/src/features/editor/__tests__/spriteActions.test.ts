// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import type { SpriteAction } from '../model/spriteActions'
import type { TilesetRequest } from '../tilesets'
import { makePng } from './harness/canvasStub'
import { required } from './harness/elements'
import { HERO_ID, PROJECT_ID } from './harness/fixtures'
import { HERO_IMAGE, IDLE, makeFrame, makeState, openEdit, openImport, save, WALK } from './harness/spriteDialog'

const UPDATE = `PUT /api/tilesets/${HERO_ID}`
const VILLAIN = 31

type App = Awaited<ReturnType<typeof openEdit>>

const savedActions = (request: TilesetRequest) => (request.metadata as { actions?: SpriteAction[] }).actions
const lastActions = ({ api }: App) => savedActions(api.requests<TilesetRequest>(UPDATE).at(-1)!)!

/** Adds an action with this name. */
async function addAction({ editor }: Pick<App, 'editor'>, name: string) {
  await editor.clickButton('Add action')
  await editor.typeInto('New action name', name)
  await editor.clickButton('Create action')
  await editor.wait(500)
}

const input = (label: string) => required(document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`), label)

async function type(label: string, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(label), value)
  await act(async () => { input(label).dispatchEvent(new Event('input', { bubbles: true })) })
}

const guide = ({ canvas }: App) => canvas.drawnOn(required(document.querySelector<HTMLCanvasElement>('canvas[aria-label="Step on the guide"]'), 'guide'))
const pressed = (name: string) => required(document.querySelector(`button[aria-label="${name}"]`), name).getAttribute('aria-pressed') === 'true'

/** An action whose right side has a wide, asymmetric pose and the art of the villain. */
const SWING: SpriteAction = {
  id: 'swing', name: 'Swing',
  sequences: {
    right: { steps: [
      { id: 'r1', duration: 80, body: makeFrame(16, 16, { pixelW: 20 }), parts: [{ spriteId: VILLAIN, frame: makeFrame(48, 0, { pixelW: 11, pixelH: 5 }), offsetX: 12, offsetY: 6, order: 'front' }] },
      { id: 'r2', duration: 120, body: null, parts: [] },
    ] },
    left: { mirrorOf: 'right' },
  },
}

const openWithActions = (actions: SpriteAction[], states = [IDLE, WALK]) => openEdit(states, undefined, { actions })

describe('authoring an action', () => {
  it('creates an action during the import, also with the name "Attack"', async () => {
    const app = await openImport()
    const { api, dialog } = app
    await dialog.chooseFile(makePng('sheet.png'))
    await dialog.clickSheet([5, 5])
    await addAction(app, 'Attack')
    await dialog.clickSheet([20, 5])
    await save(app)

    const [request] = api.requests<TilesetRequest>(`POST /api/projects/${PROJECT_ID}/tilesets`)
    expect((request.metadata as { states: unknown[] }).states).toMatchObject([{ name: 'idle', tag: 'idle' }])
    expect(savedActions(request)).toMatchObject([
      { name: 'Attack', sequences: { down: { steps: [{ duration: 100, body: { pixelX: 16, pixelY: 0 }, parts: [] }] } } },
    ])
  })

  it('TESS-393: appends picks on a filled layer and pairs picks on an empty layer', async () => {
    const app = await openEdit()
    const { editor, dialog } = app
    await addAction(app, 'Swing')
    await dialog.clickSheet([5, 5])
    await type('Step duration', '85')
    await dialog.clickSheet([20, 5])
    expect(pressed('Step 2')).toBe(true)
    await editor.clickButton('Held art')
    await dialog.clickSheet([36, 5])
    await dialog.clickSheet([52, 5])
    expect(pressed('Step 3')).toBe(true)
    await editor.clickButton('Step 1')
    await editor.clickButton('Pose')
    await dialog.clickSheet([5, 20])
    expect(pressed('Step 4')).toBe(true)
    await save(app)
    expect(lastActions(app)[0].sequences.down).toMatchObject({ steps: [
      { duration: 85, body: { pixelX: 0, pixelY: 0 }, parts: [] },
      { duration: 85, body: { pixelX: 16 }, parts: [{ frame: { pixelX: 32 } }] },
      { duration: 85, body: null, parts: [{ frame: { pixelX: 48 } }] },
      { duration: 85, body: { pixelY: 16 }, parts: [] },
    ] })
  })

  it('picks a pose and held art of another sprite, and edits both', async () => {
    const app = await openEdit()
    const { editor, dialog } = app
    await addAction(app, 'Swing')
    await editor.clickButton('Up')
    await dialog.clickSheet([5, 20])
    await editor.clickButton('Held art')
    await editor.chooseInDialog('Villain')
    await editor.wait(50)
    expect(editor.hasButton('Remove color')).toBe(false)
    expect(editor.hasText('Color removal')).toBe(false)
    await editor.clickButton('Drag region')
    await dialog.drag([48, 0], [59, 5])
    await type('Step duration', '90')
    await type('Held art X', '-7')
    await type('Held art Y', '-3')
    await editor.clickButton('Behind')

    // The guide has 3×3 frames of 16 px. The art is behind the pose, at its offset from the middle frame.
    expect(guide(app)).toEqual([
      { image: '/assets/31.png', source: [48, 0, 11, 5], target: [9, 13, 11, 5] },
      { image: HERO_IMAGE, source: [0, 16, 16, 16], target: [16, 16, 16, 16] },
    ])

    await save(app)
    const [action] = lastActions(app)
    expect(action.sequences).toMatchObject({ up: { steps: [{
      duration: 90, body: { pixelX: 0, pixelY: 16 },
      parts: [{ spriteId: VILLAIN, frame: { pixelX: 48, pixelY: 0, pixelW: 11, pixelH: 5 }, offsetX: -7, offsetY: -3, order: 'back' }],
    }] } })

    // It is complete after reopening, and nothing changes without an edit.
    await dialog.openEdit('Hero')
    await editor.clickButton('Action Swing')
    await editor.clickButton('Up')
    await editor.wait(50)
    expect(guide(app)).toHaveLength(2)
    await save(app)
    expect(lastActions(app)).toEqual([action])
  })

  it('TESS-392: corrects where the pictures are cut from the sheet, and moves the pose', async () => {
    const app = await openWithActions([{ ...SWING, sequences: { right: SWING.sequences.right } }])
    await app.editor.clickButton('Action Swing')
    await app.editor.clickButton('Right')
    await app.editor.wait(50)
    expect(document.querySelector('[aria-label="Held art X"]')).toBeNull()
    expect([input('Pose on sheet X').value, input('Pose on sheet Y').value, input('Pose X').value]).toEqual(['16', '16', '0'])
    await type('Pose on sheet X', '18')
    await type('Pose on sheet Y', '15')
    await type('Pose X', '-4')
    await type('Pose Y', '-3')
    await app.editor.clickButton('Held art')
    expect(document.querySelector('[aria-label="Pose X"]')).toBeNull()
    await type('Held art on sheet X', '47')
    expect(guide(app)).toEqual([
      { image: HERO_IMAGE, source: [18, 15, 20, 16], target: [12, 13, 20, 16] },
      { image: '/assets/31.png', source: [47, 0, 11, 5], target: [28, 22, 11, 5] },
    ])
    await save(app)
    expect(lastActions(app)[0].sequences.right).toMatchObject({ steps: [{
      body: { pixelX: 18, pixelY: 15, pixelW: 20, pixelH: 16 }, bodyOffsetX: -4, bodyOffsetY: -3,
      parts: [{ frame: { pixelX: 47, pixelY: 0 }, offsetX: 12, offsetY: 6 }],
    }, { id: 'r2' }] })
  })

  it('keeps the ID and the steps when an action is renamed', async () => {
    const app = await openWithActions([SWING])
    await app.editor.clickButton('Action Swing')
    await app.editor.typeInto('Action name', '')
    expect(app.dialog.blocker()).toBe('Action without a name: Name is empty')
    await app.editor.typeInto('Action name', 'Slash')
    await save(app)
    expect(lastActions(app)).toEqual([{ ...SWING, name: 'Slash' }])
  })

  it('moves the held art by dragging it on the guide', async () => {
    const app = await openWithActions([{ ...SWING, sequences: { right: SWING.sequences.right } }])
    await app.editor.clickButton('Action Swing')
    await app.editor.clickButton('Right')
    const area = required(document.querySelector<HTMLElement>('[data-testid="action-guide"]'), 'guide')
    const mouse = (target: EventTarget, event: string, x: number, y: number) => act(async () => {
      target.dispatchEvent(new MouseEvent(event, { bubbles: true, cancelable: true, clientX: x, clientY: y }))
    })
    // happy-dom has no layout, so the guide is at 0,0. Its scale is in the size of the canvas.
    const canvas = required(area.querySelector('canvas'), 'canvas')
    const scale = parseFloat(canvas.style.width) / 48
    const { left, top } = getComputedStyle(canvas.parentElement!)
    const at = (x: number, y: number) => [parseFloat(left) + (16 + x) * scale, parseFloat(top) + (16 + y) * scale] as const
    await mouse(area, 'mousedown', ...at(14, 8))
    await mouse(window, 'mousemove', ...at(10, -3))
    await mouse(window, 'mouseup', ...at(10, -3))
    await app.editor.clickButton('Held art')
    expect([input('Held art X').value, input('Held art Y').value]).toEqual(['8', '-5'])
  })

  it('adds, plays and deletes steps', async () => {
    const app = await openWithActions([SWING])
    const { editor } = app
    await editor.clickButton('Action Swing')
    await editor.clickButton('Right')
    await editor.clickButton('Play action')
    expect(pressed('Step 1')).toBe(true)
    await editor.wait(90)
    expect(pressed('Step 2')).toBe(true)
    await editor.wait(130)
    expect(pressed('Step 1')).toBe(true)
    await editor.clickButton('Pause action')

    const inspector = required(document.querySelector('aside[aria-label="Action inspector"]'), 'action inspector')
    expect(inspector.querySelector('button[aria-label="Add step"]')).not.toBeNull()
    await editor.clickButton('Add step')
    expect(pressed('Step 2')).toBe(true)
    await editor.clickButton('Step 3')
    await editor.clickButton('Delete step')
    await save(app)
    const right = lastActions(app)[0].sequences.right as { steps: unknown[] }
    expect(right.steps).toMatchObject([{ id: 'r1', duration: 80 }, { duration: 80, body: null, parts: [] }])
  })
})

describe('TESS-395: the inspectors of states and actions', () => {
  /** The shared rows in their order. */
  const rows = (inspector: string, duration: string) => {
    const aside = required(document.querySelector(`aside[aria-label="${inspector}"]`), inspector)
    const elements = [...aside.querySelectorAll('p, [role="group"], input, [role="tablist"]')]
    const names = new Set(elements.map((element) => element.getAttribute('aria-label') ?? element.textContent))
    return [...names].filter((name) => ['Direction', 'Preview', 'Animation', duration, 'Edit layer'].includes(name))
  }

  it('have the same rows in the same order', async () => {
    const { editor } = await openWithActions([SWING])
    await editor.clickButton('State walk_down')
    expect(rows('State inspector', 'Duration')).toEqual(['Direction', 'Preview', 'Animation', 'Duration', 'Edit layer'])
    await editor.clickButton('Action Swing')
    await editor.clickButton('Right')
    expect(rows('Action inspector', 'Step duration')).toEqual(['Direction', 'Preview', 'Animation', 'Step duration', 'Edit layer'])
  })

  it('change the duration of the selected step, whichever layer is shown', async () => {
    const app = await openWithActions([SWING])
    const { editor } = app
    await editor.clickButton('Action Swing')
    await editor.clickButton('Right')
    await type('Step duration', '95')
    await editor.clickButton('Step 2')
    await editor.clickButton('Held art')
    expect(input('Step duration').value).toBe('120')
    await type('Step duration', '240')
    await save(app)
    expect(lastActions(app)[0].sequences.right).toMatchObject({ steps: [{ id: 'r1', duration: 95 }, { id: 'r2', duration: 240 }] })
  })
})

describe('mirroring a side', () => {
  it('shows the link live and saves it as a link', async () => {
    const app = await openWithActions([{ ...SWING, sequences: { right: SWING.sequences.right } }])
    const { editor } = app
    await editor.clickButton('Action Swing')
    await editor.clickButton('Left')
    await editor.clickButton('Mirror right')
    await editor.wait(50)
    expect(editor.hasText('Left mirrors right')).toBe(true)
    // Reflected about the centerline of the middle frame.
    expect(guide(app)).toEqual([
      { image: HERO_IMAGE, source: [16, 16, 20, 16], target: [12, 16, 20, 16], isMirrored: true },
      { image: '/assets/31.png', source: [48, 0, 11, 5], target: [9, 22, 11, 5], isMirrored: true },
    ])

    await editor.clickButton('Edit right')
    await editor.clickButton('Held art')
    await type('Held art X', '14')
    await editor.clickButton('Left')
    expect(guide(app)[1].target).toEqual([7, 22, 11, 5])
    await save(app)
    expect(lastActions(app)[0].sequences.left).toEqual({ mirrorOf: 'right' })
  })

  it('unlinks into own steps that look the same', async () => {
    const app = await openWithActions([SWING])
    const { editor } = app
    await editor.clickButton('Action Swing')
    await editor.clickButton('Left')
    await editor.wait(50)
    const linked = guide(app).map((call) => ({ ...call }))
    await editor.clickButton('Unlink')
    expect(guide(app)).toEqual(linked)

    await type('Step duration', '200')
    await save(app)
    const { left, right } = lastActions(app)[0].sequences as Record<string, { steps: Array<{ id: string; duration: number }> }>
    expect(right).toEqual(SWING.sequences.right)
    expect(left.steps.map(({ duration }) => duration)).toEqual([200, 120])
    expect(left.steps.map(({ id }) => id)).not.toContain('r1')
  })

  it.each([['Left', 'Right'], ['Right', 'Left'], ['Up', 'Down'], ['Down', 'Up']])('TESS-417: lets %s mirror %s, also after reopening', async (side, other) => {
    const [facing, source] = [side.toLowerCase(), other.toLowerCase()]
    const states = [IDLE, WALK]
    const app = await openWithActions([{ ...SWING, sequences: { [source]: SWING.sequences.right } }], states)
    const { editor, dialog, api } = app
    const show = async (name: string) => {
      await editor.clickButton(name)
      await editor.wait(50)
    }
    await editor.clickButton('Action Swing')
    await show(other)
    expect(editor.hasButton(`Mirror ${facing}`)).toBe(false)
    await show(side)
    await editor.clickButton(`Mirror ${source}`)
    await show(other)
    expect(editor.hasButton(`Mirror ${facing}`)).toBe(false)
    await save(app)
    expect(lastActions(app)[0].sequences).toEqual({ [source]: SWING.sequences.right, [facing]: { mirrorOf: source } })
    expect(api.requests<TilesetRequest>(UPDATE).at(-1)!.metadata).toMatchObject({ states })

    await dialog.openEdit('Hero')
    await editor.clickButton('Action Swing')
    await show(side)
    // The pose is 20×16 px and the art 11×5 px at 12,6. The middle frame starts at 16,16.
    const expected = side === 'Up' || side === 'Down'
      ? [{ target: [16, 16, 20, 16], isUpsideDown: true }, { target: [28, 21, 11, 5], isUpsideDown: true }]
      : [{ target: [12, 16, 20, 16], isMirrored: true }, { target: [9, 22, 11, 5], isMirrored: true }]
    expect(guide(app)).toMatchObject(expected)
    await editor.clickButton('Unlink')
    expect(guide(app)).toMatchObject(expected)
    expect(editor.hasButton(`Mirror ${source}`)).toBe(true)
  })

  it('TESS-417: offers a mirror only while the other side has artwork', async () => {
    const app = await openWithActions([])
    const { editor, dialog } = app
    await addAction(app, 'Swing')
    await editor.clickButton('Add step')
    await editor.clickButton('Up')
    expect(editor.hasButton('Mirror down')).toBe(false)
    await editor.clickButton('Down')
    await dialog.clickSheet([5, 5])
    await editor.clickButton('Up')
    expect(editor.hasButton('Mirror down')).toBe(true)
    await editor.clickButton('Down')
    await editor.clickButton('Remove pose')
    await editor.clickButton('Up')
    expect(editor.hasButton('Mirror down')).toBe(false)
  })

  it('asks before it replaces own steps', async () => {
    const app = await openWithActions([{ ...SWING, sequences: { ...SWING.sequences, left: { steps: [{ id: 'l1', duration: 50, body: null, parts: [] }] } } }])
    await app.editor.clickButton('Action Swing')
    await app.editor.clickButton('Left')
    await app.editor.clickButton('Mirror right')
    expect(app.editor.hasText('Left mirrors right')).toBe(false)
    await app.editor.clickButton('Replace 1 step?')
    expect(app.editor.hasText('Left mirrors right')).toBe(true)
  })
})

it('reports held art of a deleted sprite and keeps it', async () => {
  const lost = structuredClone(SWING)
  if ('steps' in lost.sequences.right!) lost.sequences.right.steps[0].parts[0].spriteId = 999
  const app = await openWithActions([lost])
  const row = required(document.querySelector('button[aria-label="Action Swing"]'), 'Swing')
  expect(row.textContent).toBe('Swing')
  await act(async () => { row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })) })
  await app.editor.wait(500)
  expect(document.querySelector('[role="tooltip"]')?.textContent).toBe('Held art of a deleted sprite')
  await act(async () => { row.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })) })
  await app.editor.clickButton('Action Swing')
  await app.editor.clickButton('Right')
  await app.editor.wait(50)
  expect(app.editor.hasText('Sprite was deleted')).toBe(true)
  expect(guide(app).map(({ image }) => image)).toEqual([HERO_IMAGE])
  await save(app)
  expect(lastActions(app)).toEqual([lost])
})

it('discards an action after asking', async () => {
  const app = await openEdit()
  await addAction(app, 'Swing')
  await app.editor.clickButton('Cancel')
  expect(app.editor.openDialogs()).toContain('Discard changes?')
  await app.editor.clickButton('Discard')
  await app.editor.wait(500)
  await app.dialog.openEdit('Hero')
  expect(app.editor.hasButton('Action Swing')).toBe(false)
  expect(app.api.requests(UPDATE)).toEqual([])
})

describe('states with the old tag "attack"', () => {
  const LEGACY = makeState('attack_left', [makeFrame(16, 16, { duration: 70, offsetX: 2 }), makeFrame(32, 16)])

  it('are not offered as a preset any more', async () => {
    const { editor } = await openEdit()
    await editor.clickButton('Add state')
    expect(editor.hasText('walk')).toBe(true)
    expect(editor.hasText('attack')).toBe(false)
  })

  it('stay editable states and create no action', async () => {
    const app = await openEdit([IDLE, LEGACY])
    await save(app)
    const metadata = () => app.api.requests<TilesetRequest>(UPDATE).at(-1)!.metadata
    expect(metadata()).toMatchObject({ states: [IDLE, LEGACY] })
    expect(metadata()).not.toHaveProperty('actions')

    await app.dialog.openEdit('Hero')
    await app.dialog.selectState('attack_left')
    await app.dialog.changeSetting('Duration', '90')
    await save(app)
    expect(metadata()).toMatchObject({ states: [IDLE, { ...LEGACY, frames: [{ ...LEGACY.frames[0], duration: 90 }, LEGACY.frames[1]] }] })
  })
})
