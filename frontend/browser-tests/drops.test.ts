import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { startChrome, type Chrome, type Page } from './chrome'
import { startServer } from './server'
import { cell, choose, play, savePicture, saveAndReload } from './steps'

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

async function openPage(options = 'drops=siblings') {
  const page = await chrome.openPage(server.url(`/dashboard?${options}`), { width: 1440, height: 900 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  return page
}

/** Shows the placements of a kind and returns what the inspector says about the one in a cell. */
const kinds = { Objects: 0, Enemies: 2 }
async function select(page: Page, kind: keyof typeof kinds, x: number, y = kinds[kind]) {
  await page.click('tab', kind)
  await page.click('button', 'Select')
  await page.clickElement(cell(x, y))
  await page.find('combobox', 'Chances')
}

async function shown(page: Page) {
  const button = 'About inherited drops'
  const inherited = await page.evaluate(() => !!document.querySelector('[aria-label="About inherited drops"]'))
  if (inherited) {
    expect(await page.evaluate(() => document.body.innerText.includes('nothing '))).toBe(false)
    await page.click('button', button)
    await page.find('dialog', button)
  }
  const values = await readChances(page)
  if (inherited) {
    await page.press('Escape')
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe(button)
    await page.press('Enter')
    await page.find('dialog', button)
    await page.press('Escape')
  }
  return values
}

const readChances = (page: Page) => page.evaluate(() => {
  const text = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].map((element) => (element instanceof HTMLInputElement ? element.value : element.innerText))
  const mode = [...document.querySelectorAll('.MuiInputLabel-root')].find(({ textContent }) => textContent === 'Chances')?.parentElement?.querySelector('[role="combobox"]')?.textContent
  const from = [...document.querySelectorAll('p')].find(({ textContent }) => /^From the .*(nothing|No drops)/.test(textContent ?? ''))?.textContent
  return [mode, from, ...text('[aria-label="Drop chances"] input'), ...text('[aria-label="Drop chances"] output')].filter((part) => part !== undefined)
})

async function siblings(page: Page, kind: keyof typeof kinds, cells: number[]) {
  const result = []
  for (const x of cells) {
    await select(page, kind, x)
    result.push(await shown(page))
  }
  return result
}

const ODDS = { 'Heart (%)': '25', '1 rupee (%)': '6', '5 rupees (%)': '3', '10 rupees (%)': '1' }
async function fillOdds(page: Page) {
  for (const [label, value] of Object.entries(ODDS)) await page.fill('spinbutton', label, value)
}

async function openReactions(page: Page) {
  await page.click('button', 'Assets')
  await page.click('menuitem', 'Edit Tileset…')
  await page.clickText('Outdoor')
  await page.clickText('Chests')
  await page.clickElement('[data-testid="layout"] canvas, [data-testid="layout"] img')
  await page.click('tab', 'Reactions')
  await page.settle()
}

async function openStatue(page: Page) {
  await page.click('button', 'Enemies')
  await page.click('menuitem', 'Configure Enemies…')
  await page.click('button', 'Statue')
  await page.evaluate(() => {
    const header = document.querySelector<HTMLElement>('[role="dialog"] [role="group"][aria-label="Drops"] button')
    if (header?.getAttribute('aria-expanded') === 'false') header.click()
  })
  await page.settle()
}

test.each([
  { kind: 'Objects', cells: [0, 1, 2], source: 'the tile', openDefaults: openReactions },
  { kind: 'Enemies', cells: [1, 2, 3], source: 'the enemy type', openDefaults: openStatue },
] as const)('TESS-514: $kind follow, suppress or replace the drops of $source, also after a reload', async ({ kind, cells, source, openDefaults }) => {
  const page = await openPage()
  const [, silent, custom] = cells
  await select(page, kind, silent)
  await choose(page, 'Chances', 'No drops')
  await select(page, kind, custom)
  await choose(page, 'Chances', 'Custom')
  await page.fill('spinbutton', 'Heart (%)', '100')
  await savePicture(page, `drops of a placement, ${kind}`)

  await openDefaults(page)
  await fillOdds(page)
  await page.fill('spinbutton', '5 rupees (%)', '99')
  await page.waitFor('the limit of the field', () => page.evaluate(() => document.body.innerText.includes('0 to 68')))
  await savePicture(page, `drops, ${kind}`)
  await page.fill('spinbutton', '5 rupees (%)', '3')
  if (kind === 'Enemies') await page.click('button', 'Save Changes')

  const inherited = ['Inherit', `From ${source}: Heart 25%, 1 rupee 6%, 5 rupees 3%, 10 rupees 1%, nothing 65%`]
  await saveAndReload(page)
  expect(await siblings(page, kind, [...cells])).toEqual([inherited, ['No drops'], ['Custom', '100', '0', '0', '0', '0%']])

  await choose(page, 'Chances', 'Inherit')
  expect(await shown(page)).toEqual(inherited)
  await savePicture(page, `inherited drops, ${kind}`)
  await saveAndReload(page)
  expect(await siblings(page, kind, [...cells])).toEqual([inherited, ['No drops'], inherited])

  await openDefaults(page)
  expect(await readChances(page)).toEqual(expect.arrayContaining(['25', '6', '3', '1', '65%']))
})

test('TESS-526: objects follow the reset of the tile or keep their own, also after a reload', async () => {
  const page = await openPage()
  const reset = async (x: number) => {
    await select(page, 'Objects', x)
    return page.evaluate(() => [
      [...document.querySelectorAll('.MuiInputLabel-root')].find(({ textContent }) => textContent === 'Reset behavior')?.parentElement?.querySelector('[role="combobox"]')?.textContent,
      [...document.querySelectorAll('p')].map(({ textContent }) => textContent).find((text) => /^From the tile: (On|Never)/.test(text ?? '')) ?? null,
    ])
  }
  expect(await reset(0)).toEqual(['Use tile default', 'From the tile: On leaving the map'])
  await savePicture(page, 'reset from the tile')
  await reset(1)
  await choose(page, 'Reset behavior', 'Never (destroyed only once)')
  await openReactions(page)
  await choose(page, 'Reset behavior', 'On leaving the map group')
  await savePicture(page, 'reset of a tile')
  await saveAndReload(page)
  expect(await reset(0)).toEqual(['Use tile default', 'From the tile: On leaving the map group'])
  expect(await reset(1)).toEqual(['Never (destroyed only once)', null])
  await choose(page, 'Reset behavior', 'Use tile default')
  expect(await reset(1)).toEqual(await reset(0))
})

test('TESS-516: saved drops can be collected in the game, and what is left behind is gone', async () => {
  const page = await openPage('meadow=yes')
  await openReactions(page)
  await page.fill('spinbutton', '5 rupees (%)', '100')
  await page.click('button', 'Close')
  await select(page, 'Enemies', 4, 0)
  await choose(page, 'Chances', 'Custom')
  await page.fill('spinbutton', '10 rupees (%)', '100')
  await saveAndReload(page)

  const { walk } = await play(page)
  /** The HUD is the upper ninth of the picture. */
  const hud = () => page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas:focus')!
    return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height / 9).data.join()
  })
  const strike = async () => {
    await page.press('j')
    await new Promise((resolve) => { setTimeout(resolve, 400) })
  }
  /** The name is above the canvas. */
  const mapName = () => page.evaluate(() => (
    [...document.querySelectorAll('button')].find(({ textContent }) => textContent === 'Show contacts')?.parentElement?.firstElementChild?.textContent
  ))
  const start = await hud()
  await walk('d')
  await strike()
  await strike()
  expect(await hud()).toBe(start)
  await savePicture(page, 'drop of a bush')
  await walk('d')
  const withFive = await hud()
  expect(withFive).not.toBe(start)
  await strike()
  await savePicture(page, 'drop of an enemy')
  await walk('d')
  const withFifteen = await hud()
  expect([start, withFive]).not.toContain(withFifteen)

  // The last bush drops, too, but the player goes around it to the ruins.
  await strike()
  await strike()
  await savePicture(page, 'drop that is left behind')
  await walk('s')
  await walk('d')
  await walk('w')
  await savePicture(page, 'ruins')
  expect(await mapName()).toBe('Ruins')
  // The warp leads back to the cell of the last bush.
  await walk('a')
  await savePicture(page, 'back in the village')
  expect(await mapName()).toBe('Village')
  expect(await hud()).toBe(withFifteen)
})
