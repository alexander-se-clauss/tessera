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
  await page.click('button', 'Add answers or gifts…')
  await page.click('button', 'New answer')
  await page.fill('textbox', 'Answer text', 'Buy')
  await page.click('button', 'Player gives: add item')
  await page.fill('spinbutton', 'Player gives, item 1, amount', '5')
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

async function saveAndReload(page: Page) {
  await new Promise((resolve) => { setTimeout(resolve, 1500) })
  await page.waitFor('the end of all saves', () => page.evaluate(() => [...document.querySelectorAll('*')].some(({ textContent }) => textContent === 'Saved')))
  await page.evaluate(() => { Object.assign(window, { isOldPage: true }) })
  await page.send('Page.reload')
  await page.waitFor('the reloaded page', () => page.evaluate(() => !('isOldPage' in window) && document.querySelector('[data-cx="0"]') !== null))
  await page.settle()
}

/** The pixels of a part of the HUD. */
const readHud = (page: Page, x: number, y: number, width: number, height: number) => page.evaluate((x, y, width, height) => {
  const game = document.querySelector<HTMLCanvasElement>('canvas:focus')!
  return [...game.getContext('2d')!.getImageData(x, y, width, height).data].join()
}, x, y, width, height)
/** The slots J and L. */
const readSlots = (page: Page) => readHud(page, 0, 0, 47, 16)
/** Without the keys, which are above it. */
const readRupees = (page: Page) => readHud(page, 48, 8, 30, 8)
const readHearts = (page: Page) => readHud(page, 80, 0, 80, 16)

/** In the list of steps, because the fields for the targets show the same titles. */
async function selectStep(page: Page, number: number) {
  await page.evaluate((number) => {
    document.querySelector('[data-step]')?.removeAttribute('data-step')
    const rows = [...document.querySelectorAll('[aria-label="Steps"] button[aria-pressed]')]
    rows.find(({ textContent }) => textContent?.startsWith(`${number}. `))?.setAttribute('data-step', '')
  }, number)
  await page.clickElement('[data-step]')
}

