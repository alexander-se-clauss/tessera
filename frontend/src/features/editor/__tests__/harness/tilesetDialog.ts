import { act } from 'react'
import type { SourceImage, TileGroup, TileRef, Tileset } from '../../model/types'
import { makePng, stubCanvas, type CanvasStub } from './canvasStub'
import { LABELS, closestWith, commonParent, ownStyle, required } from './elements'
import { makeComposedTileset, makeTileGroup, type EditorData } from './fixtures'
import type { MockApi } from './mockApi'
import { renderEditor, type EditorDriver } from './renderEditor'

type Point = readonly [x: number, y: number]

/** Long enough for menu and dialog transitions, requests and the reload after them. */
export const SETTLE_TIME = 500

export const OUTDOOR_ID = 40
export const CAVE_ID = 41
export const FURNITURE_ID = 42
export const PUT_GROUPS = `PUT /api/tilesets/${OUTDOOR_ID}/groups`

/**
 * Three tilesets made of single tiles:
 * - Outdoor: "Ground" (2x1, floor) with two tiles, "Walls" (1x1, wall) with one, and "Objects" (1x1, object) with one
 * - Cave: "Rocks" (1x1, wall) with one tile
 * - Furniture, an object tileset: "Chairs" (1x1) with one tile
 *
 * Tile IDs count the slots of a tileset from 1.
 */
export function addTilesets(data: EditorData, { outdoorGroups, outdoor }: { outdoorGroups?: TileGroup[]; outdoor?: Partial<Tileset> } = {}) {
  data.tilesets.push(
    makeComposedTileset(OUTDOOR_ID, 'Outdoor', ['0,0', '1,0', '2,0', '3,0'], outdoorGroups ?? [
      makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0', '1,0']),
      makeTileGroup('walls', 'Walls', 'wall', 1, 1, ['2,0']),
      makeTileGroup('objects', 'Objects', 'object', 1, 1, ['3,0']),
    ], outdoor),
    makeComposedTileset(CAVE_ID, 'Cave', ['0,0'], [makeTileGroup('rocks', 'Rocks', 'wall', 1, 1, ['0,0'])]),
    makeComposedTileset(FURNITURE_ID, 'Furniture', ['0,0'], [makeTileGroup('chairs', 'Chairs', 'object', 1, 1, ['0,0'])], { type: 'object' }),
  )
}

export type TilesetOptions = Parameters<typeof addTilesets>[1] & { sourceImages?: SourceImage[]; changeData?: (data: EditorData) => void; api?: (api: MockApi) => void; damaged?: string[]; knownError?: string; strict?: boolean }

/** Opens the editor with these tilesets. The source images "tiles.png" and "other.png" have 64x32 px. */
export async function setupTilesets({ api: configureApi, damaged, knownError, strict, sourceImages = [], changeData, ...tilesets }: TilesetOptions = {}) {
  const app = await renderEditor({ data: (data) => { addTilesets(data, tilesets); data.sourceImages.push(...sourceImages); changeData?.(data) }, api: configureApi, knownError, strict })
  const canvas = stubCanvas({ damaged })
  return { ...app, canvas, dialog: createTilesetDialogDriver(app.editor, canvas), ...readRequests(app.api) }
}

/** Opens "Import Tiles…" with a tileset. Requests from opening are not in `api.calls`. */
export async function openImport(options?: TilesetOptions, tileset = 'Outdoor') {
  const app = await setupTilesets(options)
  await app.dialog.openImport(tileset)
  app.api.calls.length = 0
  return app
}

/** Also chooses the source image "tiles.png". */
export async function openWithImage(options?: TilesetOptions) {
  const app = await openImport(options)
  await app.dialog.chooseFile(makePng('tiles.png'))
  return app
}

/** Closes the dialog and opens the tileset again. */
export async function reopen({ dialog }: { dialog: TilesetDialogDriver }, tileset = 'Outdoor') {
  await dialog.close()
  await dialog.openImport(tileset)
}

