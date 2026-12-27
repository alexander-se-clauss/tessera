import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    // They need Chrome and have their own configuration.
    exclude: [...configDefaults.exclude, 'browser-tests/**'],
  },
})
