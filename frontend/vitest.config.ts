import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Module mocks must run before any consumer imports the mocked dependency.
const isolated = [
  'src/app/shell/__tests__/productLogo.test.tsx',
  'src/features/landing/components/__tests__/landingNav.test.tsx',
  'src/features/auth/pages/__tests__/{accountErrors,footerLinks,login,registration}.test.tsx',
  'src/features/editor/__tests__/{gameStart,mapHover,mapKeyboard}.test.ts',
  'src/features/editor/components/__tests__/ProjectPicker.test.tsx',
  'src/features/editor/preview/components/__tests__/GameOverlay{,.runtimeData}.test.tsx',
]

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    // Only for tests that hang. One that goes on after its limit disturbs `act` of React, and with it all later files of its
    // shared worker. CI is several times slower than a local run.
    testTimeout: 20_000,
    projects: [
      {
        extends: true,
        // The browser and end-to-end tests need a browser and have their own configurations.
        test: { name: 'shared', isolate: false, exclude: [...configDefaults.exclude, 'browser-tests/**', 'e2e/**', ...isolated] },
      },
      {
        extends: true,
        test: { name: 'isolated', isolate: true, include: isolated },
      },
    ],
  },
})
