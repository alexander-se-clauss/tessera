import { __unsafe_useEmotionCache as useEmotionCache } from '@emotion/react'
import { configureStore } from '@reduxjs/toolkit'
import { act, createElement, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { expect, onTestFinished, vi } from 'vitest'
import { appRoutes } from '../../../../app/routes'
import { authApi } from '../../../auth/api/authApi'
import { authReducer, setCredentials } from '../../../auth/model/authSlice'
import { editorApi } from '../../api/editorApi'
import { editorReducer, setActiveProjectId } from '../../model/editorSlice'
import { recentProjectsReducer } from '../../model/recentProjectsSlice'
import type { LayerType, MapLayer } from '../../model/types'
import { ownStyle, required } from './elements'
import { makeEditorData, PROJECT_ID, type EditorData } from './fixtures'
import { createMockApi, TEST_TOKEN, TEST_USER, type MockApi } from './mockApi'

export const AUTOSAVE_DELAY = 800

/** Long enough for loading and for an autosave that should not happen. */
const IDLE_TIME = 1000
const TIME_STEP = 10

type RenderEditorOptions = {
  /** Changes the default data before the editor loads it. */
  data?: (data: EditorData) => void
  /** Configures delays and errors before the editor loads. */
  api?: (api: MockApi) => void
  /** Start of a console error that a known bug causes. The test fails if the error does not appear. */
  knownError?: string
  /** Like the dev server: React calls updaters and effects twice to find side effects. */
  strict?: boolean
}

// Same reducers and middleware as `app/store.ts`, which only exports a shared instance.
export function createTestStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      editor: editorReducer,
      recentProjects: recentProjectsReducer,
      [authApi.reducerPath]: authApi.reducer,
      [editorApi.reducerPath]: editorApi.reducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(authApi.middleware, editorApi.middleware),
  })
}

type StyleCache = ReturnType<typeof useEmotionCache>

/** Hands over the cache that holds the styles of all MUI components. */
function StyleCacheReader({ onRead }: { onRead: (cache: StyleCache) => void }) {
  onRead(useEmotionCache())
  return null
}

/**
 * Removes the styles of the test. They would stay in the document for all later files of the worker, and every tooltip
 * and menu searches all of them.
 */
function removeStyles(cache: StyleCache) {
  cache?.sheet.flush()
  if (cache) Object.assign(cache, { inserted: {}, registered: {} })
}

/**
 * Opens the app on the editor with a project loaded. Uses fake timers, and cleans up when the test ends.
 * The editor is idle afterwards. Requests from loading are not in `api.calls`.
 */
export async function renderEditor({ data: changeData, api: configureApi, knownError, strict = false }: RenderEditorOptions = {}) {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const consoleError = vi.spyOn(console, 'error')

  const data = makeEditorData()
  changeData?.(data)
  const api = createMockApi(data)
  configureApi?.(api)
  vi.stubGlobal('fetch', api.fetch)

  const store = createTestStore()
  store.dispatch(setCredentials({ token: TEST_TOKEN, user: TEST_USER }))
  store.dispatch(setActiveProjectId(PROJECT_ID))

  // The user came from the project list.
  const router = createMemoryRouter(appRoutes, { initialEntries: ['/projects', '/dashboard'], initialIndex: 1 })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  let styleCache: StyleCache = null
  onTestFinished(async () => {
    // Unmounting saves the map. That request must not reach the next test.
    await act(async () => root.unmount())
    await vi.advanceTimersByTimeAsync(IDLE_TIME)
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    const errors = consoleError.mock.calls.map((call) => call.map(String).join(' '))
    consoleError.mockRestore()
    document.body.replaceChildren()
    removeStyles(styleCache)
    localStorage.clear()
    expect(api.unhandled, 'requests without a mock').toEqual([])
    expect(errors.filter((error) => !knownError || !error.startsWith(knownError)), 'console errors').toEqual([])
    if (knownError) expect(errors, 'known console error').not.toEqual([])
  })

  await act(async () => {
    const app = createElement(Provider, {
      store,
      children: [
        createElement(StyleCacheReader, { key: 'styles', onRead: (cache) => { styleCache = cache } }),
        createElement(RouterProvider, { key: 'app', router }),
      ],
    })
    root.render(strict ? createElement(StrictMode, null, app) : app)
  })

  const editor = createEditorDriver(container)
  await editor.wait(IDLE_TIME)
  expect(api.calls.filter((call) => call.method !== 'GET'), 'changes without an edit').toEqual([])
  api.calls.length = 0
  return {
    api,
    store,
    editor,
    path: () => router.state.location.pathname,
    /** The back button of the browser. */
    goBack: () => act(async () => { await router.navigate(-1) }),
  }
}

