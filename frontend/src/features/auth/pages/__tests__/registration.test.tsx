import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import { RegisterPage } from '../RegisterPage'

const register = vi.fn()
const navigate = vi.fn()
vi.mock('../../api/authApi', () => ({ useRegisterMutation: () => [register, {}] }))
vi.mock('../../../../app/hooks', () => ({ useAppDispatch: () => vi.fn() }))
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }))

test('registers with only a username and password', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    vi.unstubAllGlobals()
    localStorage.clear()
  })
  register.mockReturnValue({ unwrap: async () => ({ token: 'token', user: { id: 1, username: 'player' } }) })
  act(() => root.render(<RegisterPage />))
  expect(host.querySelector('input[type=email], input[name=email]')).toBeNull()
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  act(() => {
    for (const input of host.querySelectorAll('input')) {
      setValue.call(input, input.id === 'register-username' ? 'player' : 'TestPass123!')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
  })
  await act(async () => {
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  expect(register.mock.calls).toStrictEqual([[{ username: 'player', password: 'TestPass123!' }]])
  expect(navigate).toHaveBeenCalledWith('/dashboard', { replace: true })
})
