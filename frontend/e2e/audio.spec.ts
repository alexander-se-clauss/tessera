import type { Page } from '@playwright/test'
import { expect, test } from './test.ts'

const SAMPLE_RATE = 8000

/** Two seconds of a quiet tone. */
function wav() {
  const samples = SAMPLE_RATE * 2
  const file = Buffer.alloc(44 + samples * 2)
  file.write('RIFF', 0)
  file.writeUInt32LE(36 + samples * 2, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(SAMPLE_RATE, 24)
  file.writeUInt32LE(SAMPLE_RATE * 2, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(samples * 2, 40)
  for (let index = 0; index < samples; index += 1) {
    file.writeInt16LE(Math.round(Math.sin(index * 2 * Math.PI * 440 / SAMPLE_RATE) * 2000), 44 + index * 2)
  }
  return file
}

/** An own account, because other tests expect the shared one to have no projects. */
async function createProject(page: Page, username: string, project: string) {
  await page.goto('/register')
  await page.getByRole('textbox', { name: 'Username' }).fill(username)
  for (const field of await page.locator('input[type="password"]').all()) await field.fill('only-for-e2e-tests1')
  await page.locator('button[type="submit"]').click()
  await expect(page).toHaveURL('/projects')
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByRole('dialog').getByRole('textbox').first().fill(project)
  await page.getByRole('dialog').getByRole('button', { name: /create/i }).click()
  await expect(page).toHaveURL('/dashboard')
}

async function openSounds(page: Page) {
  await page.getByRole('button', { name: 'Project', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Configure Sounds…' }).click()
}

async function reload(page: Page, project: string) {
  await page.reload()
  await expect(page).toHaveURL('/projects')
  await page.getByText(project).first().click()
  await expect(page).toHaveURL('/dashboard')
}

test('TESS-478, TESS-480: an uploaded song plays and stays chosen after the page was reloaded', async ({ page }) => {
  await createProject(page, 'musician', 'Concert')

  const openLibrary = async () => {
    await page.getByRole('button', { name: 'Assets' }).click()
    await page.getByRole('menuitem', { name: 'Music & Sounds…' }).click()
  }
  await openLibrary()
  await page.locator('input[type="file"]').setInputFiles({ name: 'Village.wav', mimeType: 'audio/wav', buffer: wav() })
  await expect(page.getByRole('button', { name: 'Play Village' })).toBeVisible()
  await page.getByRole('dialog').getByText('Close', { exact: true }).click()

  await openSounds(page)
  await page.getByRole('combobox', { name: 'Exploration' }).click()
  await page.getByRole('option', { name: 'Village', exact: true }).click()
  await page.getByRole('button', { name: 'Save Changes' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await reload(page, 'Concert')
  await openSounds(page)
  await expect(page.getByRole('combobox', { name: 'Exploration' })).toHaveText('Village')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await openLibrary()
  const file = page.waitForResponse((response) => response.url().includes('/audio/') && response.url().endsWith('.wav'))
  await page.getByRole('button', { name: 'Play Village' }).click()
  expect((await file).ok()).toBe(true)
  // A clip that cannot be played ends at once with a message. Music goes on beyond its end.
  await page.waitForTimeout(2500)
  await expect(page.getByText('cannot play')).toHaveCount(0)
  await page.getByRole('button', { name: 'Stop Village' }).click()
  await expect(page.getByRole('button', { name: 'Play Village' })).toBeVisible()
})

test('TESS-488: the included sounds fill a new project, can be replaced, and stay after the page was reloaded', async ({ page }) => {
  await createProject(page, 'adventurer', 'Quest')
  await openSounds(page)
  await page.getByRole('button', { name: 'Use “Adventure”' }).click()
  const exploration = page.getByRole('combobox', { name: 'Exploration' })
  await expect(exploration).toHaveText('Overworld')
  for (const song of ['Village', 'Dungeon', 'Battle', 'Boss battle', 'Overworld']) {
    await exploration.click()
    await page.getByRole('option', { name: `${song} Included`, exact: true }).click()
    // The first one of the three pickers.
    await page.getByRole('button', { name: `Play ${song}`, exact: true }).first().click()
    await page.waitForTimeout(500)
    await expect(page.getByText('cannot play')).toHaveCount(0)
    await page.getByRole('button', { name: `Stop ${song}`, exact: true }).first().click()
  }
  await exploration.click()
  await page.getByRole('option', { name: 'Village Included' }).click()
  await page.getByRole('tab', { name: 'World' }).click()
  await page.getByRole('combobox', { name: 'Footstep' }).click()
  await page.getByRole('option', { name: 'Off', exact: true }).click()
  await page.getByRole('button', { name: 'Save Changes' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await reload(page, 'Quest')
  await openSounds(page)
  await expect(exploration).toHaveText('Village')
  await expect(page.getByRole('combobox', { name: 'Boss battle' })).toHaveText('Boss battle')
  await page.getByRole('tab', { name: 'World' }).click()
  await expect(page.getByRole('combobox', { name: 'Footstep' })).toHaveText('Off')
  await expect(page.getByRole('combobox', { name: 'Chest opens' })).toHaveText('Chest')
})
