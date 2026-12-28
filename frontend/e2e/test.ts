import { test as base } from '@playwright/test'

/** Adds the errors of the page to the results of a failed test, next to its trace and screenshot. */
export const test = base.extend<{ consoleErrors: void }>({
  consoleErrors: [async ({ page }, runTest, testInfo) => {
    const errors: string[] = []
    page.on('console', (message) => { if (message.type() === 'error') errors.push(`${message.text()} (${message.location().url})`) })
    page.on('pageerror', (error) => { errors.push(error.stack ?? error.message) })
    await runTest()
    if (testInfo.status !== testInfo.expectedStatus && errors.length > 0) {
      await testInfo.attach('console errors', { body: errors.join('\n'), contentType: 'text/plain' })
    }
  }, { auto: true }],
})

export { expect } from '@playwright/test'
