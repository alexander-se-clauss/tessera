import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import { LoginPage } from '../LoginPage'
import { RegisterPage } from '../RegisterPage'

vi.mock('../../api/authApi', () => ({
  useLoginMutation: () => [vi.fn(), {}],
  useRegisterMutation: () => [vi.fn(), {}],
}))
vi.mock('../../../../app/hooks', () => ({ useAppDispatch: () => vi.fn() }))
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))

test.each([
  [LoginPage, '/register', 'Create one →'],
  [RegisterPage, '/login', 'Sign in →'],
] as const)('provides a focusable account link on %s', (Page, href, text) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  act(() => root.render(<Page />))
  const link = host.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!
  expect(link.textContent).toBe(text)
  expect(link.tabIndex).toBe(0)
  act(() => link.focus())
  expect(document.activeElement).toBe(link)
})
