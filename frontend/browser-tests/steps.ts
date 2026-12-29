import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from './chrome'

/** What several tests do in the editor and in the game. */

/** Set it to look at the pages yourself. */
const SCREENSHOTS = process.env.BROWSER_TEST_SCREENSHOTS

export const cell = (x: number, y: number) => `[data-cx="${x}"][data-cy="${y}"]`

export async function savePicture(page: Page, name: string) {
  if (!SCREENSHOTS) return
  await mkdir(SCREENSHOTS, { recursive: true })
  await writeFile(join(SCREENSHOTS, `${name}.png`), await page.screenshot())
}

export async function choose(page: Page, field: string, option: string) {
  await page.click('combobox', field)
  await page.click('option', option)
}

/** In the list of steps, because the fields for the targets show the same titles. */
export async function selectStep(page: Page, number: number) {
  await page.evaluate((number) => {
    document.querySelector('[data-step]')?.removeAttribute('data-step')
    const rows = [...document.querySelectorAll('[aria-label="Steps"] button[aria-pressed]')]
    rows.find(({ textContent }) => textContent?.startsWith(`${number}. `))?.setAttribute('data-step', '')
  }, number)
  await page.clickElement('[data-step]')
}

export async function saveAndReload(page: Page) {
  await new Promise((resolve) => { setTimeout(resolve, 1500) })
  await page.waitFor('the end of all saves', () => page.evaluate(() => [...document.querySelectorAll('*')].some(({ textContent }) => textContent === 'Saved')))
  await page.evaluate(() => { Object.assign(window, { isOldPage: true }) })
  await page.send('Page.reload')
  await page.waitFor('the reloaded page', () => page.evaluate(() => !('isOldPage' in window) && document.querySelector('[data-cx="0"]') !== null))
  await page.settle()
}

/** Starts the game. Its texts are only on the canvas, so they are recorded while they are drawn. */
export async function play(page: Page) {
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
  const hold = async (key: string, time: number) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key })
    await pause(time)
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key })
  }
  await page.findElement('canvas:focus')
  return {
    visible,
    /** The character is next to the player and blocks it, so the player only turns. */
    turn: (key: 'a' | 'd') => hold(key, 300),
    /** Long enough for a small map, so the player stops at the first obstacle or at the border. */
    walk: (key: 'w' | 'a' | 's' | 'd') => hold(key, 2500),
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