/** An NPC to the left of the start gives two herbs, wants three of them for a sword or asks to see it. */
async function buildHerbalist(page: Page) {
  const addItem = async (list: string, kind: string) => {
    await page.click('button', `${list}: add item`)
    await choose(page, `${list}, item 1`, kind)
  }
  const addAnswer = async (text: string) => {
    await page.click('button', 'New answer')
    await page.fill('textbox', 'Answer text', text)
  }
  await page.click('tab', 'NPCs')
  await page.clickText('Hero')
  await page.clickElement(cell(0, 1))
  await choose(page, 'Says', 'New message')
  await page.fill('textbox', 'Text', 'Three herbs for a sword?')
  await page.click('button', 'Add answers or gifts…')
  await addAnswer('Trade')
  await addItem('Player gives', 'Quest item (counted)')
  await page.fill('textbox', 'Item ID', 'herb')
  await page.fill('spinbutton', 'Player gives, item 1, amount', '3')
  await addItem('Player receives', 'Item')
  await choose(page, 'Item', 'Sword')
  await choose(page, 'Failed answer leads to', 'New step')
  await savePicture(page, 'dialog trade')
  await addAnswer('Show sword')
  await choose(page, 'Answer leads to', 'New step')
  await addAnswer('Find herbs')
  await choose(page, 'Answer leads to', 'New step')

  await selectStep(page, 2)
  await page.fill('textbox', 'Text', 'No deal.')
  await selectStep(page, 3)
  await page.fill('textbox', 'Text', 'Let me see.')
  await addItem('Player must have', 'Item')
  await choose(page, 'Item', 'Sword')
  await choose(page, 'Step leads to', 'New step')
  await choose(page, 'Failed step leads to', '2. No deal.')
  await selectStep(page, 5)
  await page.fill('textbox', 'Text', 'What a blade!')
  await selectStep(page, 4)
  await page.fill('textbox', 'Text', 'Two herbs for you.')
  await addItem('Player receives', 'Quest item (counted)')
  await page.fill('textbox', 'Item ID', 'herb')
  await page.fill('spinbutton', 'Player receives, item 1, amount', '2')
  await page.click('button', 'Save dialog')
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
  await saveAndReload(page)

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

test('TESS-469: a gift, a trade and showing an item are built in the inspector, survive a reload and work in the game', async () => {
  const page = await chrome.openPage(server.url('/dashboard?items=sword'), { width: 1440, height: 900 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  await buildHerbalist(page)
  await saveAndReload(page)

  const game = await play(page)
  await game.turn('a')
  /** Without a text, the answer ends the dialog. */
  const talk = async (answer: 'Trade' | 'Show sword' | 'Find herbs', ...texts: string[]) => {
    await game.act('Three herbs')
    await game.act('Trade')
    for (let step = 0; step < ['Trade', 'Show sword', 'Find herbs'].indexOf(answer); step += 1) await page.press('s')
    for (const text of texts) await game.act(text)
    await game.close(texts.at(-1) ?? 'Trade')
  }
  const empty = await readSlots(page)
  await talk('Find herbs', 'Two herbs')
  // Two herbs are too few, and none of them is taken.
  await talk('Trade', 'No deal.')
  await talk('Show sword', 'Let me see.', 'No deal.')
  expect(await readSlots(page)).toBe(empty)
  await talk('Find herbs', 'Two herbs')
  await talk('Trade')
  const equipped = await readSlots(page)
  expect(equipped).not.toBe(empty)
  await talk('Show sword', 'Let me see.', 'What a blade!')
  // There are enough herbs again, but the player already has the sword.
  await talk('Find herbs', 'Two herbs')
  await talk('Trade', 'No deal.')
  expect(await readSlots(page)).toBe(equipped)
  await savePicture(page, 'game after a trade')
}, 120_000)

/**
 * An NPC to the left of the start asks a question only if the player has a small key. One answer gives a heart, and one
 * leads to another check and then to five rupees. The chest to the right has the key.
 */
async function buildKeeper(page: Page) {
  const checkKey = async () => {
    await page.click('button', 'Player must have: add item')
    await choose(page, 'Player must have, item 1', 'Small key')
  }
  await page.click('tab', 'NPCs')
  await page.clickText('Hero')
  await page.clickElement(cell(0, 1))
  await choose(page, 'Says', 'New message')
  await page.fill('textbox', 'Text', 'Who is there?')
  await page.click('button', 'Add answers or gifts…')
  await checkKey()
  await choose(page, 'Step leads to', 'New step')
  await choose(page, 'Failed step leads to', 'New step')
  await selectStep(page, 3)
  await page.fill('textbox', 'Text', 'No key, no entry.')
  await selectStep(page, 2)
  await page.fill('textbox', 'Text', 'What do you want?')
  await page.click('button', 'New answer')
  await page.fill('textbox', 'Answer text', 'Nothing')
  await page.click('button', 'New answer')
  await page.fill('textbox', 'Answer text', 'A heart')
  await page.click('button', 'Player receives: add item')
  await choose(page, 'Player receives, item 1', 'Heart container')
  await page.click('button', 'New answer')
  await page.fill('textbox', 'Answer text', 'My pay')
  await choose(page, 'Answer leads to', 'New step')
  await selectStep(page, 4)
  await page.fill('textbox', 'Text', 'Show me the key.')
  await checkKey()
  await choose(page, 'Step leads to', 'New step')
  await choose(page, 'Failed step leads to', '3. No key, no entry.')
  await selectStep(page, 5)
  await page.fill('textbox', 'Text', 'Here is your reward.')
  await page.click('button', 'Player receives: add item')
  await page.fill('spinbutton', 'Player receives, item 1, amount', '5')
  await page.click('button', 'Save dialog')

  await page.click('tab', 'Objects')
  await page.click('button', 'Select')
  await page.clickElement(cell(2, 1))
  await choose(page, 'Type', 'Collect')
  await choose(page, 'Loot', 'Small key')
}

test('TESS-474: a check opens a question, only one ending gives a heart, and a second check leads to the reward', async () => {
  const page = await chrome.openPage(server.url('/dashboard'), { width: 1440, height: 900 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  await buildKeeper(page)
  await saveAndReload(page)

  // The path names each check and each reward where it takes place.
  await page.click('tab', 'NPCs')
  await page.click('button', 'Select')
  await page.clickElement(cell(0, 1))
  await page.click('button', 'Edit dialog…')
  expect(await page.evaluate(() => document.querySelector('[aria-label="Steps"]')?.textContent)).toMatch(
    /Who is there\?StartMust have Small key.*Continue · Success.*What do you want\?.*Nothing → End.*A heart · Success → EndReceives Heart container.*My pay.*Show me the key\.Must have Small key.*Continue · Success.*Here is your reward\.Receives 5 × Rupee.*Continue · Failure.*No key/,
  )
  await savePicture(page, 'dialog check')
  await selectStep(page, 5)
  await savePicture(page, 'dialog reward')
  await page.click('button', 'Cancel')

  const game = await play(page)
  const [noRupees, threeHearts] = [await readRupees(page), await readHearts(page)]
  const ask = async (answer: number) => {
    await game.act('Who is')
    await game.act('What do you')
    await game.act('Nothing')
    for (let step = 0; step < answer; step += 1) await page.press('s')
  }
  await game.turn('a')
  await game.act('Who is')
  await game.act('No key')
  await game.close('No key')

  await game.turn('d')
  await page.press('k')
  await game.turn('a')
  await ask(0)
  await game.close('Nothing')
  expect([await readRupees(page), await readHearts(page)]).toEqual([noRupees, threeHearts])
  await ask(1)
  await game.close('Nothing')
  expect(await readRupees(page)).toBe(noRupees)
  expect(await readHearts(page)).not.toBe(threeHearts)
  // The key is still there.
  await ask(2)
  await game.act('Show me')
  expect(await readRupees(page)).toBe(noRupees)
  await game.act('Here is your')
  const paid = await readRupees(page)
  expect(paid).not.toBe(noRupees)
  await game.close('Here is your')
  expect(await readRupees(page)).toBe(paid)
}, 120_000)
