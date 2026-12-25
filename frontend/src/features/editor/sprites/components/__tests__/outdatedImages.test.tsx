// @vitest-environment happy-dom
import { act, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../../__tests__/harness/canvasStub'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import { FramePicker } from '../FramePicker'
import { StateDetail } from '../StateDetail'
import { ConfirmStep } from '../steps/ConfirmStep'

const IDLE = makeState('idle', [makeFrame(0, 0)])
const FRAME_SIZE = { baseFrameWidth: 16, baseFrameHeight: 16 }

afterEach(() => { vi.unstubAllGlobals() })

/** Shows the component with the old image, which is still loading, and then with the new one. */
async function replaceImage(component: (imageUrl: string) => ReactElement) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const canvas = stubCanvas({ sizes: { 'old.png': { width: 64, height: 64 }, 'new.png': { width: 8, height: 8 } } })
  canvas.hold('old.png')
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    container.remove()
  })

  await act(async () => root.render(component('old.png')))
  await act(async () => root.render(component('new.png')))
  await act(async () => canvas.release('old.png'))
  return { container, drawn: () => [...container.querySelectorAll('canvas')].map(canvas.sectionsOn) }
}

it('StateDetail draws only the current image', async () => {
  const { drawn } = await replaceImage((imageUrl) => (
    <StateDetail
      {...FRAME_SIZE} imageUrl={imageUrl} activeState={IDLE} currentFrameIndex={0} blockedColors={[]}
      onRemoveBlockedColor={vi.fn()} onRemoveFrame={vi.fn()} onUpdateFrame={vi.fn()}
    />
  ))
  expect(drawn()).toEqual(['new.png 0,0 16x16', 'new.png 0,0 16x16'])
})

it('ConfirmStep draws only the current image', async () => {
  const { drawn } = await replaceImage((imageUrl) => (
    <ConfirmStep actions={[]} heldSprites={[]}
      {...FRAME_SIZE} imageUrl={imageUrl} spriteName="Hero" columns={4} rows={4} states={[IDLE]}
      blockedColors={[]} frameIndexSnapshot={{}}
    />
  ))
  expect(drawn()).toEqual(['new.png 0,0 16x16'])
})

it('FramePicker reads colors only from the current image', async () => {
  const onAddBlockedColor = vi.fn()
  const { container } = await replaceImage((imageUrl) => (
    <FramePicker
      {...FRAME_SIZE} imageUrl={imageUrl} imageNaturalWidth={64} imageNaturalHeight={64} states={[IDLE]} activeStateId="other"
      selectionMode="eyedropper" blockedColors={[]} onSetSelectionMode={vi.fn()} onAddFrame={vi.fn()} onRemoveFrame={vi.fn()}
      onAddBlockedColor={onAddBlockedColor}
    />
  ))
  const image = container.querySelector('img[alt="sprite sheet"]')!
  const click = async (x: number) => {
    const { left, top, transform } = getComputedStyle(image.parentElement!)
    const zoom = Number(/scale\((.+)\)/.exec(transform)?.[1])
    await act(async () => {
      image.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: parseFloat(left) + x * zoom, clientY: parseFloat(top) }))
    })
  }

  // Only the old image has a pixel there.
  await click(20)
  expect(onAddBlockedColor).not.toHaveBeenCalled()
  await click(4)
  expect(onAddBlockedColor).toHaveBeenCalledWith('#0400ff')
})
