import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { startChrome, type Chrome } from './chrome'
import { startServer } from './server'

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

test.each([
  ['Events', 2, 2, 'col 2, row 2'],
  ['Objects', 3, 1, 'col 3, row 1'],
])('TESS-506: %s: tells the position of the selection only while it is scrolled out of view', async (tab, x, y, position) => {
  const page = await chrome.openPage(server.url('/dashboard'), { width: 1280, height: 600 })
  onTestFinished(async () => { await page.close() })
  const cell = `[data-cx="${x}"][data-cy="${y}"]`
  await page.findElement(cell)
  await page.click('tab', tab)
  await page.click('button', 'Select')
  await page.clickElement(cell)
  await page.findElement(`${cell}`)
  await page.settle()
  const isShown = () => page.evaluate((text) => [...document.querySelectorAll('p')].some((element) => element.textContent === text), position)
  expect(await isShown()).toBe(false)

  /** Moves the map by pushing it away inside of its scroll area. */
  const setGap = (gap: string) => page.evaluate((selector, gap) => {
    const area = [...function* () {
      for (let element = document.querySelector(selector)!.parentElement; element; element = element.parentElement) yield element
    }()].find((element) => getComputedStyle(element).overflowY === 'auto')!
    ;(area.firstElementChild as HTMLElement).style.marginTop = gap
  }, cell, gap)
  await setGap('2000px')
  await page.waitFor('the position', isShown)
  await setGap('')
  await page.waitFor('no position', async () => !await isShown())
})
