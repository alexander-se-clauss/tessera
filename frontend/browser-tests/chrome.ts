import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Controls an installed Chrome through its DevTools protocol, so the tests need no other package.
 * To be replaced by Playwright (TESS-476).
 */

const INSTALLED = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
]
const TIMEOUT = 10_000

type Result = Record<string, unknown>
type Answer = { id?: number; result?: Result; error?: { message: string } }
type AXNode = { ignored: boolean; name?: { value: string }; backendDOMNodeId: number }

export async function startChrome() {
  const path = process.env.CHROME_PATH ?? INSTALLED.find((candidate) => existsSync(candidate))
  if (!path) throw new Error('Chrome is not installed in a usual place. Set CHROME_PATH.')
  const profile = await mkdtemp(join(tmpdir(), 'tessera-chrome-'))
  const chrome = spawn(path, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--force-prefers-reduced-motion', 'about:blank',
    // The sandbox of Chrome is not available on the runners of GitHub.
    ...(process.env.CI ? ['--no-sandbox'] : []),
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  const exited = new Promise<void>((resolve) => { chrome.once('exit', () => resolve()) })

  const url = await new Promise<string>((resolve, reject) => {
    let output = ''
    chrome.stderr.on('data', (chunk) => {
      output += String(chunk)
      const match = /DevTools listening on (ws:\S+)/.exec(output)
      if (match) resolve(match[1])
    })
    chrome.once('error', reject)
    chrome.once('exit', () => reject(new Error(`Chrome did not start.\n${output}`)))
  })
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve)
    socket.addEventListener('error', reject)
  })

  let lastId = 0
  const waiting = new Map<number, (answer: Answer) => void>()
  socket.addEventListener('message', ({ data }) => {
    const answer = JSON.parse(String(data)) as Answer
    if (answer.id !== undefined) waiting.get(answer.id)?.(answer)
  })
  const send = (method: string, params: object = {}, sessionId?: string) => new Promise<Result>((resolve, reject) => {
    const id = lastId += 1
    waiting.set(id, ({ result, error }) => {
      waiting.delete(id)
      if (error) reject(new Error(`${method}: ${error.message}`))
      else resolve(result ?? {})
    })
    socket.send(JSON.stringify({ id, method, params, sessionId }))
  })

  return {
    async openPage(pageUrl: string, { width, height }: { width: number; height: number }) {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
      const page = createPage((method, params) => send(method, params, String(sessionId)), () => send('Target.closeTarget', { targetId }))
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
      await page.send('Page.navigate', { url: pageUrl })
      return page
    },
    async stop() {
      socket.close()
      chrome.kill()
      await exited
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    },
  }
}

export type Chrome = Awaited<ReturnType<typeof startChrome>>
export type Page = ReturnType<typeof createPage>

function createPage(send: (method: string, params?: object) => Promise<Result>, close: () => Promise<unknown>) {
  /** Runs a function in the page. It cannot use anything from outside except its arguments. */
  async function evaluate<Args extends unknown[], T>(run: (...args: Args) => T, ...args: Args): Promise<T> {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: `(${run.toString()})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true,
    }) as { result: { value: T }; exceptionDetails?: { text: string; exception?: { description?: string } } }
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }

  async function waitFor<T>(description: string, attempt: () => Promise<T | null | undefined | false>): Promise<T> {
    const end = Date.now() + TIMEOUT
    let lastError: unknown
    while (Date.now() < end) {
      try {
        const value = await attempt()
        if (value) return value
      } catch (error) {
        // The page can still be loading or rendering.
        lastError = error
      }
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    throw new Error(`Not found after ${TIMEOUT} ms: ${description}`, { cause: lastError })
  }

  /** The last element with this role and accessible name, because an open dialog is behind the rest of the page. */
  const find = (role: string, name: string) => waitFor(`${role} "${name}"`, async () => {
    const { root } = await send('DOM.getDocument', { depth: 0 }) as { root: { nodeId: number } }
    const { nodes } = await send('Accessibility.queryAXTree', { nodeId: root.nodeId, role }) as { nodes: AXNode[] }
    // MUI puts an invisible space in front of the text of a button with an icon.
    return nodes.findLast((node) => !node.ignored && node.name?.value.replaceAll('\u200B', '').trim() === name)?.backendDOMNodeId
  })

  const findElement = (selector: string) => waitFor(`element "${selector}"`, async () => {
    const { root } = await send('DOM.getDocument', { depth: 0 }) as { root: { nodeId: number } }
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector }) as { nodeId: number }
    const { node } = await send('DOM.describeNode', { nodeId }) as { node: { backendNodeId: number } }
    return node.backendNodeId
  })

  async function clickNode(backendNodeId: number) {
    await send('DOM.scrollIntoViewIfNeeded', { backendNodeId })
    const readQuad = async () => (await send('DOM.getContentQuads', { backendNodeId }) as { quads: number[][] }).quads[0]
    let quad = await readQuad()
    // A click would miss an element that still moves.
    await waitFor('end of the movement', async () => {
      const previous = quad
      quad = await readQuad()
      return quad.join() === previous.join()
    })
    const [left, top, , , right, bottom] = quad
    const point = { x: (left + right) / 2, y: (top + bottom) / 2, button: 'left', clickCount: 1 }
    await send('Input.dispatchMouseEvent', { ...point, type: 'mousePressed' })
    await send('Input.dispatchMouseEvent', { ...point, type: 'mouseReleased' })
    await settle()
  }

  /** Clicks the last element that has exactly this text. For tiles, rows and cells without a role. */
  async function clickText(text: string) {
    await waitFor(`text "${text}"`, () => evaluate((text) => {
      document.querySelector('[data-click-target]')?.removeAttribute('data-click-target')
      const element = [...document.body.querySelectorAll('*')].filter((candidate) => candidate.textContent === text).at(-1)
      element?.setAttribute('data-click-target', '')
      return element !== undefined
    }, text))
    await clickNode(await findElement('[data-click-target]'))
  }

  /** Waits for the end of all transitions. */
  const settle = () => waitFor('end of the animations', async () => {
    await new Promise((resolve) => setTimeout(resolve, 100))
    return evaluate(() => document.getAnimations().every(({ playState }) => playState !== 'running'))
  })

  return {
    send,
    evaluate,
    waitFor,
    find,
    findElement,
    clickText,
    click: async (role: string, name: string) => clickNode(await find(role, name)),
    /** For an element without a role or name, such as a cell of the map. */
    clickElement: async (selector: string) => clickNode(await findElement(selector)),
    settle,
    async press(key: string) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: { Tab: 9, Escape: 27, Enter: 13 }[key], text: key === 'Enter' ? '\r' : undefined })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key })
      await settle()
    },
    /** Replaces the content of a field. */
    async fill(role: string, name: string, text: string) {
      await send('DOM.focus', { backendNodeId: await find(role, name) })
      await evaluate(() => { (document.activeElement as HTMLInputElement).select() })
      if (text) await send('Input.insertText', { text })
      else await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 })
      await settle()
    },
    async screenshot() {
      const { data } = await send('Page.captureScreenshot', { format: 'png' })
      return Buffer.from(String(data), 'base64')
    },
    close,
  }
}
