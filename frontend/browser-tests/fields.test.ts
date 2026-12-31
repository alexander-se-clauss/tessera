import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from 'vitest'
import { editorTokens } from '../src/app/theme'
import { startChrome, type Chrome, type Page } from './chrome'
import { neighbors, readFields, readLook, readOtherFields, type Field } from './fields'
import { startServer } from './server'

/** Set it to look at the screens yourself. */
const SCREENSHOTS = process.env.BROWSER_TEST_SCREENSHOTS

let server: Awaited<ReturnType<typeof startServer>>
let chrome: Chrome
beforeAll(async () => {
  server = await startServer()
  chrome = await startChrome()
})
afterAll(async () => {
  await chrome?.stop()
  await server?.stop()
})

async function open(path: string, width = 1440) {
  const page = await chrome.openPage(server.url(path), { width, height: 900 })
  onTestFinished(async () => { await page.close() })
  // The editor replaces its menus while it loads the project.
  if (path.startsWith('/dashboard')) await page.findElement('[data-cx="0"][data-cy="0"]')
  await page.settle()
  return page
}

async function openMenu(page: Page, menu: string, item: string) {
  await page.click('button', menu)
  await page.click('menuitem', item)
}

type Screen = { name: string; path?: string; show: (page: Page) => Promise<unknown>; /** Kinds that must be on the screen. */ kinds: Array<Field['kind']>; hasRows?: boolean }

async function openTile(page: Page, tab: string) {
  await openMenu(page, 'Assets', 'Edit Tileset…')
  await page.clickText('Outdoor')
  await page.clickText('Chests')
  await page.clickElement('[data-testid="layout"] canvas, [data-testid="layout"] img')
  await page.click('tab', tab)
}

