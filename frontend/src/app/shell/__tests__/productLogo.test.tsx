import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { AuthShell } from '../../../features/auth/components/AuthShell'
import { LandingPage } from '../../../features/landing/pages/LandingPage'
import { ProductLogo } from '../ProductLogo'

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))

test('TESS-324: the public pages have the name and font of the editor', () => {
  for (const page of [<LandingPage key="landing" />, <AuthShell key="account"><ProductLogo /></AuthShell>]) {
    const html = renderToStaticMarkup(page)
    expect(html).toContain('Tessera')
    expect(html).not.toMatch(/TileCraft|monospace/)
  }
})
