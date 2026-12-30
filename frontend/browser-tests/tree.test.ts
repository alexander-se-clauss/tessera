import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { startChrome, type Chrome } from './chrome'
import { startServer } from './server'
import { cell, savePicture } from './steps'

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

test('TESS-507: project tree and dialog steps align in the same way, also with long names and deep paths', async () => {
  const page = await chrome.openPage(server.url('/dashboard?tree=long'), { width: 1024, height: 800 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()

  /** Rows with an arrow: their indentation, the distances of arrow and text from the row, and whether something sticks out. */
  const readRows = (root: string) => page.evaluate((root) => [...document.querySelectorAll(`${root} [data-tree-row]`)].map((row) => {
    const box = row.getBoundingClientRect()
    const arrow = row.querySelector('button[aria-expanded] svg')?.getBoundingClientRect()
    const branch = row.closest('[data-tree-branch]')?.getBoundingClientRect()
    const parent = row.closest(root)!.getBoundingClientRect()
    return {
      arrow: arrow ? Math.round(arrow.left - box.left) : null,
      inset: branch ? Math.round(box.left - branch.left) : 0,
      isInside: box.right <= parent.right + 0.5 && [...row.children].every((child) => child.getBoundingClientRect().right <= box.right),
    }
  }), root)

  const explorer = await readRows('body')
  await savePicture(page, 'tree explorer')
  await page.click('tab', 'Events')
  await page.click('button', 'Select')
  await page.clickElement(cell(4, 0))
  await page.click('button', 'Edit dialog…')
  await page.find('button', 'Save dialog')
  await page.settle()
  const steps = await readRows('[aria-label="Steps"]')
  await savePicture(page, 'tree dialog')

  expect(steps.length).toBeGreaterThan(12)
  expect([...explorer, ...steps].every(({ isInside }) => isInside)).toBe(true)
  const values = (rows: typeof steps, key: 'arrow' | 'inset') => new Set(rows.map((row) => row[key]).filter((value) => value))
  expect(values(steps, 'inset')).toEqual(values(explorer, 'inset'))
  expect([...values(explorer, 'arrow')]).toEqual(expect.arrayContaining([...values(steps, 'arrow')]))
})

test('TESS-507: the project tree works with the keyboard', async () => {
  const page = await chrome.openPage(server.url('/dashboard?tree=long'), { width: 1280, height: 800 })
  onTestFinished(async () => { await page.close() })
  await page.findElement(cell(0, 0))
  await page.settle()
  const focused = () => page.evaluate(() => {
    const element = document.activeElement
    return [element?.getAttribute('aria-label') ?? element?.textContent, element && getComputedStyle(element).outlineStyle]
  })
  /** Without waiting for animations: the focus of an icon button never stops pulsating. */
  const press = async (key: 'Tab' | 'Enter') => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: { Tab: 9, Enter: 13 }[key], text: key === 'Enter' ? '\r' : undefined })
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key })
  }
  const NAME = 'The overworld with a name that does not fit'
  await page.send('DOM.focus', { backendNodeId: await page.find('button', 'Add map') })
  await press('Tab')
  expect(await focused()).toEqual([`Collapse ${NAME}`, 'solid'])
  await press('Enter')
  expect(await focused()).toEqual([`Expand ${NAME}`, 'solid'])
  await press('Enter')
  await press('Tab')
  await press('Tab')
  expect((await focused())[0]).toBe('Add map to group')
  await press('Tab')
  expect(await focused()).toEqual(['The village with a name that does not fit either', 'solid'])
})
