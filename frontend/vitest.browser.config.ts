import { defineConfig } from 'vitest/config'

/** Tests of the rendered app in an installed Chrome: `npm run test:browser`. */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['browser-tests/**/*.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
})
