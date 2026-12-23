// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import App from '../../../App'
import { setCredentials, startSessionRestore } from '../../../features/auth/model/authSlice'
import { readStoredToken, writeStoredToken } from '../../../features/auth/model/authStorage'
import { makeEditorData } from '../../../features/editor/__tests__/harness/fixtures'
import { createMockApi, TEST_TOKEN, TEST_USER, type MockApi } from '../../../features/editor/__tests__/harness/mockApi'
import { createTestStore } from '../../../features/editor/__tests__/harness/renderEditor'

const ERROR_TITLE = 'Could not restore your session'

/** Opens the project list like after a reload with a stored token. */
async function reloadApp(configure: (api: MockApi) => void = () => {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const api = createMockApi(makeEditorData())
  configure(api)
  let offline = false
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => (
    offline ? Promise.reject(new TypeError('Failed to fetch')) : api.fetch(input, init)
  ))

  writeStoredToken(TEST_TOKEN)
  const store = createTestStore()
  store.dispatch(setCredentials({ token: TEST_TOKEN, user: TEST_USER }))
  store.dispatch(startSessionRestore())

  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
    document.body.replaceChildren()
    localStorage.clear()
  })

  const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) })
  return {
    api,
    store,
    setOffline: (value: boolean) => { offline = value },
    async open() {
      await act(async () => {
        root.render(createElement(
          Provider,
          { store, children: createElement(MemoryRouter, { initialEntries: ['/projects'] }, createElement(App)) },
        ))
      })
      await settle()
    },
    async clickButton(name: string) {
      const button = [...container.querySelectorAll('button')].find((element) => element.textContent === name)
      if (!button) throw new Error(`Not found: button "${name}"`)
      await act(async () => button.click())
      await settle()
    },
    text: () => container.textContent ?? '',
  }
}

describe('restoring the session', () => {
  it('opens the requested page when the token is valid', async () => {
    const app = await reloadApp()
    await app.open()
    expect(app.text()).toContain('Welcome back, tester')
    expect(app.store.getState().auth.status).toBe('authenticated')
  })

  it('keeps the token after a server error and continues after a retry', async () => {
    const app = await reloadApp((api) => api.when('GET /api/auth/me', { status: 500 }))
    await app.open()
    expect(app.text()).toContain(ERROR_TITLE)
    expect(readStoredToken()).toBe(TEST_TOKEN)
    expect(app.store.getState().auth.token).toBe(TEST_TOKEN)

    await app.clickButton('Try again')
    expect(app.text()).toContain(ERROR_TITLE)

    app.api.when('GET /api/auth/me', {})
    await app.clickButton('Try again')
    expect(app.text()).toContain('Welcome back, tester')
  })

  it('recovers from a network failure', async () => {
    const app = await reloadApp()
    app.setOffline(true)
    await app.open()
    expect(app.text()).toContain(ERROR_TITLE)

    app.setOffline(false)
    await app.clickButton('Try again')
    expect(app.text()).toContain('Welcome back, tester')
  })

  it('clears the session everywhere when the user signs in again', async () => {
    const app = await reloadApp((api) => api.when('GET /api/auth/me', { status: 500 }))
    await app.open()
    await app.clickButton('Sign in')

    expect(app.api.requests('POST /api/auth/logout')).toHaveLength(1)
    expect(app.text()).toContain('Continue to your projects and tile maps.')
    expect(readStoredToken()).toBeNull()
    expect(app.store.getState().auth).toEqual({ token: null, user: null, status: 'anonymous' })
  })

  it('opens the login page when the token is not valid anymore', async () => {
    const app = await reloadApp((api) => api.when('GET /api/auth/me', { status: 401 }))
    await app.open()

    expect(app.text()).toContain('Continue to your projects and tile maps.')
    expect(app.text()).not.toContain(ERROR_TITLE)
    expect(readStoredToken()).toBeNull()
    expect(app.store.getState().auth).toEqual({ token: null, user: null, status: 'anonymous' })
  })
})
