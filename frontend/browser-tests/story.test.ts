import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest'
import { startChrome, type Chrome, type Page } from './chrome'
import { startServer } from './server'
import { cell, choose, play, saveAndReload, savePicture, selectStep } from './steps'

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

type PhaseName = 'Standard' | 'Search' | 'Homecoming'

async function openTab(page: Page, name: 'Objects' | 'Enemies' | 'NPCs' | 'Events', tool: 'Select' | 'Brush' | 'Eraser') {
  await page.click('tab', name)
  await page.click('button', tool)
}

const selectPhase = (page: Page, name: PhaseName) => choose(page, 'Story phase', name)

async function openMap(page: Page, name: string) {
  await page.clickText(name)
  await page.findElement(cell(0, 0))
  await page.settle()
}

/** What the map area shows: "name at x, y" for everything that is placed, and the images of the background. */
const readMap = (page: Page) => page.evaluate(() => {
  const actors = [...document.querySelectorAll('[data-testid="npc-layer"] [role="img"], [data-testid="enemy-layer"] [role="img"]')].map((element) => element.getAttribute('aria-label')!)
  const images = [...document.querySelectorAll<HTMLElement>('[data-cx]')].flatMap((cell) => (
    [...cell.querySelectorAll('img')].map(({ alt, src }) => ({ alt, place: `${cell.dataset.cx}, ${cell.dataset.cy}`, file: new URL(src).pathname }))
  ))
  const isBackground = ({ alt }: { alt: string }) => alt.startsWith('cell-')
  return {
    placed: [...actors, ...images.filter((image) => !isBackground(image)).map(({ alt, place }) => `${alt} at ${place}`)].sort(),
    background: images.filter(isBackground).map(({ place, file }) => `${place}: ${file}`),
  }
})

/** The game shows it above the canvas. */
const playedMap = (page: Page) => page.evaluate(() => (
  [...document.querySelectorAll('button')].find(({ textContent }) => textContent === 'Show contacts')?.parentElement?.firstElementChild?.textContent
))

async function addPhases(page: Page) {
  await page.click('button', 'Project')
  await page.click('menuitem', 'Story…')
  for (const [index, name] of ['Search', 'Homecoming'].entries()) {
    await page.click('button', 'Add phase')
    await page.fill('textbox', `Name of phase ${index + 2}`, name)
  }
  await page.click('button', 'Save Changes')
  await page.find('combobox', 'Story phase')
}

/** The elder stands to the left of the start, the scout below it, and the barricade is on the way to the ruins. */
async function buildStandard(page: Page) {
  await openTab(page, 'NPCs', 'Brush')
  await page.clickText('Hero')
  await page.clickElement(cell(0, 0))
  await choose(page, 'Says', 'New message')
  await page.fill('textbox', 'Text', 'Will you help us?')
  await page.click('button', 'Add answers or gifts…')
  await page.click('button', 'New answer')
  await page.fill('textbox', 'Answer text', 'No')
  await page.click('button', 'New answer')
  await page.fill('textbox', 'Answer text', 'Yes')
  await choose(page, 'Answer leads to', 'New step')
  await choose(page, 'Advance the story from phase', 'Standard')
  await selectStep(page, 2)
  await page.fill('textbox', 'Text', 'Then go!')
  await page.click('button', 'Save dialog')

  await openTab(page, 'NPCs', 'Brush')
  await page.clickElement(cell(1, 1))
  await choose(page, 'Says', 'New message')
  await page.fill('textbox', 'Text', 'I keep watch.')

  await openTab(page, 'Objects', 'Brush')
  // The first tile of the palette.
  await page.clickElement('canvas[aria-label="Tile 0"]')
  await page.clickElement(cell(3, 0))
}

async function buildSearch(page: Page) {
  await selectPhase(page, 'Search')
  await openTab(page, 'NPCs', 'Select')
  await page.clickElement(cell(1, 1))
  await page.fill('spinbutton', 'Column', '3')
  await page.clickElement(cell(0, 0))
  await page.click('button', 'Edit in Search')
  await page.click('button', 'Edit dialog…')
  await page.fill('textbox', 'Text', 'Still here?')
  await page.click('button', 'Save dialog')
  await openTab(page, 'Objects', 'Eraser')
  await page.clickElement(cell(3, 0))

  await openMap(page, 'Ruins')
  await openTab(page, 'Enemies', 'Brush')
  await page.clickText('Guardian')
  await page.clickElement(cell(4, 0))
  await openTab(page, 'Enemies', 'Select')
  await page.clickElement(cell(4, 0))
  await choose(page, 'Returns', 'Never')
  await page.click('switch', 'Boss')
  await page.click('switch', 'Sends trigger')
  await page.click('tab', 'Events')
  await page.click('button', 'Story')
  await page.click('button', 'Brush')
  await page.clickElement(cell(5, 1))
  await choose(page, 'Runs', 'When it receives a trigger')
  await page.find('combobox', 'Trigger IDs')
}

