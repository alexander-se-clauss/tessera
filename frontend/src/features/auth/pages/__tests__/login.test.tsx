// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest'
import { LoginPage } from '../LoginPage'

const login = vi.fn()
const navigate = vi.fn()
vi.mock('../../api/authApi', () => ({ useLoginMutation: () => [login, {}] }))
vi.mock('../../../../app/hooks', () => ({ useAppDispatch: () => vi.fn() }))
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }))

function renderLogin() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    vi.unstubAllGlobals()
    localStorage.clear()
  })
  act(() => root.render(<LoginPage />))
  const input = (id: string) => host.querySelector<HTMLInputElement>(`#${id}`)!
  return {
    host,
    input,
    type: (id: string, value: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(id), value)
      input(id).dispatchEvent(new Event('input', { bubbles: true }))
    }),
    submit: () => act(async () => {
      host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    }),
  }
}

describe('LoginPage', () => {
  beforeEach(() => vi.clearAllMocks())

  test('starts empty, without a demo account, and supports autocomplete', () => {
    const { host, input } = renderLogin()
    expect(input('login-username').value).toBe('')
    expect(input('login-password').value).toBe('')
    expect(input('login-username').autocomplete).toBe('username')
    expect(input('login-password').autocomplete).toBe('current-password')
    expect(host.textContent).not.toMatch(/demo/i)
  })

  test('names the visibility action and preserves the password', () => {
    const { host, input, type } = renderLogin()
    type('login-password', 'TestPass123!')
    const toggle = host.querySelector<HTMLButtonElement>('button[aria-label="Show password"]')!
    expect(input('login-password').type).toBe('password')
    expect(toggle.type).toBe('button')
    act(() => toggle.click())
    expect(toggle.getAttribute('aria-label')).toBe('Hide password')
    expect(input('login-password').type).toBe('text')
    act(() => toggle.click())
    expect(toggle.getAttribute('aria-label')).toBe('Show password')
    expect(input('login-password').type).toBe('password')
    expect(input('login-password').value).toBe('TestPass123!')
    expect(login).not.toHaveBeenCalled()
  })

  test('requires both fields', async () => {
    const { host, submit } = renderLogin()
    await submit()
    expect(host.textContent).toContain('Username is required.')
    expect(host.textContent).toContain('Password is required.')
    expect(login).not.toHaveBeenCalled()
  })

  test('signs in with the typed data', async () => {
    login.mockReturnValue({ unwrap: async () => ({ token: 'token', user: { id: 1, username: 'player' } }) })
    const { submit, type } = renderLogin()
    type('login-username', 'player')
    type('login-password', 'TestPass123!')
    await submit()
    expect(login).toHaveBeenCalledWith({ username: 'player', password: 'TestPass123!' })
    expect(navigate).toHaveBeenCalledWith('/projects', { replace: true })
  })
})