const screens: Screen[] = [
  { name: 'login', path: '/login', show: (page) => page.find('textbox', 'Username'), kinds: ['text'] },
  { name: 'registration', path: '/register', show: (page) => page.find('textbox', 'Username'), kinds: ['text'], hasRows: true },
  { name: 'new project', path: '/projects', show: (page) => page.click('button', 'New project'), kinds: ['text', 'multiline'] },
  { name: 'new tileset', show: (page) => openMenu(page, 'Assets', 'New Tileset…'), kinds: ['text', 'select', 'number'] },
  { name: 'project properties', show: (page) => openMenu(page, 'Project', 'Project Properties…'), kinds: ['select', 'number'], hasRows: true },
  {
    name: 'story', kinds: ['text'],
    show: async (page) => {
      await openMenu(page, 'Project', 'Story…')
      await page.click('button', 'Add phase')
      await page.click('button', 'Add phase')
    },
  },
  { name: 'new group', show: (page) => page.click('button', 'Add group'), kinds: ['text', 'select'] },
  {
    name: 'npc in a story phase', path: '/dashboard?story=1', kinds: ['select', 'number'], hasRows: true,
    show: async (page) => {
      await page.click('tab', 'NPCs')
      await page.click('combobox', 'Story phase')
      await page.click('option', 'Search')
      await page.click('button', 'Select')
      await page.clickElement('[data-cx="0"][data-cy="2"]')
      await page.click('button', 'Left')
      await page.find('button', 'Revert changes')
    },
  },
  { name: 'group', show: (page) => page.clickText('Overworld'), kinds: ['number'], hasRows: true },
  {
    name: 'object inspector', kinds: ['select', 'number'], hasRows: true,
    show: async (page) => {
      await page.click('tab', 'Objects')
      await page.click('button', 'Select')
      await page.clickElement('[data-cx="3"][data-cy="1"]')
    },
  },
  {
    name: 'event inspector', kinds: ['text', 'select'],
    show: async (page) => {
      await page.click('tab', 'Events')
      await page.click('button', 'Select')
      await page.clickElement('[data-cx="3"][data-cy="3"]')
    },
  },
  {
    name: 'sound event inspector', kinds: ['select'],
    show: async (page) => {
      await page.click('tab', 'Events')
      await page.click('button', 'Select')
      await page.clickElement('[data-cx="4"][data-cy="3"]')
    },
  },
  {
    name: 'sound event after a battle', kinds: ['select'],
    show: async (page) => {
      await page.click('tab', 'Enemies')
      await page.click('button', 'Change music after battle')
      await page.find('combobox', 'Music')
    },
  },
  { name: 'map properties', show: (page) => openMenu(page, 'Maps', 'Map Properties…'), kinds: ['text', 'select'] },
  {
    name: 'story event inspector', path: '/dashboard?story=1', kinds: ['select'],
    show: async (page) => {
      await page.click('tab', 'Events')
      await page.click('button', 'Story')
      await page.clickElement('[data-cx="0"][data-cy="0"]')
      await page.find('combobox', 'From phase')
    },
  },
  {
    name: 'enemy inspector', kinds: ['select', 'number'], hasRows: true,
    show: async (page) => {
      await page.click('tab', 'Enemies')
      await page.click('button', 'Select')
      await page.clickElement('[data-cx="4"][data-cy="2"]')
    },
  },
  {
    name: 'npc conversation in a phase', path: '/dashboard?story=1', kinds: ['select', 'number'], hasRows: true,
    show: async (page) => {
      await page.click('tab', 'NPCs')
      await page.click('button', 'Select')
      await page.click('combobox', 'Story phase')
      await page.click('option', 'Search')
      await page.clickElement('[data-cx="0"][data-cy="2"]')
      await page.find('button', 'Edit in Search')
    },
  },
  {
    name: 'npc inspector', kinds: ['select', 'number'], hasRows: true,
    show: async (page) => {
      await page.click('tab', 'NPCs')
      await page.click('button', 'Select')
      await page.clickElement('[data-cx="0"][data-cy="2"]')
    },
  },
  {
    name: 'dialog of a message', kinds: ['multiline', 'text', 'select', 'number'],
    show: async (page) => {
      await page.click('tab', 'Events')
      await page.click('button', 'Select')
      await page.clickElement('[data-cx="4"][data-cy="0"]')
      await page.click('button', 'Edit dialog…')
    },
  },
  {
    name: 'answer that advances the story', path: '/dashboard?story=1', kinds: ['multiline', 'text', 'select', 'number'],
    show: async (page) => {
      await page.click('tab', 'Events')
      await page.click('button', 'Select')
      await page.clickElement('[data-cx="4"][data-cy="0"]')
      await page.click('button', 'Edit dialog…')
      await page.click('combobox', 'Advance the story from phase')
      await page.click('option', 'Standard')
    },
  },
  {
    name: 'tile group', kinds: ['select', 'text', 'number'], hasRows: true,
    show: async (page) => {
      await openMenu(page, 'Assets', 'Edit Tileset…')
      await page.clickText('Outdoor')
      await page.clickText('Ground')
    },
  },
  {
    name: 'source image of a tileset', kinds: ['select', 'number'],
    show: async (page) => {
      await openMenu(page, 'Assets', 'Edit Tileset…')
      await page.clickText('Outdoor')
      await page.clickText('Ground')
      await page.click('button', 'Add tiles from image')
      await page.click('button', 'Use tiles.png')
    },
  },
  { name: 'tile states', show: (page) => openTile(page, 'States'), kinds: ['select', 'text'], hasRows: true },
  { name: 'tile reactions', show: (page) => openTile(page, 'Reactions'), kinds: ['select', 'number'], hasRows: true },
  { name: 'tile collision', show: (page) => openTile(page, 'Collision'), kinds: ['select'] },
  {
    name: 'sprite', kinds: ['number'], hasRows: true,
    show: async (page) => {
      await openMenu(page, 'Assets', 'Edit Sprite…')
      await page.clickText('Hero')
    },
  },
  {
    name: 'parts of a sprite frame', path: '/dashboard?parts=1', kinds: ['select', 'number'], hasRows: true,
    show: async (page) => {
      await openMenu(page, 'Assets', 'Edit Sprite…')
      await page.clickText('Hero')
      await page.click('tab', 'Parts')
      await page.find('button', 'Move forward')
    },
  },
  {
    name: 'place of a sprite frame with parts', path: '/dashboard?parts=1', kinds: ['number'], hasRows: true,
    show: async (page) => {
      await openMenu(page, 'Assets', 'Edit Sprite…')
      await page.clickText('Hero')
      await page.click('tab', 'Frame')
    },
  },
  {
    name: 'rename sprite state', kinds: ['text'],
    show: async (page) => {
      await openMenu(page, 'Assets', 'Edit Sprite…')
      await page.clickText('Hero')
      await page.click('button', 'Add state')
      await page.click('button', 'jump')
      await page.click('button', 'Add jump')
      await page.click('button', 'Rename state')
    },
  },
  { name: 'player', show: (page) => openMenu(page, 'Player', 'Configure player…'), kinds: ['select', 'number'], hasRows: true },
  {
    name: 'item sounds', path: '/dashboard?items=sword', kinds: ['select'],
    show: async (page) => {
      await openMenu(page, 'Player', 'Configure player…')
      await page.click('tab', 'Items & Actions')
      await page.clickElement('[role="group"][aria-label="Item sounds"] button')
    },
  },
  {
    name: 'enemy', kinds: ['select', 'text', 'number', 'chips'], hasRows: true,
    show: (page) => openMenu(page, 'Enemies', 'Configure Enemies…'),
  },
  {
    name: 'enemy sounds', kinds: ['select'],
    show: async (page) => {
      await openMenu(page, 'Enemies', 'Configure Enemies…')
      await page.clickElement('[role="group"][aria-label="Sounds"] button')
    },
  },
  {
    name: 'enemy attack', kinds: ['text', 'number'],
    show: async (page) => {
      await openMenu(page, 'Enemies', 'Configure Enemies…')
      await page.click('tab', 'Attacks')
    },
  },
]

