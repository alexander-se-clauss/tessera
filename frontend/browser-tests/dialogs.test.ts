import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { startChrome, type Chrome, type Page } from './chrome'
import { startServer } from './server'

/** Set it to look at the game yourself. */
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

const cell = (x: number, y: number) => `[data-cx="${x}"][data-cy="${y}"]`

async function choose(page: Page, field: string, option: string) {
  await page.click('combobox', field)
  await page.click('option', option)
}

/** An NPC to the left of the start sells a potion for five rupees. */
async function buildSeller(page: Page) {
  await page.click('tab', 'NPCs')
  await page.clickText('Hero')
  await page.clickElement(cell(0, 1))
  await choose(page, 'Says', 'New message')
  await page.fill('textbox', 'Text', 'A potion for 5 rupees?')
  await page.click('button', 'Add answers…')
  await page.click('button', 'New answer')
  await page.fill('textbox', 'Answer text', 'Buy')
  await page.fill('spinbutton', 'Price in rupees', '5')
  await choose(page, 'Answer leads to', 'New step')
  await choose(page, 'Failed answer leads to', 'New step')
  await page.click('button', 'New answer')
  await page.fill('textbox', 'Answer text', 'Leave')
  await page.clickText('2. Empty step')
  await page.fill('textbox', 'Text', 'Enjoy it!')
  await page.clickText('3. Empty step')
  await page.fill('textbox', 'Text', 'Too expensive for you.')
  await page.click('button', 'Save dialog')
}

/** The chest to the right of the start gives five rupees and tells about it. */
async function buildChest(page: Page) {
  await page.click('tab', 'Objects')
  await page.click('button', 'Select')
  await page.clickElement(cell(2, 1))
  await choose(page, 'Type', 'Collect')
  await page.fill('spinbutton', 'Amount', '5')
  await page.click('switch', 'Sends trigger')
  await page.waitFor('trigger ID', () => page.evaluate(() => [...document.querySelectorAll('input')].some(({ value }) => value === 'trigger_1')))
  const conditions = await page.evaluate(() => {
    const labels = [...document.querySelectorAll('.MuiInputLabel-root')].filter(({ textContent }) => textContent === 'Condition')
    labels.at(-1)?.parentElement?.querySelector('[role="combobox"]')?.setAttribute('data-sends', '')
    return labels.length
  })
  // One for the transitions, and one for the trigger.
  expect(conditions).toBe(2)
  await page.clickElement('[data-sends]')
  await page.click('option', 'On loot collected')
  await page.click('tab', 'Events')
  await page.clickText('Message')
  await page.click('button', 'Brush')
  await page.clickElement(cell(4, 2))
  await page.fill('textbox', 'Text', 'You found 5 rupees.')
  await choose(page, 'Runs', 'When it receives a trigger')
  await page.find('combobox', 'Trigger IDs')
}

/** Starts the game. Its texts are only on the canvas, so they are recorded while they are drawn. */
async function play(page: Page) {
  await page.evaluate(() => {
    const drawn: string[] = []
    Object.assign(window, { drawnTexts: drawn })
    const { fillText } = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.fillText = function (text, ...position) {
      drawn.push(text)
      fillText.call(this, text, ...position)
    }
  })
  await page.click('button', 'Play')
  const texts = (isNew: boolean) => page.evaluate((isNew) => {
    const { drawnTexts } = window as unknown as { drawnTexts: string[] }
    if (isNew) drawnTexts.length = 0
    return drawnTexts.join(' ')
  }, isNew)
  const pause = (time: number) => new Promise((resolve) => { setTimeout(resolve, time) })
  /** What is drawn from now on. */
  const visible = async () => {
    await texts(true)
    await pause(150)
    return texts(false)
  }
  await page.findElement('canvas:focus')
  return {
    visible,
    /** The character is next to the player and blocks it, so the player only turns. */
    async turn(key: 'a' | 'd') {
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key })
      await pause(300)
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key })
    },
    /** Presses K and waits for a text. */
    async act(expected: string) {
      await page.press('k')
      await page.waitFor(`"${expected}" in the game`, async () => (await visible()).includes(expected))
    },
    /** Presses K and waits until the dialog is gone. */
    async close(text: string) {
      await page.press('k')
      await page.waitFor(`end of "${text}"`, async () => !(await visible()).includes(text))
    },
  }
}

