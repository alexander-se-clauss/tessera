import { act } from 'react'
import type { SpriteFrame, SpriteState } from '../../sprites/types/sprite'
import type { SpriteAction } from '../../model/spriteActions'
import type { Tileset } from '../../model/types'
import { commonParent, ownStyle, required } from './elements'
import { HERO_ID, makeTileset, type EditorData } from './fixtures'
import { stubCanvas } from './canvasStub'
import { renderEditor, type EditorDriver } from './renderEditor'

type Point = readonly [x: number, y: number]

export const HERO_IMAGE = `/assets/${HERO_ID}.png`

export function makeFrame(x: number, y: number, overrides: Partial<SpriteFrame> = {}): SpriteFrame {
  return {
    col: 0, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0,
    pixelX: x, pixelY: y, pixelW: 16, pixelH: 16, duration: 150,
    ...overrides,
  }
}

export function makeState(name: string, frames: SpriteFrame[], tag = name.split('_')[0]): SpriteState {
  return { id: `state-${name}`, name, tag: tag as SpriteState['tag'], frames }
}

/** Replaces the default sprite "Hero" of the project. */
export function setHero(data: EditorData, hero: Tileset, ...others: Tileset[]) {
  data.tilesets = [...data.tilesets.filter((tileset) => tileset.id !== HERO_ID), hero, ...others]
}

/** A sprite sheet with 16x16 px frames, by default 4 columns and 2 rows. */
export function makeSprite(id: number, name: string, states: SpriteState[], { columns = 4, rows = 2, blockedColors = [] as string[], actions = [] as SpriteAction[] } = {}) {
  return makeTileset(id, name, 0, {
    assetType: 'character',
    columns,
    rows,
    metadata: { kind: 'sprite', states, ...(actions.length > 0 && { actions }), blockedColors, baseFrameWidth: 16, baseFrameHeight: 16 },
  })
}

