import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { startChrome, type Chrome } from './chrome'
import { startServer } from './server'

const SCREENSHOTS = process.env.BROWSER_TEST_SCREENSHOTS
const CELL = 44
const GAP = 16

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

test('TESS-508: the previews of the corners line up with the edges, and one click opens a corner', async () => {
  const page = await chrome.openPage(server.url('/dashboard?group=1'), { width: 1600, height: 1100 })
  onTestFinished(async () => { await page.close() })
  await page.findElement('[data-cx="0"][data-cy="0"]')
  await page.settle()
  if (SCREENSHOTS) {
    await mkdir(SCREENSHOTS, { recursive: true })
    await writeFile(join(SCREENSHOTS, 'neighbor maps.png'), await page.screenshot())
  }

  /** The outline of the shown cells of each map, relative to the open map. */
  const places = await page.evaluate(() => {
    const origin = document.querySelector('[data-cx="0"][data-cy="0"]')!.getBoundingClientRect()
    const result: Record<string, number[]> = {}
    for (const cell of document.querySelectorAll('canvas[aria-label^="map "]')) {
      const name = cell.getAttribute('aria-label')!.split('-')[0]
      const { left, top, right, bottom } = cell.getBoundingClientRect()
      const place = [left - origin.left, top - origin.top, right - origin.left, bottom - origin.top].map(Math.round)
      const known = result[name] ?? place
      result[name] = [Math.min(known[0], place[0]), Math.min(known[1], place[1]), Math.max(known[2], place[2]), Math.max(known[3], place[3])]
    }
    return result
  })
  // The start and the end of a preview before, beside and after the open map.
  const ranges = (cells: number) => [[-GAP - 3 * CELL, -GAP], [0, cells * CELL], [cells * CELL + GAP, (cells + 3) * CELL + GAP]]
  const expected: Record<string, number[]> = {}
  ranges(4).forEach(([top, bottom], row) => ranges(5).forEach(([left, right], col) => {
    if (col !== 1 || row !== 1) expected[`map ${col} ${row}`] = [left, top, right, bottom]
  }))
  expect(places).toEqual(expected)

  await page.clickElement('canvas[aria-label="map 2 2-1-1"]')
  // The map in the last corner has two of them and the village as neighbors.
  await page.waitFor('the neighbors of the corner', () => page.evaluate(() => (
    new Set([...document.querySelectorAll('canvas[aria-label^="map "]')].map((cell) => cell.getAttribute('aria-label')!.split('-')[0])).size === 2
  )))
})
