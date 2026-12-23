import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import { RegisterPage } from '../RegisterPage'

const register = vi.fn()
const navigate = vi.fn()
vi.mock('../../api/authApi', () => ({ useRegisterMutation: () => [register, {}] }))
vi.mock('../../../../app/hooks', () => ({ useAppDispatch: () => vi.fn() }))
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }))

test.each([
  ['abcdef1', false],
  ['abcdefgh', false],
  ['12345678', false],
  ['abcdefg1', true],
  ['a'.repeat(71) + '1', true],
  ['a'.repeat(72) + '1', false],
  ['é'.repeat(36) + '1', false],
  ['🚀abcd12', false],
] as const)('checks the registration rule for case %#', async (password, valid) => {
  vi.clearAllMocks()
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
      setValue.call(input, input.id === 'register-username' ? 'player' : password)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
  })
  await act(async () => {
    host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  if (!valid) {
    expect(register).not.toHaveBeenCalled()
    expect(host.textContent).toContain('Meet all password requirements.')
    return
  }
  expect(register.mock.calls).toStrictEqual([[{ username: 'player', password }]])
  expect(navigate).toHaveBeenCalledWith('/dashboard', { replace: true })
})
