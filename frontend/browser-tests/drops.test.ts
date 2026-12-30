import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { startChrome, type Chrome, type Page } from './chrome'
import { startServer } from './server'
import { cell, choose, savePicture, saveAndReload } from './steps'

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

async function openPage() {
  const page = await chrome.openPage(server.url('/dashboard?drops=siblings'), { width: 1440, height: 900 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  return page
}

/** Shows the placements of a kind and returns what the inspector says about the one in a cell. */
const kinds = { Objects: 0, Enemies: 2 }
async function select(page: Page, kind: keyof typeof kinds, x: number) {
  await page.click('tab', kind)
  await page.click('button', 'Select')
  await page.clickElement(cell(x, kinds[kind]))
  await page.find('combobox', 'Chances')
}

const shown = (page: Page) => page.evaluate(() => {
  const text = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].map((element) => (element instanceof HTMLInputElement ? element.value : element.innerText))
  const mode = [...document.querySelectorAll('.MuiInputLabel-root')].find(({ textContent }) => textContent === 'Chances')?.parentElement?.querySelector('[role="combobox"]')?.textContent
  const from = [...document.querySelectorAll('p')].find(({ textContent }) => textContent?.startsWith('From the '))?.textContent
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
  expect(await shown(page)).toEqual(expect.arrayContaining(['25', '6', '3', '1', '65%']))
})
