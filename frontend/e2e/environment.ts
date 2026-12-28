import react from '@vitejs/plugin-react'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createServer as createSocket, type AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { USER } from './user.ts'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const START_TIMEOUT = 120_000

/** Each checkout has its own containers, so that tests can run in several of them at once. */
const PROJECT = `tessera-e2e-${createHash('sha256').update(ROOT).digest('hex').slice(0, 8)}`

const compose = (args: string[], stdio: 'inherit' | 'pipe' = 'inherit') => execFileSync(
  // An empty file, so that Compose never reads the settings of the normal environment.
  'docker', ['compose', '--project-name', PROJECT, '--env-file', '/dev/null', '--file', 'docker-compose.e2e.yml', ...args],
  { cwd: ROOT, stdio, encoding: 'utf8', env: { ...process.env, E2E_USERNAME: USER.username, E2E_PASSWORD: USER.password } },
)

/** Starts an empty database, the backend and the frontend. Playwright calls the returned function after the tests. */
export default async function startEnvironment() {
  // Also the image. The next build takes it from the cache.
  const removeContainers = () => { compose(['down', '--remove-orphans', '--rmi', 'local']) }
  // A run that was killed can have left some behind, with its data.
  removeContainers()
  try {
    compose(['up', '--build', '--detach'])
    const backend = `http://${compose(['port', 'backend', '8080'], 'pipe').trim()}`
    await waitForBackend(backend)
    const frontend = await startFrontend(backend)
    process.env.E2E_BASE_URL = frontend.url
    return async () => {
      await frontend.stop()
      removeContainers()
    }
  } catch (error) {
    compose(['logs', '--tail', '100'])
    removeContainers()
    throw error
  }
}

async function waitForBackend(url: string) {
  const end = Date.now() + START_TIMEOUT
  while (Date.now() < end) {
    const isUp = await fetch(`${url}/actuator/health`).then(({ ok }) => ok, () => false)
    if (isUp) return
    await new Promise((resolve) => { setTimeout(resolve, 500) })
  }
  throw new Error(`The backend did not start within ${START_TIMEOUT / 1000} s.`)
}

/** Vite takes its usual port instead of 0, and this one belongs to the normal environment. */
const findFreePort = () => new Promise<number>((resolve, reject) => {
  const socket = createSocket()
  socket.once('error', reject)
  socket.listen(0, '127.0.0.1', () => {
    const { port } = socket.address() as AddressInfo
    socket.close(() => { resolve(port) })
  })
})

async function startFrontend(backend: string) {
  const port = await findFreePort()
  // The host stays the one of the page, so the backend sees no request from another origin.
  const proxy = { target: backend, changeOrigin: false }
  const server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('..', import.meta.url)),
    // Not shared with a development server that is running.
    cacheDir: 'node_modules/.vite-e2e',
    logLevel: 'error',
    plugins: [react()],
    server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null, proxy: { '/api': proxy, '/assets': proxy } },
  })
  await server.listen()
  return { url: `http://127.0.0.1:${port}`, stop: () => server.close() }
}
