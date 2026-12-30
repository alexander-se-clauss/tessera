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

async function openReactions(page: Page) {
  await page.click('button', 'Assets')
  await page.click('menuitem', 'Edit Tileset…')
  await page.clickText('Outdoor')
  await page.clickText('Chests')
  await page.clickElement('[data-testid="layout"] canvas, [data-testid="layout"] img')
  await page.click('tab', 'Reactions')
  await page.settle()
}

const values = (page: Page) => page.evaluate(() => ({
  fields: [...document.querySelectorAll('[role="dialog"] [role="combobox"]')].map((field) => (field instanceof HTMLInputElement ? field.value : field.textContent)),
  hitPoints: document.querySelector<HTMLInputElement>('[role="dialog"] input[type="number"]')?.value,
}))

test('TESS-511: a destructible tile keeps its hit points, outcome and reactions after a reload', async () => {
  const page = await chrome.openPage(server.url('/dashboard'), { width: 1440, height: 900 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  await openReactions(page)
  await page.fill('spinbutton', 'Hit points', '3')
  await savePicture(page, 'destructible tile with a state')
  await choose(page, 'When destroyed', 'Empty')
  // The first row is "blade" with damage, so this is the one of "fire".
  await page.evaluate(() => { document.querySelector('[aria-label="Reaction to fire"] [role="combobox"]:not(input)')?.setAttribute('data-reaction', '') })
  await page.clickElement('[data-reaction]')
  await page.click('option', 'Destroy')
  await page.settle()
  const edited = await values(page)
  expect(edited.hitPoints).toBe('3')
  expect(edited.fields).toEqual(expect.arrayContaining(['Empty', 'blade', 'Take damage', 'fire', 'Destroy']))
  await savePicture(page, 'destructible tile')

  await saveAndReload(page)
  await openReactions(page)
  expect(await values(page)).toEqual(edited)
})