export const UNKNOWN_SOURCE = 'The position cannot be changed, because the source image is not known.'

/** The first tile of "Ground" has a second frame in the slot 4,0, which belongs to no group. */
export const ANIMATED_SLOTS: NonNullable<Tileset['tileMap']> = {
  '0,0': { animated: true, frameCount: 2, frameDuration: 200, frameSlots: [{ col: 0, row: 0 }, { col: 4, row: 0 }] },
  '4,0': {},
}

type OpenTileOptions = {
  group?: 'Ground' | 'Walls' | 'Objects'
  tab?: 'Pixels' | 'Collision' | 'Animation' | 'States' | 'Reactions'
  /** Settings of the tiles in "Ground", by tile ID. */
  settings?: Record<string, unknown>
  /** Settings of the tile in "Objects". */
  states?: Record<string, unknown>
  /** More data of the slots of the sheet, e.g. `ANIMATED_SLOTS`. */
  slots?: Tileset['tileMap']
  /** Leaves out the slot of the second tile. */
  sparse?: boolean
  objectsWidth?: number
  /** Shows the source image "tiles.png". Tests that do not click it are faster without. */
  hasImage?: boolean
  /** More sprites of the project. */
  sprites?: Tileset[]
}

/** Opens "Outdoor" with the first tile of a group selected. */
export async function openTile({ group = 'Ground', tab = 'Pixels', settings = {}, states = {}, slots, sparse = false, objectsWidth = 1, hasImage = true, sprites = [] }: OpenTileOptions = {}) {
  const app = await setupTilesets({
    changeData: (data) => { data.tilesets.push(...sprites) },
    outdoor: sparse || slots ? { tileMap: { '0,0': {}, ...(!sparse && { '1,0': {} }), '2,0': {}, '3,0': {}, ...slots } } : undefined,
    outdoorGroups: [
      makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0', '1,0'], { tileOverrides: settings }),
      makeTileGroup('walls', 'Walls', 'wall', 1, 1, ['2,0']),
      makeTileGroup('objects', 'Objects', 'object', objectsWidth, 1, ['3,0'], { tileOverrides: { 4: states } }),
    ],
  })
  await app.dialog.openImport('Outdoor')
  if (hasImage) await app.dialog.chooseFile(makePng('tiles.png'))
  if (group !== 'Ground') await app.dialog.selectGroup(group)
  await app.dialog.selectTile([0, 0])
  if (tab !== 'Pixels') await app.dialog.openTab(tab)
  app.api.calls.length = 0
  return app
}

type TileUploadSource = { imageId: number; x: number; y: number }
/** The request that replaces the pixels of a tile. */
export type TileUpload = { sourceImage?: string; tile: { source?: TileUploadSource; frames: Array<{ source?: TileUploadSource }> | null } & Record<string, unknown> }

type SavedGroup = Required<Pick<TileGroup, 'id' | 'name' | 'type' | 'solid' | 'tiles'>> & {
  tileRefs: TileRef[]
  metadata: Record<string, unknown> & { tileOverrides?: Record<string, Record<string, unknown>> }
}

function readRequests(api: MockApi) {
  const lastSave = () => {
    const groups = api.requests<SavedGroup[]>(PUT_GROUPS).at(-1)
    if (!groups) throw new Error('The groups were not saved')
    return groups
  }
  const savedGroup = (id: string) => {
    const group = lastSave().find((candidate) => candidate.id === id)
    if (!group) throw new Error(`Group "${id}" was not saved`)
    return group
  }
  return {
    /** Method and path of all requests that change data, oldest first. Stored source images are left out. */
    changes: () => api.calls.filter((call) => call.method !== 'GET' && !call.path.endsWith('/source-images')).map((call) => `${call.method} ${call.path}`),
    /** Groups of the last save with the slot and the position of each tile, e.g. "Ground floor 2x1: 0,0>0,0 1,0>1,0". */
    savedGroups: () => lastSave().map(({ name, type, metadata, tiles, tileRefs }) => (
      `${name} ${type} ${metadata.width}x${metadata.height}: ${tiles.map((slot, index) => `${slot}>${tileRefs[index].x},${tileRefs[index].y}${tileRefs[index].unplaced ? ' unplaced' : ''}`).join(' ')}`.trim()
    )),
    savedGroup,
    /** Settings of one tile in the last save. */
    savedSettings: (groupId: string, tileId: number) => savedGroup(groupId).metadata.tileOverrides?.[tileId],
  }
}

