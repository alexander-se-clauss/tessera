// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { useCanvasViewport } from '../useCanvasViewport'

function Viewport() {
  const { viewportRef, zoom } = useCanvasViewport({ contentWidth: 512, contentHeight: 512 })
  return <div ref={viewportRef}>{zoom}</div>
}

it('prevents page scrolling while zooming and removes the listener on unmount', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(<Viewport />))
    const viewport = container.firstElementChild!
    const initial = Number(viewport.textContent)
    const wheel = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true, ctrlKey: true })
    await act(async () => { viewport.dispatchEvent(wheel) })
    expect(wheel.defaultPrevented).toBe(true)
    expect(Number(viewport.textContent)).toBe(initial + 0.25)

    await act(async () => root.unmount())
    expect(viewport.dispatchEvent(new WheelEvent('wheel', { cancelable: true }))).toBe(true)
  } finally {
    vi.unstubAllGlobals()
  }
})