/** Controls the sprite dialog. Points on the sheet are pixels of the image. */
export function createSpriteDialogDriver(editor: EditorDriver) {
  const dialog = () => required([...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1), 'open dialog')

  const dispatch = (target: Element, event: Event) => act(async () => { target.dispatchEvent(event) })
  const mouse = (target: Element, type: string, init: MouseEventInit = {}) =>
    dispatch(target, new MouseEvent(type, { bubbles: true, cancelable: true, ...init }))

  const caption = (text: string) => required(
    [...dialog().querySelectorAll('p')].find((element) => element.textContent === text),
    `caption "${text}"`,
  )

  // ── States ─────────────────────────────────────────────────────────────
  /** Each state shows its number of frames, e.g. "2f". */
  const stateRows = () => [...dialog().querySelectorAll('p')].filter((element) => /^\d+f$/.test(element.textContent ?? '')).map((element) => element.parentElement!)
  const stateRow = (name: string) => required(stateRows().find((row) => row.querySelector('p')?.textContent === name), `state "${name}"`)

  const activeStateName = () => required(commonParent(caption('State preview'), caption('Animation')).querySelector('p'), 'name of the active state')

  // ── Frame settings ─────────────────────────────────────────────────────
  type Setting = 'Duration' | 'Offset X' | 'Offset Y'
  const settingIndex = (name: Setting) => ['Duration', 'Offset X', 'Offset Y'].indexOf(name)
  const setting = (name: Setting) => required(dialog().querySelectorAll<HTMLInputElement>('input[type="number"]')[settingIndex(name)], name)
  const timeline = () => [...dialog().querySelectorAll('button[aria-label]')].filter((button) => /^Frame \d+$/.test(button.getAttribute('aria-label')!))

  // ── Sheet ──────────────────────────────────────────────────────────────
  const sheetImage = () => required(dialog().querySelector('img[alt="sprite sheet"]'), 'sprite sheet')
  const viewport = () => sheetImage().parentElement!.parentElement!
  const overlays = () => [...viewport().lastElementChild!.children].map((element) => {
    const [x, y, width, height] = ['left', 'top', 'width', 'height'].map((property) => parseFloat(ownStyle(element, property)))
    // Only frames show their number.
    return { element, x, y, width, height, isFrame: element.textContent !== '', clickable: ownStyle(element, 'pointer-events') !== 'none' }
  })

  function sheetPosition() {
    const container = sheetImage().parentElement!
    return {
      left: parseFloat(ownStyle(container, 'left')),
      top: parseFloat(ownStyle(container, 'top')),
      zoom: Number(/scale\((.+)\)/.exec(ownStyle(container, 'transform'))?.[1]),
    }
  }

  /** Mouse position of an image pixel with the current zoom and pan. */
  function toClient([x, y]: Point): MouseEventInit {
    const { left, top, zoom } = sheetPosition()
    return { clientX: left + x * zoom, clientY: top + y * zoom }
  }

  /** The element that receives the mouse there: a frame of the active state, or the sheet. */
  const elementAt = ([x, y]: Point) => overlays().findLast((overlay) => (
    overlay.clickable && x >= overlay.x && x < overlay.x + overlay.width && y >= overlay.y && y < overlay.y + overlay.height
  ))?.element ?? viewport()

  const format = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => `${x},${y} ${width}x${height}`

  async function sheetMouse(type: string, point: Point, init: MouseEventInit = {}) {
    await mouse(elementAt(point), type, { ...toClient(point), ...init })
  }

  async function drag(...points: Point[]) {
    // Positions are fixed before the drag, because panning moves the sheet.
    const positions = points.map(toClient)
    const pressed = elementAt(points[0])
    await mouse(pressed, 'mousedown', positions[0])
    for (const [index, point] of points.entries()) {
      if (index > 0) await mouse(elementAt(point), 'mousemove', positions[index])
    }
    const released = elementAt(points.at(-1)!)
    await mouse(released, 'mouseup', positions.at(-1))
    await mouse(pressed === released ? pressed : viewport(), 'click', positions.at(-1))
  }

  return {
    openImport: async () => { await editor.openMenu('Assets', 'Import Sprite…'); await editor.wait(500) },
    openEdit: async (name: string) => {
      await editor.openMenu('Assets', 'Edit Sprite…')
      await editor.clickText(name)
      await editor.wait(500)
    },
    async chooseFile(file: File) {
      const input = required(dialog().querySelector<HTMLInputElement>('input[type="file"]'), 'file field')
      Object.defineProperty(input, 'files', { configurable: true, value: [file] })
      await dispatch(input, new Event('change', { bubbles: true }))
      await editor.wait(50)
    },
    fieldValue(label: string) {
      const element = required([...dialog().querySelectorAll('label')].find((candidate) => candidate.textContent === label), label)
      return (document.getElementById(element.htmlFor) as HTMLInputElement).value
    },
    isEnabled: (button: string) => !(required(
      [...document.querySelectorAll('button')].findLast((candidate) => candidate.textContent === button),
      `button "${button}"`,
    ) as HTMLButtonElement).disabled,
    pressEscape: () => dispatch(dialog(), new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })),
    async clickBeside() {
      const container = required(dialog().closest('.MuiDialog-container'), 'area beside the dialog')
      await mouse(container, 'mousedown')
      await mouse(container, 'click')
    },
    error: () => dialog().querySelector('[role="alert"]')?.textContent ?? null,

    /** The whole paragraph that contains this text. */
    textWith: (text: string) => required([...dialog().querySelectorAll('.MuiTypography-root')].findLast((element) => element.textContent?.includes(text)), `text with "${text}"`).textContent,

    /** The reason beside "Next" why it is disabled. */
    blocker: () => dialog().querySelector('[role="status"]')?.textContent ?? null,

    // States
    stateMessage: (name: string) => stateRow(name).querySelector('span.MuiTypography-root')?.textContent ?? null,
    /** Name and number of frames of each state, e.g. "idle 2f". */
    states: () => stateRows().map((row) => [...row.querySelectorAll('p')].map((text) => text.textContent).join(' ')),
    activeState: () => activeStateName().textContent,
    buttonsBesideActiveState: () => [...activeStateName().parentElement!.querySelectorAll('button')].map((button) => button.getAttribute('aria-label') ?? button.textContent),
    selectState: async (name: string) => { await mouse(stateRow(name), 'click') },
    canDeleteState: (name: string) => stateRow(name).querySelector('button') !== null,
    deleteState: async (name: string) => { await mouse(required(stateRow(name).querySelector('button'), `delete button of "${name}"`), 'click') },
    rightClickState: async (name: string) => { await mouse(stateRow(name), 'contextmenu', { button: 2 }) },
    async typeStateName(name: string) {
      const input = required(document.querySelector<HTMLInputElement>('input[placeholder="State name"]'), 'state name')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, name)
      await dispatch(input, new Event('input', { bubbles: true }))
    },

    // Frame settings
    setting: (name: Setting) => setting(name).value,
    async changeSetting(name: Setting, value: string) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(setting(name), value)
      await dispatch(setting(name), new Event('input', { bubbles: true }))
    },
    /** Clears the focus of a setting. */
    leaveSetting: (name: Setting) => dispatch(setting(name), new FocusEvent('focusout', { bubbles: true })),
    leaveField: (label: string) => {
      const element = required([...dialog().querySelectorAll('label')].find((candidate) => candidate.textContent === label), label)
      return dispatch(document.getElementById(element.htmlFor)!, new FocusEvent('focusout', { bubbles: true }))
    },
    stepSetting: async (name: Setting, direction: 'Up' | 'Down') => {
      const buttons = dialog().querySelectorAll(`button:has([data-testid="KeyboardArrow${direction}Icon"])`)
      await mouse(required(buttons[settingIndex(name)], `${direction} button of ${name}`), 'click')
    },
    selectFrame: async (number: number) => { await mouse(required(timeline()[number - 1], `frame ${number}`), 'click') },
    /** Number of the frame that is highlighted in the timeline. */
    selectedFrame: () => timeline().findIndex((frame) => frame.getAttribute('aria-pressed') === 'true') + 1,
    timelineCanvases: () => timeline().map((item) => item.querySelector('canvas')!),

    // Sheet
    /** Frames of the active state on the sheet, e.g. "16,0 16x16". */
    frames: () => overlays().filter((overlay) => overlay.isFrame && overlay.clickable).map(format),
    framesOfOtherStates: () => overlays().filter((overlay) => overlay.isFrame && !overlay.clickable).map(format),
    /** The rectangle shown while dragging. */
    selection: () => overlays().filter((overlay) => !overlay.isFrame).map(format)[0] ?? null,
    sheetMouse,
    /** A mouse event outside of the sheet, at the position of an image pixel. */
    windowMouse: (type: string, point: Point) => mouse(document.body, type, toClient(point)),
    drag,
    clickSheet: (point: Point) => drag(point),
    /** Position of the image in the dialog, e.g. "-8,-4 25%". */
    view() {
      const { left, top, zoom } = sheetPosition()
      return `${left},${top} ${zoom * 100}%`
    },
    wheel: async (deltaY: number) => { await dispatch(viewport(), new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })) },
  }
}