describe.each(screens)('$name', ({ name, path = '/dashboard', show, kinds, hasRows }) => {
  test('has complete fields of the same height, aligned with their neighbors', async () => {
    const page = await open(path)
    await show(page)
    const hasKinds = (fields: Field[]) => kinds.every((kind) => fields.some((field) => field.kind === kind))
    await page.waitFor(`fields: ${kinds.join(', ')}`, async () => hasKinds(await readFields(page)))
    await page.settle()
    if (SCREENSHOTS) {
      await mkdir(SCREENSHOTS, { recursive: true })
      await writeFile(join(SCREENSHOTS, `${name}.png`), await page.screenshot())
    }

    const fields = await readFields(page)
    const singleLine = fields.filter(({ kind }) => kind !== 'multiline' && kind !== 'chips')
    expect(singleLine.filter(({ height }) => height !== editorTokens.input.height), 'fields with another height').toEqual([])
    expect(fields.filter(({ isClipped }) => isClipped), 'clipped fields').toEqual([])

    const pairs = neighbors(fields)
    if (hasRows) expect(pairs).not.toEqual([])
    expect(pairs.filter(([field, other]) => field.top !== other.top), 'neighbors that are not aligned').toEqual([])

    // The only exception is the select in the tab bar of the editor. See design/components.md.
    expect((await readOtherFields(page)).length, 'fields without the shared style').toBeLessThanOrEqual(path.startsWith('/dashboard') ? 1 : 0)
  })
})

const ERROR = 'rgb(255, 110, 106)'
const ACCENT = 'rgb(93, 158, 255)'

describe('states', () => {
  test('shows the keyboard focus the same way on text fields, selects and number fields', async () => {
    const page = await open('/dashboard')
    await openMenu(page, 'Assets', 'New Tileset…')
    await page.waitFor('focus in the dialog', () => page.evaluate(() => document.activeElement?.matches('input')))
    const idle = await readLook(page, 'Type')
    const looks = []
    for (const label of ['Name', 'Type', 'Tile width']) {
      looks.push(await readLook(page, label))
      await page.press('Tab')
    }
    expect(looks[0]).toMatchObject({ height: editorTokens.input.height, border: `1px ${ACCENT}` })
    expect(looks[0].ring).toContain('0px 0px 0px 3px')
    expect(looks[1]).toEqual(looks[0])
    expect(looks[2]).toEqual(looks[0])
    expect(idle).toMatchObject({ height: editorTokens.input.height, ring: 'none' })
    expect(idle.border).not.toBe(looks[0].border)
  })

  test('keeps a wrong field aligned with its neighbor, also while it has the focus', async () => {
    const page = await open('/dashboard')
    await openMenu(page, 'Project', 'Project Properties…')
    await page.fill('spinbutton', 'X', '99')
    const wrong = await readLook(page, 'X')
    expect(wrong).toMatchObject({ height: editorTokens.input.height, border: `1px ${ERROR}` })
    expect(wrong.hint).toMatch(/^Enter a whole number/)
    const [x, y] = (await readFields(page)).filter(({ kind }) => kind === 'number')
    expect(x.top).toBe(y.top)
    expect((await readLook(page, 'Y')).border).not.toContain(ERROR)
  })

  test('marks wrong selects like wrong text fields', async () => {
    const page = await open('/dashboard')
    await screens.find(({ name }) => name === 'object inspector')!.show(page)
    expect(await readLook(page, 'Trigger IDs')).toMatchObject({ height: editorTokens.input.height, border: `1px ${ERROR}` })
  })

  test('shows the missing entries of the registration', async () => {
    const page = await open('/register')
    await page.click('button', 'Create account →')
    expect(await readLook(page, 'Username')).toMatchObject({ height: editorTokens.input.height, border: `1px ${ERROR}`, hint: 'Username is required.' })
    expect(await readLook(page, 'Password')).toMatchObject({ height: editorTokens.input.height, border: `1px ${ERROR}` })
    const [, password, confirm] = await readFields(page)
    expect(password.top).toBe(confirm.top)
  })

  test('dims a disabled field without changing its size', async () => {
    const page = await open('/dashboard')
    await screens.find(({ name }) => name === 'object inspector')!.show(page)
    await page.click('combobox', 'Loot')
    await page.click('option', 'Item')
    const enabled = await readLook(page, 'Loot')
    const disabled = await readLook(page, 'Item')
    expect(disabled.height).toBe(enabled.height)
    expect(disabled.border).not.toBe(enabled.border)
    expect(disabled.text).not.toBe(enabled.text)
  })
})

