import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { startChrome, type Chrome } from './chrome'
import { startServer } from './server'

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

test('TESS-505: the menu beside Play fits into a small window and gives the focus back', async () => {
  const page = await chrome.openPage(server.url('/dashboard?start=test'), { width: 1280, height: 600 })
  onTestFinished(async () => { await page.close() })
  await page.findElement('[data-testid="test-position-mark"]')
  await page.click('button', 'Start position')
  await page.find('button', 'Clear test position')
  await page.settle()
  if (SCREENSHOTS) {
    await mkdir(SCREENSHOTS, { recursive: true })
    await writeFile(join(SCREENSHOTS, 'start menu.png'), await page.screenshot())
  }
  const box = await page.evaluate(() => {
    const menu = document.querySelector('[role="group"][aria-label="Start position"]')!
    const { top, bottom } = menu.getBoundingClientRect()
    return { top, bottom, toolbar: document.querySelector('[aria-label="Play"]')!.getBoundingClientRect().top, isCut: menu.scrollHeight > menu.clientHeight }
  })
  expect(box.isCut).toBe(false)
  expect(box.top).toBeGreaterThan(0)
  expect(box.bottom).toBeLessThanOrEqual(box.toolbar)

  await page.press('Escape')
  await page.waitFor('the focus on the button', () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Start position'))
})
