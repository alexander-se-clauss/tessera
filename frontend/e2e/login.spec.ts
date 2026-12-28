import { expect, test } from './test.ts'
import { USER } from './user.ts'

test('TESS-86: a user signs in and sees the project page of an empty database', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('textbox', { name: 'Username' }).fill(USER.username)
  const password = page.getByRole('textbox', { name: 'Password' })
  await password.fill(USER.password)
  await password.press('Enter')
  await expect(page).toHaveURL('/projects')
  await expect(page.getByText(`Welcome, ${USER.username}`)).toBeVisible()
  await page.getByRole('button', { name: 'Open project' }).click()
  await expect(page.getByRole('dialog').getByText('No projects available yet.')).toBeVisible()
})