/** Controls the tileset dialog, which is opened with "Import Tiles…" or "Edit Tileset…". Points on the source image are its pixels. */
export function createTilesetDialogDriver(editor: EditorDriver, canvas: CanvasStub) {
  const dialog = () => required([...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1), 'open dialog')
  const all = (selector: string, root: Element = dialog()) => [...root.querySelectorAll<HTMLElement>(selector)]
  const caption = (text: string) => required(all('p').find((element) => element.textContent === text), `caption "${text}"`)

  const dispatch = (target: Element | Window, event: Event) => act(async () => { target.dispatchEvent(event) })
  const mouse = (target: Element | Window, type: string, init: MouseEventInit = {}) =>
    dispatch(target, new MouseEvent(type, { bubbles: true, cancelable: true, ...init }))

  async function click(target: Element) {
    await mouse(target, 'click')
    await editor.wait(SETTLE_TIME)
  }

  // ── Controls ───────────────────────────────────────────────────────────
  /** Tooltips label the button itself, or an element around a button that can be disabled. Other buttons have a text. */
  function labeledButton(label: string, index = 0) {
    const element = required([...all(`[aria-label="${label}"]`), ...all('button').filter((button) => button.textContent === label)][index], `button "${label}"`)
    return (element.matches('button') ? element : required(element.querySelector('button'), `button in "${label}"`)) as HTMLButtonElement
  }

  const tilesetSettings = () => document.querySelector('[data-testid="tileset-settings"]')
  const isTilesetSetting = (label: string) => label.startsWith('Tileset ')

  /** Shows the part of the dialog that has the control. */
  async function reveal(label: string) {
    if (isTilesetSetting(label) && !tilesetSettings()) await click(labeledButton('Tileset settings'))
    if (['W', 'H'].includes(label) && dialog().querySelector('[aria-label="Back to the group"]')) await click(labeledButton('Back to the group'))
  }

  /** The index is needed when several controls have the same label. They are counted from top to bottom. */
  const control = (label: string, index = 0) => required(
    all(LABELS, isTilesetSetting(label) ? required(tilesetSettings(), 'tileset settings') : dialog()).filter((element) => element.textContent === label)[index],
    `control "${label}" ${index}`,
  ).parentElement!
  const input = (label: string, index?: number) => required(control(label, index).querySelector('input'), `input "${label}"`)

  async function dispatchInput(target: HTMLInputElement, value: string) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(target, value)
    await dispatch(target, new Event('input', { bubbles: true }))
  }

  async function type(target: HTMLInputElement, value: string) {
    await dispatchInput(target, value)
    await editor.wait(SETTLE_TIME)
  }

  const checkbox = (label: string) => required(all('label').find((element) => element.textContent === label)?.querySelector('input'), `option "${label}"`)

  const combobox = (root: Element) => required(root.querySelector<HTMLElement>('[role="combobox"]'), 'select')
  const options = () => all('[role="option"]', required([...document.querySelectorAll('[role="listbox"]')].at(-1), 'open list'))

  async function choose(root: Element, option: string) {
    await mouse(combobox(root), 'mousedown')
    await click(required(options().find((element) => element.textContent === option), `option "${option}"`))
  }

  // ── Source image ───────────────────────────────────────────────────────
  const fileField = () => required(dialog().querySelector<HTMLInputElement>('input[type="file"]'), 'file field')
  const tilesetSelect = () => required(dialog().querySelector('[role="combobox"][aria-label="Tileset"]')?.parentElement, 'tileset')
  const groupRows = () => [...required(dialog().querySelector('[data-testid="groups"]'), 'groups').children]
  const groupName = (row: Element) => row.querySelector('p')!.textContent
  const sheet = () => required(dialog().querySelector('img'), 'source image').parentElement!
  const matrixFields = () => all('input[type="number"]', required(caption('Tiles per click').parentElement, 'matrix')) as HTMLInputElement[]

  const addButtonOfSelection = () => all('button').find((button) => /^Add to /.test(button.textContent ?? ''))

  function sheetPosition() {
    const image = sheet()
    return {
      left: parseFloat(ownStyle(image, 'left')),
      top: parseFloat(ownStyle(image, 'top')),
      zoom: Number(/scale\((.+)\)/.exec(ownStyle(image, 'transform'))?.[1]),
    }
  }

  function toClient([x, y]: Point): MouseEventInit {
    const { left, top, zoom } = sheetPosition()
    return { clientX: left + x * zoom, clientY: top + y * zoom }
  }

  /** Rectangles above the image: the selected regions, and the one below the pointer. */
  const overlays = (region: 'selected' | 'hovered') => [...sheet().querySelectorAll(`[data-region="${region}"]`)].map((element) => {
    const [left, top, width, height] = ['left', 'top', 'width', 'height'].map((property) => parseFloat(ownStyle(element, property)))
    return `${left},${top} ${width}x${height}`
  })

  // ── Layout ─────────────────────────────────────────────────────────────
  /** Slot of a tile on the tileset, or the position on a source image, e.g. "1,0" or "tiles.png@16,0". */
  function tileOn(element: Element | null) {
    if (!element) return '-'
    if (element.matches('img')) return element.getAttribute('src')
    const [image, position] = canvas.sectionsOn(element as HTMLCanvasElement).split(' ')
    if (image.startsWith('/assets/sources/')) return `${image.slice('/assets/sources/'.length)}@${position}`
    return position.split(',').map((value) => Number(value) / 16).join()
  }

  const layoutGrid = () => required(dialog().querySelector('[data-testid="layout"]'), 'layout')
  const layoutColumns = () => Number(/repeat\((\d+)/.exec(ownStyle(layoutGrid(), 'grid-template-columns'))?.[1])
  const layoutCell = ([x, y]: Point) => required(layoutGrid().children[y * layoutColumns() + x], `layout cell ${x},${y}`)
  const layoutTile = (point: Point) => required(layoutCell(point).querySelector('canvas'), `tile at ${point}`)

  const unplacedCells = () => [...dialog().querySelector('[data-testid="unplaced-tiles"]')?.children ?? []]

  // ── Context menu ───────────────────────────────────────────────────────
  const menu = () => [...document.body.children].find((element) => ownStyle(element, 'z-index') === '5000') ?? null
  const menuEntries = () => [...menu()?.children ?? []].filter((element) => element.textContent !== '')

  /** The first picture of the inspector, which is the smallest element with the tabs and their content. */
  function previewCanvas() {
    const tabs = required(dialog().querySelector('[role="tablist"]'), 'tabs')
    let inspector = tabs
    while (inspector.textContent === tabs.textContent) inspector = required(inspector.parentElement, 'tab content')
    return inspector.querySelector('canvas')
  }

  // ── Tile inspector ─────────────────────────────────────────────────────
  /** Both the pixel editor and the collision mask cover the tile with one element per pixel. */
  const pixel = ([x, y]: Point) => required(all('div').find((element) => element.childElementCount === 256), 'pixel grid').children[y * 16 + x]
  const isTinted = (element: Element) => !['', 'transparent', 'rgba(0, 0, 0, 0)'].includes(ownStyle(element, 'background-color'))

  /** The frames are the pictures in the row of the buttons "Add frame" and "Preview animation". */
  const frames = () => {
    const addButton = required(dialog().querySelector('[aria-label="Add frame"], [aria-label="Cancel adding a frame"]'), 'frame button')
    const previewButton = required(dialog().querySelector('[aria-label="Preview animation"], [aria-label="Stop preview"]'), 'preview button')
    return all('canvas, img', commonParent(addButton, previewButton)).map((picture) => picture.parentElement!)
  }
  const stateRows = () => all('p').filter((element) => /^(Default state|State \d+)$/.test(element.textContent ?? '')).map((element) => element.parentElement!)
  const stateField = (state: number, field: 'name' | 'x' | 'y') => {
    const row = stateRows()[state]
    if (field === 'name') return row.querySelector<HTMLInputElement>('input[placeholder="State name"]')
    const label = all('label', row).find((element) => element.textContent === field.toUpperCase())
    return closestWith(label, 'input')?.querySelector('input') ?? null
  }
  const absentBox = (row: Element) => required(row.querySelector<HTMLInputElement>('input[type="checkbox"]'), 'option "No sprite"')
  const isAbsent = (row: Element) => absentBox(row).checked
  const reactionRows = () => all('[role="group"][aria-label^="Reaction to"]')
  /** Buttons "Add" of the lists. */
  const addButton = (list: 'States' | 'Transitions' | 'Hit by an item') => required(caption(list).parentElement!.querySelector('button'), `add button of ${list}`)

  return {
    async openImport(tileset?: string) {
      await editor.openMenu('Assets', 'Import Tiles…')
      await editor.wait(SETTLE_TIME)
      if (tileset) await choose(tilesetSelect(), tileset)
    },
    async openEdit(tileset: string) {
      await editor.openMenu('Assets', 'Edit Tileset…')
      await click(caption(tileset))
    },
    selectGroup: async (name: string) => { await click(required(groupRows().find((row) => groupName(row) === name), `group "${name}"`)) },
    groups: () => groupRows().map((row) => groupName(row)),
    /** The tile that is shown for each group, e.g. "1,0". "-" is a group without tiles. */
    groupPictures: () => groupRows().map((row) => tileOn(row.querySelector('canvas, img'))),
    selectedGroup: () => groupRows().filter((row) => row.getAttribute('aria-current') === 'true').map(groupName)[0] ?? null,
    async close() {
      await click(labeledButton('Close'))
    },
    hasText: (text: string) => all('*').some((element) => element.textContent === text),
    error: () => dialog().querySelector('[role="alert"]')?.textContent ?? null,

    // Controls
    click: (label: string, index?: number) => click(labeledButton(label, index)),
    isEnabled: (label: string) => !labeledButton(label).disabled,
    isFieldEnabled: (label: string) => !input(label).disabled,
    hasControl: (label: string) => all(LABELS).some((element) => element.textContent === label),
    value: (label: string, index?: number) => {
      const select = control(label, index).querySelector('[role="combobox"]')
      return select ? select.textContent : input(label, index).value
    },
    type: async (label: string, value: string, index?: number) => {
      await reveal(label)
      await type(input(label, index), value)
    },
    openTilesetSettings: () => reveal('Tileset name'),
    closeTilesetSettings: async () => {
      await dispatch(input('Tileset name'), new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await editor.wait(SETTLE_TIME)
    },
    /** Types a new size of the group and applies it with Enter. Selects the group if a tile is selected. */
    async resize(label: 'W' | 'H', value: string) {
      await reveal(label)
      await dispatchInput(input(label), value)
      await dispatch(input(label), new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      await editor.wait(SETTLE_TIME)
    },
    choose: async (label: string, option: string, index?: number) => {
      await reveal(label)
      await choose(control(label, index), option)
    },
    /** Opens the list, reads it and closes it again. */
    async options(label: string, index?: number) {
      await mouse(combobox(control(label, index)), 'mousedown')
      const names = options().map((element) => element.textContent)
      await dispatch(required(document.activeElement, 'focused option'), new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await editor.wait(SETTLE_TIME)
      return names
    },
    pressKeyIn: async (label: string, key: string) => {
      await dispatch(input(label), new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      await editor.wait(SETTLE_TIME)
    },
    async leave(label: string) {
      // Only a focused field sends the event.
      await act(async () => { input(label).focus() })
      await act(async () => { input(label).blur() })
      await editor.wait(SETTLE_TIME)
    },

    // Source image
    async chooseFile(...files: File[]) {
      const field = fileField()
      Object.defineProperty(field, 'files', { configurable: true, value: files })
      await dispatch(field, new Event('change', { bubbles: true }))
      await editor.wait(SETTLE_TIME)
    },
    /** Stored images with their size, e.g. "tiles.png 64 x 32 px". Null if no list is shown. */
    storedImages: () => {
      const list = dialog().querySelector('[data-testid="source-images"]')
      return list && [...list.children].map((card) => all('span', card).map((line) => line.textContent).filter((text) => text && text !== 'No preview').join(' '))
    },
    chooseImage: (name: string) => click(labeledButton(`Use ${name}`)),
    /** Lets the browser fail to load the shown image, or the preview of a stored one. */
    failImage: async (name?: string) => { await dispatch(required((name ? labeledButton(`Use ${name}`) : dialog()).querySelector('img'), 'image'), new Event('error')) },
    selectedTileset: () => combobox(tilesetSelect()).textContent,
    selectTileset: (name: string) => choose(tilesetSelect(), name),
    async setMatrix(columns: number, rows: number) {
      await type(matrixFields()[0], String(columns))
      await type(matrixFields()[1], String(rows))
    },
    matrix: () => matrixFields().map((field) => field.value).join('x'),
    hoverSource: (point: Point) => mouse(sheet(), 'mousemove', toClient(point)),
    async clickSource(point: Point, options: MouseEventInit = {}) {
      const position = { ...toClient(point), ...options }
      await mouse(sheet(), 'mousedown', position)
      await mouse(sheet(), 'mouseup', position)
      await mouse(sheet(), 'click', position)
      await editor.wait(SETTLE_TIME)
    },
    async dragSource(from: Point, to: Point) {
      // Positions are fixed before the drag, because panning moves the image.
      const [start, end] = [toClient(from), toClient(to)]
      await mouse(sheet(), 'mousedown', start)
      await mouse(sheet(), 'mousemove', end)
      await mouse(sheet(), 'mouseup', end)
      await mouse(sheet(), 'click', end)
      await editor.wait(SETTLE_TIME)
    },
    /** The button that adds the selected regions, e.g. "Add to Ground". Null without a selection. */
    addAction: () => addButtonOfSelection()?.textContent ?? null,
    addSelected: async () => { await click(required(addButtonOfSelection(), 'button to add the selection')) },
    /** Cells that are highlighted because their tile was just added. */
    addedTiles: () => all('[data-added]').map((cell) => tileOn(cell.querySelector('canvas, img'))),
    /** Selected regions of the source image, e.g. "16,0 16x16". */
    selectedRegions: () => overlays('selected'),
    /** Marked regions of the image that are in a group, e.g. "active 16,0". */
    usedRegions: () => [...sheet().querySelectorAll('[data-used]')].map((mark) => mark.getAttribute('data-used')),
    hoveredRegion: () => overlays('hovered')[0] ?? null,
    /** Position of the source image, e.g. "-8,-4 25%". */
    view() {
      const { left, top, zoom } = sheetPosition()
      return `${left},${top} ${zoom * 100}%`
    },

    // Layout of the group
    /** Rows of the group: slots on the tileset, e.g. "0,0 | 1,0". "-" is an empty cell. */
    layout() {
      const cells = [...layoutGrid().children].map((cell) => tileOn(cell.querySelector('canvas, img')))
      const columns = layoutColumns()
      return Array.from({ length: cells.length / columns }, (_, row) => cells.slice(row * columns, (row + 1) * columns).join(' | '))
    },
    layoutTile,
    /** Slots of the tiles outside of the group size. */
    unplaced: () => unplacedCells().map((cell) => tileOn(cell.querySelector('canvas, img'))),
    selectUnplaced: async (index: number) => { await click(unplacedCells()[index]) },
    async dragUnplaced(index: number, to: Point) {
      await dispatch(required(unplacedCells()[index].querySelector('canvas'), 'unplaced tile'), new Event('dragstart', { bubbles: true }))
      await dispatch(layoutCell(to), new Event('drop', { bubbles: true }))
      await editor.wait(SETTLE_TIME)
    },
    selectTile: async (point: Point) => { await click(layoutCell(point)) },
    removeTile: async (point: Point) => { await click(required(layoutCell(point).querySelector('button'), 'remove button')) },
    /** Tiles with their own settings have a dot. */
    hasSettings: (point: Point) => layoutCell(point).querySelector('div') !== null,
    async dragTile(from: Point, to: Point) {
      await dispatch(layoutTile(from), new Event('dragstart', { bubbles: true }))
      await dispatch(layoutCell(to), new Event('drop', { bubbles: true }))
      await editor.wait(SETTLE_TIME)
    },

    // Context menu of a tile
    openTileMenu: (point: Point) => mouse(layoutCell(point), 'contextmenu', { button: 2 }),
    async longPress(point: Point, duration: number) {
      await dispatch(layoutCell(point), new Event('touchstart', { bubbles: true }))
      await editor.wait(duration)
      await dispatch(layoutCell(point), new Event('touchend', { bubbles: true }))
    },
    menu: () => menuEntries().map((element) => element.textContent),
    activeMenuEntry: () => menuEntries().findIndex(isTinted),
    clickMenu: async (entry: string) => { await click(required(menuEntries().find((element) => element.textContent === entry), `menu entry "${entry}"`)) },
    pressKey: (key: string) => dispatch(window, new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })),
    pressEscape: () => dispatch(dialog(), new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })),
    pressOutside: () => dispatch(document.body, new Event('pointerdown', { bubbles: true })),

    // Tile inspector
    openTab: async (name: 'Pixels' | 'Collision' | 'Animation' | 'States' | 'Reactions') => { await click(required(all('[role="tab"]').find((tab) => tab.textContent === name), `tab "${name}"`)) },
    selectedTab: () => dialog().querySelector('[role="tab"][aria-selected="true"]')?.textContent ?? null,
    tabs: () => all('[role="tab"]').map((tab) => tab.textContent),
    clickPixel: async (point: Point) => { await click(pixel(point)) },
    /** The pixel is deleted, or it is solid in the collision mask. */
    isMarked: (point: Point) => isTinted(pixel(point)),
    async paintMask(first: Point, ...others: Point[]) {
      await mouse(pixel(first), 'mousedown')
      let previous = first
      for (const point of others) {
        // React derives `mouseenter` from this event.
        await mouse(pixel(previous), 'mouseout', { relatedTarget: pixel(point) })
        previous = point
      }
      await mouse(window, 'mouseup')
      await editor.wait(SETTLE_TIME)
    },
    blockedColors: () => all('button').map((button) => button.textContent).filter((text) => /^#[0-9a-f]{6}$/.test(text ?? '')),
    clickText: async (text: string) => { await click(required(all('button').find((button) => button.textContent === text), `button "${text}"`)) },
    /** The large picture above the settings. */
    preview: () => tileOn(previewCanvas()),
    previewCanvas: () => required(previewCanvas(), 'preview'),

    // Animation
    frames: () => frames().map((frame) => tileOn(frame.querySelector('canvas, img'))),
    selectFrame: async (number: number) => { await click(frames()[number - 1]) },
    canDeleteFrame: (number: number) => frames()[number - 1].querySelector('button') !== null,
    deleteFrame: async (number: number) => { await click(required(frames()[number - 1].querySelector('button'), `delete button of frame ${number}`)) },

    /** Returns while the first frame is shown. `click` would wait too long. */
    startPreview: () => mouse(labeledButton('Preview animation'), 'click'),

    // States
    async toggleStateful() {
      await mouse(checkbox('Stateful object'), 'click')
      await editor.wait(SETTLE_TIME)
    },
    /** Name, sprite, position on the source image if known, and collision of each state, e.g. "Closed 3,0 Solid", "Lit 4,0 @16,0 Solid" or "Open absent". */
    states: () => stateRows().map((row, index) => (isAbsent(row) ? `${stateField(index, 'name')!.value} absent` : [
      stateField(index, 'name')!.value,
      tileOn(row.querySelector('canvas, img')),
      ...(stateField(index, 'x') ? [`@${stateField(index, 'x')!.value},${stateField(index, 'y')!.value}`] : []),
      combobox(row).textContent,
    ].join(' '))),
    toggleAbsent: async (state: number) => {
      await mouse(absentBox(stateRows()[state - 1]), 'click')
      await editor.wait(SETTLE_TIME)
    },
    /** Changes an option with a checkbox. */
    async toggleOption(label: string) {
      await mouse(checkbox(label), 'click')
      await editor.wait(SETTLE_TIME)
    },
    isChecked: (label: string) => checkbox(label).checked,
    addState: () => click(addButton('States')),
    typeInState: async (state: number, field: 'name' | 'x' | 'y', value: string) => type(required(stateField(state - 1, field), `${field} of state ${state}`), value),
    chooseStateCollision: (state: number, option: string) => choose(stateRows()[state - 1], option),
    pickStateSprite: async (state: number) => { await click(required(stateRows()[state - 1].querySelector('[aria-label="Assign tile"], [aria-label="Replace tile"], [aria-label="Cancel choosing a tile"]'), 'sprite slot')) },
    /** Contact tag and reaction of each row, e.g. "blade Take damage" or "fire Switch state Burnt". */
    reactions: () => reactionRows().map((row) => [
      row.querySelector('input')!.value, ...all('[role="combobox"]:not(input)', row).map((element) => element.textContent),
    ].join(' ')),
    addReaction: () => click(addButton('Hit by an item')),
    typeTag: async (reaction: number, value: string) => type(required(reactionRows()[reaction - 1]?.querySelector('input'), `tag ${reaction}`), value),
    chooseReaction: (reaction: number, option: string) => choose(control('Reaction', reaction - 1), option),
    chooseIn: (label: string, option: string) => choose(control(label), option),
    typeEffectOffset: async (axis: 'X' | 'Y', value: string) => type(required(dialog().querySelector<HTMLInputElement>(`[aria-label="Effect offset ${axis}"]`), `effect offset ${axis}`), value),
    /** Sections of sprites on the preview of the destruction effect. Null without a preview. */
    effectPreview: () => {
      const preview = dialog().querySelector<HTMLCanvasElement>('canvas[aria-label="Destruction effect"]')
      return preview && canvas.sectionsOn(preview)
    },
    typeHitPoints: async (value: string) => type(input('Hit points'), value),
    addTransition: () => click(addButton('Transitions')),
    canAddTransition: () => !addButton('Transitions').disabled,
    deleteTransition: async (number: number) => { await click(required(closestWith(control('From', number - 1), 'button')?.querySelector('button'), `delete button of transition ${number}`)) },
  }
}

export type TilesetDialogDriver = ReturnType<typeof createTilesetDialogDriver>
