import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import { LandingFeatures } from '../LandingFeatures'
import { LandingNav } from '../LandingNav'

const navigate = vi.fn()
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }))

test('links to the features section and offers only available destinations', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  act(() => root.render(<><LandingNav /><LandingFeatures /></>))
  const link = host.querySelector<HTMLAnchorElement>('a[href="#features"]')!
  expect(link.textContent).toBe('Features')
  link.focus()
  expect(document.activeElement).toBe(link)
  expect(host.querySelector(link.hash)?.tagName).toBe('SECTION')
  expect(host.textContent).not.toMatch(/Docs|Changelog/)
  for (const button of host.querySelectorAll('button')) button.click()
  expect(navigate.mock.calls).toEqual([['/'], ['/login'], ['/register']])
})
