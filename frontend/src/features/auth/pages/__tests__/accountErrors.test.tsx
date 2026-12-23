import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, onTestFinished, test, vi } from 'vitest'
import { LoginPage } from '../LoginPage'
import { RegisterPage } from '../RegisterPage'

const unwrap = vi.fn()
vi.mock('../../api/authApi', () => ({
  useLoginMutation: () => [() => ({ unwrap }), {}],
  useRegisterMutation: () => [() => ({ unwrap }), {}],
}))
vi.mock('../../../../app/hooks', () => ({ useAppDispatch: () => vi.fn() }))
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))

const fallback = 'Could not reach the server. Please try again.'

for (const Page of [LoginPage, RegisterPage]) {
  describe(Page.name, () => {
    test.each([
      [{ status: 400 }, 'Check your username and password and try again.'],
      [{ status: 400, data: { message: 'Username is already taken.' } }, 'Username is already taken.'],
      [{ status: 400, data: { message: 'Username must be 3 to 64 characters.' } }, 'Username must be 3 to 64 characters.'],
      [{ status: 400, data: { message: 'Password must be 6 to 128 characters.' } }, 'Password must be 6 to 128 characters.'],
      [{ status: 401 }, 'Incorrect username or password.'],
      [{ status: 409 }, 'That username is already taken.'],
      [{ status: 'FETCH_ERROR' }, fallback],
      [new Error('Unknown'), fallback],
    ] as const)('shows the appropriate message for %j', async (error, message) => {
      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
      unwrap.mockRejectedValueOnce(error)
      const host = document.createElement('div')
      const root = createRoot(host)
      onTestFinished(() => {
        act(() => root.unmount())
        vi.unstubAllGlobals()
      })
      act(() => root.render(<Page />))
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      act(() => {
        for (const input of host.querySelectorAll('input')) {
          if (input.id.endsWith('email')) continue
          setValue.call(input, input.id.endsWith('username') ? 'player' : 'TestPass123!')
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
      })
      const form = host.querySelector('form')!
      await act(async () => {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      })
      expect(form.textContent).toContain(message)
    })
  })
}