async function savePicture(page: Page, name: string) {
  if (!SCREENSHOTS) return
  await mkdir(SCREENSHOTS, { recursive: true })
  await writeFile(join(SCREENSHOTS, `${name}.png`), await page.screenshot())
}

test('TESS-465: a purchase and a chest are built in the inspectors, survive a reload and work in the game', async () => {
  const page = await chrome.openPage(server.url('/dashboard'), { width: 1440, height: 900 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  await buildSeller(page)
  await buildChest(page)
  await new Promise((resolve) => { setTimeout(resolve, 1500) })
  await page.waitFor('the end of all saves', () => page.evaluate(() => [...document.querySelectorAll('*')].some(({ textContent }) => textContent === 'Saved')))

  await page.evaluate(() => { Object.assign(window, { isOldPage: true }) })
  await page.send('Page.reload')
  await page.waitFor('the reloaded page', () => page.evaluate(() => !('isOldPage' in window) && document.querySelector('[data-cx="0"]') !== null))
  await page.settle()

  const game = await play(page)
  await game.turn('a')
  await game.act('A potion for')
  await game.act('Buy')
  await savePicture(page, 'game dialog answers')

  // TESS-470. Keep the same choice page and align the text with the game through a resize.
  for (const [width, height, deviceScaleFactor] of [[640, 400, 2], [1440, 900, 1]]) {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false })
    await page.waitFor('dialog text at device resolution', () => page.evaluate((width, ratio) => {
      const game = document.querySelector<HTMLCanvasElement>('canvas:focus')
      const layer = game?.parentElement?.querySelector<HTMLCanvasElement>('canvas[aria-hidden="true"]')
      if (!game || !layer || window.innerWidth !== width || window.devicePixelRatio !== ratio) return false
      const frame = game.getBoundingClientRect()
      const text = layer.getBoundingClientRect()
      return frame.x === text.x && frame.y === text.y && frame.width === text.width && frame.height === text.height
        && layer.width === frame.width * ratio && layer.height === frame.height * ratio
        && layer.getContext('2d')!.getImageData(0, 0, layer.width, layer.height).data.some(value => value > 0)
    }, width, deviceScaleFactor))
    expect(await game.visible()).toContain('Buy')
  }
  await game.act('Too expensive')
  await game.close('Too expensive')

  await game.turn('d')
  await game.act('You found')
  await savePicture(page, 'game chest dialog')
  await game.close('You found')
  await page.press('k')
  expect(await game.visible()).not.toContain('You found')

  await game.turn('a')
  await game.act('A potion for')
  await game.act('Buy')
  await game.act('Enjoy it!')
  await game.close('Enjoy it!')
  // The rupees are gone, so they were taken exactly once.
  await game.act('A potion for')
  await game.act('Buy')
  await game.act('Too expensive')
})

test('TESS-471: change a route, follow a join and reopen the saved paths at narrow width', async () => {
  const page = await chrome.openPage(server.url('/dashboard'), { width: 1280, height: 900 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  await buildSeller(page)
  await page.click('button', 'Edit dialog…')
  const paths = () => page.evaluate(() => document.querySelector('[aria-label="Steps"]')?.textContent)
  expect(await paths()).toMatch(/Buy · Success.*Enjoy it!.*Buy · Failure.*Too expensive.*Leave → End/)
  await choose(page, 'Failed answer leads to', '2. Enjoy it!')
  expect(await paths()).toContain('Unreachable steps')
  await page.clickText('Go to 2. Enjoy it!')
  await page.fill('textbox', 'Text', 'Shared reply')
  await page.click('button', 'Save dialog')
  await page.click('button', 'Edit dialog…')
  await page.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 800, mobile: false, deviceScaleFactor: 1 })
  await page.settle()
  expect(await paths()).toMatch(/Success.*Shared reply.*Failure.*Go to 2. Shared reply/)
  expect(await page.evaluate(() => {
    const group = document.querySelector('[aria-label="Steps"]')!
    return group.scrollWidth <= group.clientWidth
  })).toBe(true)
  await page.click('button', 'Collapse 1. A potion for 5 rupees?')
  expect(await paths()).not.toContain('Shared reply')
  await page.press('Enter')
  await page.waitFor('expanded paths', async () => !!(await paths())?.includes('Shared reply'))
})
