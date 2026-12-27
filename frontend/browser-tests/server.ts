import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const IMAGE = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32" shape-rendering="crispEdges">
  <rect width="64" height="32" fill="#3f6f4f"/><path d="M0 0h16v16H0zM32 0h16v16H32zM16 16h16v16H16zM48 16h16v16H48z" fill="#5d9b6f"/>
</svg>`

/** Serves the test app. It has no backend, so every image is the same one. */
export async function startServer() {
  const server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('..', import.meta.url)),
    cacheDir: 'node_modules/.vite-browser-tests',
    logLevel: 'error',
    plugins: [react(), {
      name: 'test-images',
      configureServer({ middlewares }) {
        middlewares.use('/assets', (_request, response) => {
          response.setHeader('Content-Type', 'image/svg+xml')
          response.end(IMAGE)
        })
      },
    }],
    // Otherwise the page reloads when Vite finds these packages.
    optimizeDeps: { entries: ['browser-tests/app/index.html'] },
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  })
  await server.listen()
  const address = server.httpServer?.address()
  if (!address || typeof address === 'string') throw new Error('The test server has no port.')
  return {
    url: (path: string) => `http://127.0.0.1:${address.port}/browser-tests/app/index.html?path=${encodeURIComponent(path)}`,
    stop: () => server.close(),
  }
}
