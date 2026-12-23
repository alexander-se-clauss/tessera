import { onTestFinished, vi } from 'vitest'

type Size = { width: number; height: number }
type DrawCall = { image: string; source: number[]; target: number[] }

type CanvasStubOptions = {
  /** Image sizes by URL. Other images have 64x64 px. */
  sizes?: Record<string, Size>
  /** URLs of images that cannot be loaded. */
  damaged?: string[]
}

/** A PNG file for an upload field. Its image has the URL `blob:<name>`. */
export function makePng(name: string) {
  return new File([`content of ${name}`], name, { type: 'image/png' })
}

/** Color of a pixel in every stubbed image. The position is part of the color, so each pixel has its own. */
export function pixelColor(x: number, y: number) {
  const hex = (value: number) => value.toString(16).padStart(2, '0')
  return `#${hex(x)}${hex(y)}ff`
}

/**
 * Replaces image loading, object URLs, `FileReader` and the 2D context until the test ends.
 * Call it after `renderEditor` and before the canvas is shown.
 */
export function stubCanvas({ sizes = {}, damaged = [] }: CanvasStubOptions = {}) {
  const drawCalls = new Map<HTMLCanvasElement, DrawCall[]>()
  const held = new Set<string>()
  const waiting: Array<{ path: string; load: () => void }> = []

  class ImageStub {
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    complete = false
    naturalWidth = 0
    naturalHeight = 0
    path = ''

    // Like in a browser, the URL is absolute when it is read.
    get src() { return new URL(this.path, window.location.href).href }
    set src(path: string) {
      this.path = path
      const load = () => {
        this.complete = true
        if (damaged.includes(path)) return this.onerror?.()
        const { width, height } = sizes[path] ?? { width: 64, height: 64 }
        this.naturalWidth = width
        this.naturalHeight = height
        this.onload?.()
      }
      if (held.has(path)) waiting.push({ path, load })
      else queueMicrotask(load)
    }
  }
  vi.stubGlobal('Image', ImageStub)

  // The FileReader of happy-dom uses real timers, so its result would arrive at a random time of the fake clock.
  class FileReaderStub {
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    result: string | null = null

    readAsDataURL(file: File) {
      void file.text().then((content) => {
        this.result = `data:${file.type};base64,${btoa(content)}`
        this.onload?.()
      })
    }
  }
  vi.stubGlobal('FileReader', FileReaderStub)

  const spies = [
    vi.spyOn(URL, 'createObjectURL').mockImplementation((file) => `blob:${(file as File).name}`),
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {}),
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      const calls = drawCalls.get(this) ?? []
      drawCalls.set(this, calls)
      // Both are only used for the whole canvas, which removes everything drawn before.
      const clear = () => { calls.length = 0 }
      return {
        clearRect: clear,
        fillRect: clear,
        drawImage: (image: ImageStub, ...numbers: number[]) => {
          calls.push({ image: image.path, source: numbers.slice(0, 4), target: numbers.slice(4) })
        },
        getImageData: (x: number, y: number, width: number, height: number) => ({
          data: Uint8ClampedArray.from(Array.from({ length: width * height }, () => [x, y, 255, 255]).flat()),
        }),
        putImageData: () => {},
      } as unknown as RenderingContext
    } as typeof HTMLCanvasElement.prototype.getContext),
  ]
  onTestFinished(() => { for (const spy of spies) spy.mockRestore() })

  const drawnOn = (canvas: HTMLCanvasElement) => drawCalls.get(canvas) ?? []

  return {
    /** What is visible on the canvas, in drawing order. */
    drawnOn,
    /** Image sections visible on the canvas, e.g. "/assets/30.png 16,0 16x16". */
    sectionsOn: (canvas: HTMLCanvasElement) => drawnOn(canvas)
      .map(({ image, source: [x, y, width, height] }) => `${image} ${x},${y} ${width}x${height}`)
      .join(' | '),
    /** Keeps an image loading until `release`. Use a URL no other test loads: thumbnails cache images. */
    hold: (path: string) => { held.add(path) },
    release: (path: string) => {
      held.delete(path)
      for (const image of waiting) if (image.path === path) image.load()
    },
  }
}