export const IDLE = makeState('idle', [makeFrame(0, 0), makeFrame(16, 0), makeFrame(32, 0)])
export const WALK = makeState('walk_down', [makeFrame(0, 16)])

type ImageOptions = Parameters<typeof stubCanvas>[0]

/** Opens the import of a sprite. The file "sheet.png" has 64x32 px. */
export async function openImport(options?: ImageOptions) {
  const app = await renderEditor()
  const canvas = stubCanvas({ ...options, sizes: { 'blob:sheet.png': { width: 64, height: 32 }, ...options?.sizes } })
  const dialog = createSpriteDialogDriver(app.editor)
  await dialog.openImport()
  return { ...app, canvas, dialog }
}

/** Opens the sprite "Hero" for editing. It has a 64x32 image. */
export async function openEdit(states: SpriteState[] = [IDLE, WALK], options?: ImageOptions, sprite?: Parameters<typeof makeSprite>[3]) {
  const app = await renderEditor({
    data: (data) => setHero(data, makeSprite(HERO_ID, 'Hero', states, sprite), makeSprite(31, 'Villain', [makeState('idle', [makeFrame(48, 0)])])),
  })
  const canvas = stubCanvas({ ...options, sizes: { [HERO_IMAGE]: { width: 64, height: 32 }, 'blob:sheet.png': { width: 64, height: 32 }, ...options?.sizes } })
  const dialog = createSpriteDialogDriver(app.editor)
  await dialog.openEdit('Hero')
  return { ...app, canvas, dialog }
}

/** Continues from the states step and saves. */
export async function save({ editor }: { editor: EditorDriver }) {
  await editor.clickButton('Next')
  await editor.clickButton('Save')
  await editor.wait(1000)
}
