import { onTestFinished, vi } from 'vitest'

type DrawCall = { image: string; source: number[]; target: number[] }

/**
 * Replaces image loading and the 2D context, which happy-dom does not have, until the test ends.
 * Call it after `renderEditor` and before the canvas is shown.
 */
export function stubCanvas() {
  const drawCalls = new Map<HTMLCanvasElement, DrawCall[]>()
  const held = new Set<string>()
  const waiting: Array<{ path: string; load: () => void }> = []

  class ImageStub {
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    complete = false
    naturalWidth = 64
    naturalHeight = 64
    path = ''

    // Like in a browser, the URL is absolute when it is read.
    get src() { return new URL(this.path, window.location.href).href }
    set src(path: string) {
      this.path = path
      const load = () => { this.complete = true; this.onload?.() }
      if (held.has(path)) waiting.push({ path, load })
      else queueMicrotask(load)
    }
  }
  vi.stubGlobal('Image', ImageStub)

  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    const calls = drawCalls.get(this) ?? []
    drawCalls.set(this, calls)
    return {
      clearRect: () => {},
      // Filling the whole canvas removes everything drawn before.
      fillRect: () => { calls.length = 0 },
      drawImage: (image: ImageStub, ...numbers: number[]) => {
        calls.push({ image: image.path, source: numbers.slice(0, 4), target: numbers.slice(4) })
      },
    } as unknown as RenderingContext
  } as typeof HTMLCanvasElement.prototype.getContext)
  onTestFinished(() => getContext.mockRestore())

  return {
    /** What is visible on the canvas, in drawing order. */
    drawnOn: (canvas: HTMLCanvasElement) => drawCalls.get(canvas) ?? [],
    /** Keeps an image loading until `release`. Use a URL no other test loads: thumbnails cache images. */
    hold: (path: string) => { held.add(path) },
    release: (path: string) => {
      held.delete(path)
      for (const image of waiting) if (image.path === path) image.load()
    },
  }
}
