import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { startChrome, type Chrome } from './chrome'
import { startServer } from './server'
import { cell } from './steps'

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

test('TESS-339: one drag and one click add a 4x2 block to a new group', async () => {
  const page = await chrome.openPage(server.url('/dashboard'), { width: 1440, height: 900 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  await page.click('button', 'Assets')
  await page.click('menuitem', 'Edit Tileset…')
  await page.clickText('Outdoor')
  await page.click('button', 'New group')
  await page.click('button', 'Add tiles from image')
  await page.click('button', 'Use tiles.png')
  await page.settle()
  const image = await page.waitFor('the image', () => page.evaluate(() => {
    const box = document.querySelector('img[alt="Tileset source"]')?.getBoundingClientRect()
    return box && box.width > 0 ? { left: box.left, top: box.top, right: box.right, bottom: box.bottom } : null
  }))
  const mouse = (type: string, x: number, y: number) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 })
  // From the lower right tile to a point outside of the image.
  await mouse('mousePressed', image.right - 5, image.bottom - 5)
  await mouse('mouseMoved', image.left + 40, image.top + 40)
  await mouse('mouseMoved', image.left - 15, image.top - 15)
  await mouse('mouseReleased', image.left - 15, image.top - 15)
  await page.waitFor('8 selected tiles', () => page.evaluate(() => document.querySelectorAll('[data-region="selected"]').length === 8))
  const add = await page.evaluate(() => [...document.querySelectorAll('button')].map(({ textContent }) => textContent ?? '').find((text) => text.startsWith('Add to ')))
  await page.click('button', add!)
  await page.waitFor('the size of the group', () => page.evaluate(() => document.querySelector('[data-testid="groups"] [aria-current="true"]')?.textContent?.includes('4x2 · 8 tiles')))
  expect(add).toMatch(/^Add to /)
})
