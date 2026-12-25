// @vitest-environment happy-dom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { SpriteFrame } from '../../types/sprite'
import { FrameTimeline } from '../state-detail/FrameTimeline'

const frame = { col: 0, row: 0, offsetX: 0, offsetY: 0 } as SpriteFrame

function Timeline({ count }: { count: number }) {
  const [current, setCurrent] = useState(0)
  return (
    <FrameTimeline
      frames={Array.from({ length: count }, () => frame)} playing={false} canPlayAnimation={count > 1} onToggle={() => {}}
      currentFrameIndex={current} onSetCurrentFrameIndex={setCurrent} baseFrameWidth={16} baseFrameHeight={16} imageEl={null} blockedColors={[]}
    />
  )
}

async function render(count: number) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  await act(() => root.render(<Timeline count={count} />))
  return [...host.querySelectorAll('button')]
}

test('TESS-325: frames are named buttons that show which one is selected', async () => {
  const [play, ...frames] = await render(3)
  expect(play.getAttribute('aria-label')).toBe('Play animation')
  expect(frames.map((button) => button.getAttribute('aria-label'))).toEqual(['Frame 1', 'Frame 2', 'Frame 3'])
  expect(frames.every((button) => button.tabIndex === 0)).toBe(true)
  await act(() => frames[1].click())
  expect(frames.map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
})

test('TESS-325: without frames there is only a disabled play button', async () => {
  const buttons = await render(0)
  expect(buttons.map((button) => button.disabled)).toEqual([true])
})