describe('TESS-475: pictures beside labels', () => {
  /** The picture and the name in the closed select "Loot". */
  const readLoot = (page: Page) => page.evaluate(() => {
    const select = [...document.querySelectorAll('.MuiInputLabel-root')].find(({ textContent }) => textContent === 'Loot')!.parentElement!.querySelector('[role="combobox"]')!
    const [picture, name] = select.firstElementChild!.children
    return {
      text: select.textContent, height: (select.parentElement as HTMLElement).offsetHeight, isShortened: name.scrollWidth > name.clientWidth,
      picture: picture.getBoundingClientRect().width, hasGraphic: picture.querySelector('canvas, svg') !== null,
    }
  })

  test('are kept while an option is chosen with the keyboard', async () => {
    const page = await open('/dashboard')
    await screens.find(({ name }) => name === 'object inspector')!.show(page)
    const shown = { height: editorTokens.input.height, isShortened: false, picture: 24, hasGraphic: true }
    expect(await readLoot(page)).toEqual({ text: 'Rupee', ...shown })
    await page.click('combobox', 'Loot')
    await page.press('ArrowDown')
    await page.press('Enter')
    await page.settle()
    expect(await readLoot(page)).toEqual({ text: 'Heart', ...shown })
  })

  test('keep their size in a narrow field, where the name is shortened', async () => {
    const page = await open('/dashboard')
    await screens.find(({ name }) => name === 'object inspector')!.show(page)
    await page.click('combobox', 'Loot')
    await page.click('option', 'Quest item (counted)')
    await page.evaluate(() => { [...document.querySelectorAll<HTMLElement>('.MuiInputLabel-root')].find(({ textContent }) => textContent === 'Loot')!.parentElement!.style.cssText = 'flex: none; width: 120px; min-width: 0' })
    expect(await readLoot(page)).toEqual({ text: 'Quest item (counted)', height: editorTokens.input.height, isShortened: true, picture: 24, hasGraphic: true })
  })
})

test.each(['Import Tiles…', 'Edit Tileset…'])('TESS-520: %s shares extra width with the Inspector', async (entry) => {
  async function measure(page: Page) {
    await page.settle()
    return page.evaluate(() => {
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
      const content = dialog.querySelector<HTMLElement>('.MuiDialogContent-root')!
      const inspector = dialog.querySelector<HTMLElement>('[role="tablist"]')!
      const close = dialog.querySelector('[aria-label="Close"]')!.getBoundingClientRect()
      const canvas = dialog.querySelector('[data-testid="layout"]')!
      return {
        dialog: dialog.clientWidth, inspector: inspector.clientWidth, canvas: canvas.clientWidth,
        overflow: content.scrollWidth - content.clientWidth, reachable: close.right <= innerWidth && close.top >= 0,
      }
    })
  }
  async function layouts(width: number) {
    const page = await open('/dashboard', width)
    if (entry === 'Edit Tileset…') {
      await openTile(page, 'States')
      const closed = await measure(page)
      await page.click('button', 'Add tiles from image')
      return [closed, await measure(page)]
    }
    await openMenu(page, 'Assets', entry)
    await page.click('combobox', 'Tileset')
    await page.click('option', 'Outdoor')
    await page.clickText('Chests')
    await page.clickElement('[data-testid="layout"] canvas, [data-testid="layout"] img')
    await page.click('tab', 'States')
    const withSource = await measure(page)
    await page.click('button', 'Close source image')
    return [await measure(page), withSource]
  }
  const laptop = await layouts(1280)
  const desktop = await layouts(1920)
  for (const [index, wide] of desktop.entries()) {
    const narrow = laptop[index]
    for (const layout of [narrow, wide]) {
      expect(layout.overflow).toBe(0)
      expect(layout.reachable).toBe(true)
      expect(layout.canvas).toBeGreaterThan(0)
    }
    expect(wide.dialog).toBeGreaterThan(1536)
    expect(wide.inspector).toBeGreaterThan(narrow.inspector)
    expect(wide.canvas).toBeGreaterThanOrEqual(narrow.canvas)
  }
})