type Point = readonly [x: number, y: number]

function createEditorDriver(container: HTMLElement) {
  let pointerTarget: Element | null = null
  let pressedTarget: Element | null = null

  /** Advances in small steps, because React renders only after `act`. Otherwise timers would run on with outdated state. */
  async function wait(ms: number) {
    for (let remaining = ms; remaining > 0; remaining -= TIME_STEP) {
      await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(remaining, TIME_STEP)) })
    }
  }

  const dispatch = (target: Element | Window, event: Event) => act(async () => { target.dispatchEvent(event) })

  const mouse = (target: Element, type: string, init: MouseEventInit = {}) =>
    dispatch(target, new MouseEvent(type, { bubbles: true, cancelable: true, ...init }))

  const all = (selector: string) => [...document.body.querySelectorAll<HTMLElement>(selector)]

  const cell = ([x, y]: Point) => required(container.querySelector<HTMLElement>(`[data-cx="${x}"][data-cy="${y}"]`), `cell ${x},${y}`)

  /** Tiles of the palette from top to bottom. The preview in the inspector has the name of the tileset in its label. */
  const paletteTiles = () => all('canvas[aria-label]').filter((tile) => /^Tile \d+$/.test(tile.getAttribute('aria-label')!))

  /** The innermost elements with exactly this text. */
  const withText = (text: string, selector = '*') => all(selector).filter((element) => (
    element.textContent?.trim() === text && ![...element.children].some((child) => child.textContent?.trim() === text && child.matches(selector))
  ))

  async function clickElement(element: Element) {
    await mouse(element, 'mousedown')
    await mouse(element, 'mouseup')
    await mouse(element, 'click')
  }

  async function moveTo(point: Point) {
    const target = cell(point)
    if (target === pointerTarget) return
    const previous = pointerTarget?.isConnected ? pointerTarget : null
    if (previous) await mouse(previous, 'mouseout', { relatedTarget: target })
    // React derives `mouseenter` from this event.
    await mouse(target, 'mouseover', { relatedTarget: previous })
    pointerTarget = target
  }

  /** Enters several cells before React renders again. */
  const moveQuicklyTo = (...points: Point[]) => act(async () => {
    for (const point of points) {
      const target = cell(point)
      pointerTarget?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: target }))
      target.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: pointerTarget }))
      pointerTarget = target
    }
  })

  async function leaveMap() {
    if (pointerTarget) await mouse(pointerTarget, 'mouseout', { relatedTarget: document.body })
    pointerTarget = null
  }

  async function press(point: Point, init: MouseEventInit = {}) {
    await moveTo(point)
    pressedTarget = cell(point)
    await mouse(pressedTarget, 'mousedown', init)
  }

  /** Like a browser, clicks the closest common ancestor when the button is released over another cell. */
  async function release(init: MouseEventInit = {}) {
    const target = pointerTarget ?? document.body
    await mouse(target, 'mouseup', init)
    let clicked = pressedTarget
    while (clicked && !clicked.contains(target)) clicked = clicked.parentElement
    pressedTarget = null
    if (clicked) await mouse(clicked, 'click', init)
  }

  async function click(point: Point, init: MouseEventInit = {}) {
    await press(point, init)
    await release(init)
  }

  /** An input with a MUI label, next to a caption, or the name field of the group editor ("Rename"). */
  function field(label: string): HTMLInputElement {
    const labelElement = all('label').find((element) => element.textContent?.trim() === label) as HTMLLabelElement | undefined
    const input = label === 'Rename'
      ? all('input[maxlength="120"]')[0]
      : labelElement
        ? document.getElementById(labelElement.htmlFor)
        : withText(label).map((element) => element.parentElement?.querySelector('input')).find(Boolean) ?? all(`input[aria-label="${label}"]`)[0]
    return required(input, `field "${label}"`) as HTMLInputElement
  }

  const treePanel = () => required(all('button[aria-label="Add group"]')[0], 'project tree').closest('div')!.parentElement!.parentElement!.lastElementChild!
  /** The names and numbers of the rows, and the texts between them. */
  const treeTexts = () => [...treePanel().querySelectorAll<HTMLElement>('p, [data-tree-row] span.MuiTypography-root')]
  const treeRow = (name: string) => required(treeTexts().find((element) => element.textContent === name)?.closest<HTMLElement>('[data-tree-row]'), `tree entry "${name}"`)

  const groupGrid = () => {
    const emptyCell = all('p').find((element) => /^-?\d+,-?\d+$/.test(element.textContent ?? ''))
    return required(emptyCell, 'empty group cell').parentElement!.parentElement!
  }
  const groupCell = (text: string) => required(
    [...groupGrid().children].find((element) => element.textContent === text) as HTMLElement | undefined,
    `group cell "${text}"`,
  )

  const clickButton = async (name: string) => {
    const buttons = all('button').filter((button) => (button.getAttribute('aria-label') ?? button.textContent?.trim()) === name)
    const button = required(buttons.at(-1), `button "${name}"`) as HTMLButtonElement
    if (button.disabled) throw new Error(`Button "${name}" is disabled`)
    await clickElement(button)
  }

  function tilesetSelect() {
    let bar = container.querySelector('[role="tablist"]')?.parentElement
    while (bar && !bar.querySelector('[role="combobox"]')) bar = bar.parentElement
    return required(bar?.querySelector('[role="combobox"]'), 'tileset selector')
  }

  return {
    wait,
    // Mouse on the map
    moveTo,
    moveQuicklyTo,
    /** Moves the pointer out of the map. A pressed button stays pressed. */
    leaveMap,
    press,
    release,
    click,
    /** Presses at the first point, visits the others in order and releases at the last one. */
    async drag(first: Point, ...others: Point[]) {
      await press(first)
      for (const point of others) await moveTo(point)
      await release()
    },
    /** On macOS, Ctrl+click sends the same events with the left button. */
    async rightClick(point: Point, init: MouseEventInit = { button: 2 }) {
      await moveTo(point)
      await mouse(cell(point), 'mousedown', init)
      await mouse(cell(point), 'contextmenu', init)
      await mouse(cell(point), 'mouseup', init)
    },

    // Controls
    clickButton,
    selectTool: (name: 'Select' | 'Brush' | 'Eraser' | 'Rect') => clickButton(name),
    selectTab: async (name: 'Background' | 'Objects' | 'Enemies' | 'NPCs' | 'Events' | 'Collision') => clickElement(required(withText(name, '[role="tab"]')[0], `tab "${name}"`)),
    /** Selects the tile at this position of the palette. */
    selectTile: async (index: number) => clickElement(required(paletteTiles()[index], `palette tile ${index}`)),
    /** Chooses an entry of the tileset selector next to the tabs. */
    async chooseTileset(name: string) {
      await mouse(tilesetSelect(), 'mousedown')
      await clickElement(required(withText(name, '[role="option"]')[0], `tileset "${name}"`))
    },
    /** Clicks the only element with exactly this text. */
    async clickText(text: string) {
      const matches = withText(text)
      if (matches.length !== 1) throw new Error(`Expected one element with the text "${text}", found ${matches.length}`)
      await clickElement(matches[0])
    },
    async clickMenuItem(name: string) {
      await clickElement(required(withText(name, '[role="menuitem"]').at(-1), `menu item "${name}"`))
    },
    async openMenu(menu: string, item: string) {
      // The tab "Enemies" has the name of a menu.
      await clickElement(required(withText(menu, 'button:not([role="tab"])')[0], `menu "${menu}"`))
      await clickElement(required(withText(item, '[role="menuitem"]').at(-1), `menu item "${item}"`))
    },
    async typeInto(label: string, value: string) {
      const input = field(label)
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, value)
      await dispatch(input, new Event('input', { bubbles: true }))
    },
    fieldValue: (label: string) => field(label).value,
    pressKeyIn: (label: string, key: string) => dispatch(field(label), new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })),
    leaveField: (label: string) => act(async () => { field(label).blur() }),
    /** Chooses an option of the only select in the open dialog. */
    async chooseInDialog(option: string) {
      await mouse(required(all('[role="dialog"] [role="combobox"]')[0], 'select in the dialog'), 'mousedown')
      await clickElement(required(withText(option, '[role="option"]')[0], `option "${option}"`))
    },
    /** Clicks an icon button without a label, by the name of its MUI icon. */
    clickIcon: async (icon: string) => clickElement(required(all(`button:has([data-testid="${icon}"])`)[0], `icon button ${icon}`)),
    pressKey: (key: string) => dispatch(window, new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })),

    // Project tree and group editor
    /** Entries from top to bottom. Groups are followed by their number of maps, e.g. "Overworld 2". */
    tree: () => treeTexts().reduce<string[]>((entries, { textContent }) => {
      const text = textContent ?? ''
      return /^\d+$/.test(text) ? [...entries.slice(0, -1), `${entries.at(-1)} ${text}`] : [...entries, text]
    }, []),
    treeRow,
    clickTree: async (name: string) => clickElement(required(treeRow(name).querySelector('span.MuiTypography-root'), name)),
    toggleTree: async (name: string) => clickElement(required(treeRow(name).querySelector('button[aria-expanded]'), `arrow of "${name}"`)),
    addMapToGroup: async (name: string) => clickElement(required(treeRow(name).querySelector('button[aria-label="Add map to group"]'), `add button of "${name}"`)),
    /** Rows of the group editor: the map name, or "column,row" for an empty cell. */
    groupGrid: () => {
      const cells = [...groupGrid().children].map((element) => element.textContent ?? '')
      const columns = Number(/repeat\((\d+)/.exec(ownStyle(groupGrid(), 'grid-template-columns'))?.[1])
      return Array.from({ length: cells.length / columns }, (_, row) => cells.slice(row * columns, (row + 1) * columns).join(' | '))
    },
    clickGroupCell: async (text: string) => clickElement(groupCell(text)),
    thumbnail: (mapName: string) => required(groupCell(mapName).querySelector('canvas'), `thumbnail of "${mapName}"`),

    // What the user sees
    hasText: (text: string) => withText(text).length > 0,
    /** How often the text is shown. */
    count: (text: string) => withText(text).length,
    hasButton: (name: string) => all('button').some((button) => (button.getAttribute('aria-label') ?? button.textContent?.trim()) === name),
    isButtonDisabled: (name: string) => (required(all('button').find((button) => (button.getAttribute('aria-label') ?? button.textContent?.trim()) === name), `button "${name}"`) as HTMLButtonElement).disabled,
    chosenTileset: () => tilesetSelect().textContent,
    paletteSize: () => paletteTiles().length,
    openDialogs: () => all('[role="dialog"] h2').map((title) => title.textContent?.trim()),
    /** Image of the background tile shown in a cell. */
    shownTile: (point: Point) => cell(point).querySelector(`img[alt="cell-${point[0]}-${point[1]}"]`)?.getAttribute('src') ?? null,
    /** Whether the cell has the outline of the cell under the mouse. */
    isHighlighted: (point: Point) => ownStyle(cell(point), 'outline').endsWith(' 1px'),
    /** Whether the Collision tab shows the cell as solid. */
    isShownSolid: (point: Point) => [...cell(point).children].some((child) => ownStyle(child, 'background-color').replaceAll(' ', '') === 'rgba(220,50,50,0.46)'),
    /** Text shown in a cell: "S" marks the entry point, "T" the temporary one. */
    cellText: (point: Point) => cell(point).textContent,
    /** The cell that the map marks as selected, such as "2, 1". */
    selectedCell: () => {
      const selected = document.querySelector<HTMLElement>('[data-cx][data-selected]')
      return selected && `${selected.dataset.cx}, ${selected.dataset.cy}`
    },
    /** Text next to a label in the inspector, e.g. "Name". */
    property: (label: string) => withText(label).flatMap((element) => {
      const row = [...element.parentElement!.children]
      return row.length === 2 ? row.filter((child) => child !== element).map((child) => child.textContent?.trim() ?? '') : []
    })[0] ?? null,
  }
}

export type EditorDriver = ReturnType<typeof createEditorDriver>

/** Tiles of one layer as "x,y:tileset/tile", sorted by position. */
export function tilesOf(map: { layers: MapLayer[] }, type: LayerType) {
  const layer = map.layers.find((candidate) => candidate.type === type)
  return (layer?.tiles ?? []).map((tile) => `${tile.x},${tile.y}:${tile.tilesetId}/${tile.tileIndex}`).sort()
}
