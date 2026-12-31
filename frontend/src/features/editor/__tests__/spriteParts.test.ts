// @vitest-environment happy-dom
import { act } from 'react'
import { expect, it } from 'vitest'
import type { SpriteState } from '../model/sprite'
import type { SpriteAction } from '../model/spriteActions'
import type { TilesetRequest } from '../tilesets'
import { required } from './harness/elements'
import { HERO_ID } from './harness/fixtures'
import { HERO_IMAGE, IDLE, makeFrame, makeState, openEdit, save } from './harness/spriteDialog'

const VILLAIN = 31
const VILLAIN_IMAGE = '/assets/31.png'

type App = Awaited<ReturnType<typeof openEdit>>

const lastSaved = ({ api }: App) => api.requests<TilesetRequest>(`PUT /api/tilesets/${HERO_ID}`).at(-1)!.metadata as { states: SpriteState[]; actions?: SpriteAction[] }

async function type(label: string, value: string) {
  const input = required(document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`), label)
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  await act(async () => { input.dispatchEvent(new Event('input', { bubbles: true })) })
}

const partButtons = (name: string) => [...document.querySelectorAll('[role="group"][aria-label="Parts"] button')].map((button) => button.getAttribute('aria-label')).filter((label) => label?.startsWith(name))

it('TESS-525: builds a frame of a state from pictures of two sprites', async () => {
  const app = await openEdit([IDLE])
  const { editor, dialog, canvas } = app
  await editor.clickButton('Parts')
  await dialog.clickSheet([20, 20])
  await type('Part X', '-6')
  await editor.clickButton('Behind')
  await editor.clickButton('Add part')
  await editor.chooseInDialog('Villain')
  await editor.wait(50)
  await dialog.clickSheet([52, 5])
  await type('Part X', '10')
  await type('Part Y', '-5')
  await editor.clickButton('Flip part vertically')
  expect(partButtons('Part')).toEqual(['Part 1', 'Part 2'])

  await editor.clickButton('Frame')
  await type('Place X', '1')
  await editor.wait(50)
  // The thumbnail is as large as the picture: it starts at -6,-5.
  expect(canvas.drawnOn(dialog.timelineCanvases()[0])).toEqual([
    { image: HERO_IMAGE, source: [16, 16, 16, 16], target: [0, 5, 16, 16] },
    { image: HERO_IMAGE, source: [0, 0, 16, 16], target: [7, 5, 16, 16] },
    { image: VILLAIN_IMAGE, source: [48, 0, 16, 16], target: [16, 0, 16, 16], isUpsideDown: true },
  ])
  // Picking parts changed neither the number of frames nor the other frames.
  await save(app)
  const [idle] = lastSaved(app).states
  expect(idle.frames.slice(1)).toEqual(IDLE.frames.slice(1))
  expect(idle.frames[0]).toMatchObject({ ...IDLE.frames[0], placeX: 1, parts: [
    { spriteId: null, frame: { pixelX: 16, pixelY: 16 }, offsetX: -6, offsetY: 0, order: 'back' },
    { spriteId: VILLAIN, frame: { pixelX: 48, pixelY: 0 }, offsetX: 10, offsetY: -5, order: 'front', flipY: true },
  ] })

  // It is complete after reopening, and nothing changes without an edit.
  await dialog.openEdit('Hero')
  await editor.wait(50)
  expect(canvas.drawnOn(dialog.timelineCanvases()[0])).toHaveLength(3)
  await editor.clickButton('Parts')
  await editor.clickButton('Part 2')
  await editor.clickButton('Remove part')
  await editor.clickButton('Remove part')
  await editor.clickButton('Frame')
  await type('Duration', '90')
  await save(app)
  expect(lastSaved(app).states[0].frames[0]).toEqual({ ...IDLE.frames[0], placeX: 1, duration: 90 })
})

it('TESS-525: a linked direction shows the parts mirrored and keeps them after unlinking', async () => {
  const part = { spriteId: VILLAIN, frame: makeFrame(48, 0, { pixelW: 6 }), offsetX: 13, offsetY: 2, order: 'front' as const }
  const right = makeState('walk_right', [makeFrame(0, 16, { parts: [part] })])
  const app = await openEdit([IDLE, right, { ...makeState('walk_left', []), mirrorOf: right.id }])
  await app.dialog.selectState('walk')
  await app.editor.clickButton('Left')
  await app.editor.wait(50)
  const shown = () => app.canvas.drawnOn(app.dialog.timelineCanvases()[0])
  const mirrored = [
    { image: HERO_IMAGE, source: [0, 16, 16, 16], target: [3, 0, 16, 16], isMirrored: true },
    { image: VILLAIN_IMAGE, source: [48, 0, 6, 16], target: [0, 2, 6, 16], isMirrored: true },
  ]
  expect(shown()).toEqual(mirrored)
  await app.editor.clickButton('Unlink')
  await app.editor.wait(50)
  expect(shown()).toEqual(mirrored)
  await save(app)
  expect(lastSaved(app).states[2].frames).toMatchObject([{ flipX: true, parts: [{ spriteId: VILLAIN, offsetX: -3, offsetY: 2, order: 'front', flip: true }] }])
})

it('TESS-525: a step of an action gets more parts beside its held art', async () => {
  const first = { spriteId: null, frame: makeFrame(16, 0), offsetX: 12, offsetY: 0, order: 'front' as const }
  const swing: SpriteAction = { id: 'swing', name: 'Swing', sequences: { right: { steps: [{ id: 'r', duration: 80, body: makeFrame(0, 0), parts: [first] }] } } }
  const app = await openEdit([IDLE], undefined, { actions: [swing] })
  const { editor, dialog } = app
  await editor.clickButton('Action Swing')
  await editor.clickButton('Right')
  await editor.clickButton('Held art')
  await editor.clickButton('Add held art')
  await dialog.clickSheet([36, 5])
  // With several parts, a pick replaces the selected one instead of starting a step.
  await dialog.clickSheet([52, 5])
  expect(partButtons('Held art')).toEqual(['Held art 1', 'Held art 2'])
  expect(document.querySelectorAll('button[aria-label^="Step "]')).toHaveLength(1)
  await editor.clickButton('Move backward')
  await save(app)
  expect(lastSaved(app).actions![0].sequences.right).toMatchObject({ steps: [{ id: 'r', parts: [{ frame: { pixelX: 48 } }, first] }] })
})

it('TESS-525: a part outside of the image blocks saving', async () => {
  const part = (spriteId: number | null, x: number) => ({ spriteId, frame: makeFrame(x, 0), offsetX: 0, offsetY: 0, order: 'front' as const })
  const outside = await openEdit([makeState('idle', [makeFrame(0, 0, { parts: [part(null, 80)] })])])
  expect(outside.dialog.blocker()).toBe('idle: Frame 1 is outside the image')
})

it('TESS-525: names a part of a deleted sprite and keeps it', async () => {
  const lost = makeState('idle', [makeFrame(0, 0, { parts: [{ spriteId: 999, frame: makeFrame(0, 0), offsetX: 0, offsetY: 0, order: 'front' }] })])
  const app = await openEdit([lost])
  expect(app.dialog.blocker()).toBeNull()
  expect(app.editor.hasText('Sprite was deleted')).toBe(true)
  await type('Duration', '90')
  await save(app)
  expect(lastSaved(app).states[0].frames).toEqual([{ ...lost.frames[0], duration: 90 }])
})
