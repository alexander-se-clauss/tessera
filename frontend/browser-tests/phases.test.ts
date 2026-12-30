import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { startChrome, type Chrome, type Page } from './chrome'
import { startServer } from './server'

/** Set it to look at the editor yourself. */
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

async function selectPhase(page: Page, name: string) {
  await page.click('combobox', 'Story phase')
  await page.click('option', name)
}

const npcs = (page: Page) => page.evaluate(() => (
  [...document.querySelectorAll('[data-testid="npc-layer"] [role="img"]')].map((element) => element.getAttribute('aria-label'))
))

async function waitForSave(page: Page) {
  await new Promise((resolve) => { setTimeout(resolve, 1500) })
  await page.waitFor('the end of all saves', () => page.evaluate(() => [...document.querySelectorAll('*')].some(({ textContent }) => textContent === 'Saved')))
}

async function savePicture(page: Page, name: string) {
  if (!SCREENSHOTS) return
  await mkdir(SCREENSHOTS, { recursive: true })
  await writeFile(join(SCREENSHOTS, `${name}.png`), await page.screenshot())
}

test('TESS-501: an NPC moves in one phase, and a removed object is restored, also after a reload', async () => {
  const page = await chrome.openPage(server.url('/dashboard?story=1'), { width: 1440, height: 900 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  await savePicture(page, 'phase picker with shared tiles')

  // TESS-504: The picker is in the explorer, not above the map.
  const [picker, tabs] = await page.evaluate(() => [
    document.querySelector('[aria-label="Story phase"]')!.closest('.MuiFormControl-root')!.getBoundingClientRect().right,
    document.querySelector('[role="tablist"]')!.getBoundingClientRect().left,
  ])
  expect(picker).toBeLessThan(tabs)

  await page.click('tab', 'NPCs')
  await page.click('button', 'Select')
  await selectPhase(page, 'Search')
  await page.clickElement(cell(0, 2))
  await page.fill('spinbutton', 'Column', '1')
  // Without waiting for the save.
  await selectPhase(page, 'Standard')
  expect(await npcs(page)).toEqual(['Hero at 0, 2'])
  await selectPhase(page, 'Homecoming')
  expect(await npcs(page)).toEqual(['Hero at 1, 2'])
  await savePicture(page, 'phase inherited npc')

  await page.click('tab', 'Objects')
  await page.settle()
  await savePicture(page, 'phase removed object')
  await page.click('button', 'Restore Crate at 3, 1')
  await waitForSave(page)

  await page.evaluate(() => { Object.assign(window, { isOldPage: true }) })
  await page.send('Page.reload')
  await page.waitFor('the reloaded page', () => page.evaluate(() => !('isOldPage' in window) && document.querySelector('[data-cx="0"]') !== null))
  await page.settle()
  await page.click('tab', 'NPCs')
  expect(await npcs(page)).toEqual(['Hero at 0, 2'])
  await selectPhase(page, 'Search')
  expect(await npcs(page)).toEqual(['Hero at 1, 2'])
  await selectPhase(page, 'Homecoming')
  await page.click('tab', 'Objects')
  expect(await page.evaluate(() => document.querySelector('[aria-label^="Removed in"]'))).toBeNull()
})

test('TESS-497: removing an NPC that a later phase moves needs a confirmation', async () => {
  const page = await chrome.openPage(server.url('/dashboard?story=1'), { width: 1280, height: 800 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  await page.click('tab', 'NPCs')
  await page.click('button', 'Select')
  await selectPhase(page, 'Search')
  await page.clickElement(cell(0, 2))
  await page.fill('spinbutton', 'Column', '1')
  await selectPhase(page, 'Standard')
  await page.click('button', 'Eraser')
  await page.clickElement(cell(0, 2))
  await page.find('button', 'Remove anyway')
  await savePicture(page, 'phase notice')
  expect(await npcs(page)).toEqual(['Hero at 0, 2'])
  await page.click('button', 'Remove anyway')
  await page.waitFor('the removal', async () => (await npcs(page)).length === 0)
  await waitForSave(page)
  await selectPhase(page, 'Homecoming')
  expect(await npcs(page)).toEqual([])
})