async function buildHomecoming(page: Page) {
  await openMap(page, 'Village')
  await selectPhase(page, 'Homecoming')
  await openTab(page, 'NPCs', 'Select')
  await page.clickElement(cell(0, 0))
  await choose(page, 'Says', 'New message')
  await page.fill('textbox', 'Text', 'Welcome home!')
}

const PHASES: Array<{ name: PhaseName; village: string[]; ruins: string[] }> = [
  { name: 'Standard', village: ['Barricade at 3, 0', 'Hero at 0, 0', 'Hero at 1, 1'], ruins: [] },
  { name: 'Search', village: ['Hero at 0, 0', 'Hero at 3, 1'], ruins: ['Guardian at 4, 0'] },
  { name: 'Homecoming', village: ['Hero at 0, 0', 'Hero at 3, 1'], ruins: ['Guardian at 4, 0'] },
]

test('TESS-499: a village changes through three phases, in the editor, after a reload and in the game', async () => {
  const page = await chrome.openPage(server.url('/dashboard?village=1'), { width: 1440, height: 900 })
  onTestFinished(async () => {
    await savePicture(page, 'story village end')
    await page.close()
  })
  await page.findElement(cell(0, 0))
  await page.settle()
  const { background } = await readMap(page)
  expect(background).toHaveLength(16)
  await addPhases(page)
  await buildStandard(page)
  await buildSearch(page)
  await buildHomecoming(page)
  await saveAndReload(page)

  for (const { name, village } of PHASES) {
    await selectPhase(page, name)
    expect(await readMap(page), `village in ${name}`).toEqual({ placed: village, background })
    await savePicture(page, `story village ${name}`)
  }
  await openMap(page, 'Ruins')
  for (const { name, ruins } of PHASES) {
    await selectPhase(page, name)
    expect((await readMap(page)).placed, `ruins in ${name}`).toEqual(ruins)
  }
  // The phase that the editor shows does not matter for the game.
  await openMap(page, 'Village')

  const game = await play(page)
  /** Answers the elder, who is to the left. */
  const ask = async (question: string, answer: 'No' | 'Yes') => {
    await game.act(question)
    await game.act('Yes')
    if (answer === 'Yes') await page.press('s')
  }
  const hear = async (text: string) => {
    await game.act(text)
    await game.close(text)
  }
  /** The scout is below the start, and the barricade keeps the player away from the ruins. */
  const checkStandard = async () => {
    await game.walk('s')
    await hear('I keep watch.')
    await game.walk('d')
    expect(await playedMap(page)).toBe('Village')
    await game.walk('a')
    await ask('Will you help', 'No')
    await game.close('Yes')
  }

  await checkStandard()
  await savePicture(page, 'story game Standard')
  // The refusal has changed nothing.
  await checkStandard()

  await ask('Will you help', 'Yes')
  await game.act('Then go!')
  await game.close('Then go!')
  await savePicture(page, 'story game Search')
  await ask('Still here?', 'No')
  await game.close('Yes')
  // The old cell of the scout is free, and the new one is not.
  await game.walk('s')
  await game.walk('d')
  await hear('I keep watch.')

  // The barricade is gone, so the player gets to the ruins and is stopped by the boss.
  await game.walk('w')
  await game.walk('d')
  await game.walk('d')
  expect(await playedMap(page)).toBe('Ruins')
  await savePicture(page, 'story game boss')
  await page.press('j')
  await new Promise((resolve) => { setTimeout(resolve, 500) })
  await game.walk('a')
  await game.walk('a')
  expect(await playedMap(page)).toBe('Village')
  await hear('Welcome home!')
  await game.walk('s')
  await game.walk('d')
  await hear('I keep watch.')
  await savePicture(page, 'story game Homecoming')

  // The end is where the scout was in the way at first.
  await game.walk('a')
  await page.click('button', 'Restart')
  await page.findElement('canvas:focus')
  await checkStandard()
}, 240_000)
