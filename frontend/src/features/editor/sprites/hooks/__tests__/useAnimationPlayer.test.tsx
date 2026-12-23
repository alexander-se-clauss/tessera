// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { useAnimationPlayer } from '../useAnimationPlayer'

const first = { col: 1, row: 2, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 50 }
const second = { ...first, offsetX: 3, offsetY: -1, duration: 90 }

function mount(blockedColors: string[] = []) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  const root = createRoot(document.createElement('div'))
  const canvas = document.createElement('canvas')
  const pixels = { data: new Uint8ClampedArray([255, 0, 0, 255]) }
  const ctx = {
    imageSmoothingEnabled: true, clearRect: vi.fn(), drawImage: vi.fn(),
    getImageData: vi.fn(() => pixels), putImageData: vi.fn(),
  }
  Object.assign(canvas, { getContext: () => ctx })
  const image = new Image()
  const ref = { current: canvas }
  const options = { baseFrameWidth: 12, baseFrameHeight: 16, displayScale: 2, blockedColors }
  let player: ReturnType<typeof useAnimationPlayer>
  function Preview({ frames }: { frames: typeof first[] }) {
    player = useAnimationPlayer(frames, image, ref, options)
    return null
  }
  const render = (frames: typeof first[]) => act(() => root.render(<Preview frames={frames} />))
  render([first, second])
  return {
    ctx, canvas, image, pixels, render,
    play: (value: boolean) => act(() => player.setPlaying(value)),
    index: () => player.currentIndex,
    unmount: () => act(() => root.unmount()),
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function advance(ms: number) {
  act(() => { vi.advanceTimersByTime(ms) })
}

it('draws the source rectangle at native resolution and scales the display', () => {
  const { ctx, canvas, image, play, unmount } = mount()
  expect([canvas.width, canvas.height, canvas.style.width, canvas.style.height]).toEqual([12, 16, '24px', '32px'])
  expect(ctx.imageSmoothingEnabled).toBe(false)
  expect(ctx.drawImage).toHaveBeenCalledWith(image, 12, 32, 12, 16, 0, 0, 12, 16)
  expect(ctx.getImageData).not.toHaveBeenCalled()
  play(true)
  advance(50)
  expect(ctx.drawImage).toHaveBeenLastCalledWith(image, 15, 31, 12, 16, 0, 0, 12, 16)
  unmount()
})

it('removes blocked pixels after drawing', () => {
  const { ctx, pixels, unmount } = mount(['#ff0000'])
  expect(ctx.getImageData).toHaveBeenCalledWith(0, 0, 12, 16)
  expect(pixels.data[3]).toBe(0)
  expect(ctx.putImageData).toHaveBeenCalledWith(pixels, 0, 0)
  unmount()
})

it('loops at individual durations, pauses and follows a shortened sequence', () => {
  const { play, index, render, unmount } = mount()
  play(true)
  advance(49)
  expect(index()).toBe(0)
  advance(1)
  expect(index()).toBe(1)
  advance(89)
  expect(index()).toBe(1)
  advance(1)
  expect(index()).toBe(0)
  play(false)
  advance(50)
  expect(index()).toBe(0)
  play(true)
  render([first])
  advance(50)
  expect(index()).toBe(0)
  render([])
  expect(vi.getTimerCount()).toBe(0)
  unmount()
})
