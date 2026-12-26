import { onTestFinished, vi } from 'vitest'

type Size = { width: number; height: number }
type DrawCall = { image: string; source: number[]; target: number[]; isMirrored?: true; isUpsideDown?: true }

type CanvasStubOptions = {
  /** Image sizes by URL. Other images have 64x64 px. */
  sizes?: Record<string, Size>
  /** URLs of images that cannot be loaded. */
  damaged?: string[]
  /** URLs of images that keep loading until `release`. */
  held?: string[]
}

/** A PNG file for an upload field. */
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
export function stubCanvas({ sizes = {}, damaged = [], held: initiallyHeld = [] }: CanvasStubOptions = {}) {
  const drawCalls = new Map<HTMLCanvasElement, DrawCall[]>()
  const transparentPixels = new Map<HTMLCanvasElement, Set<string>>()
  const held = new Set(initiallyHeld)
  const waiting: Array<{ path: string; load: () => void }> = []

  const drawnOn = (canvas: HTMLCanvasElement) => drawCalls.get(canvas) ?? []
  const transparentOn = (canvas: HTMLCanvasElement) => [...transparentPixels.get(canvas) ?? []]
  const sectionsOn = (canvas: HTMLCanvasElement) => drawnOn(canvas)
    .map(({ image, source: [x, y, width, height] }) => `${image} ${x},${y} ${width}x${height}`)
    .join(' | ')
  const describe = (canvas: HTMLCanvasElement) => [sectionsOn(canvas), ...transparentOn(canvas)].join(' -')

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
      const clear = () => {
        calls.length = 0
        transparentPixels.delete(this)
      }
      let transform = { x: 0, y: 0, isMirrored: false, isUpsideDown: false }
      const saved: Array<typeof transform> = []
      /** Where the image appears on the canvas. */
      const place = (target: number[]) => {
        if (transform.x === 0 && transform.y === 0 && !transform.isMirrored && !transform.isUpsideDown) return { target }
        const [x, y, width, height] = target
        const left = transform.isMirrored ? transform.x - x - width : transform.x + x
        const top = transform.isUpsideDown ? transform.y - y - height : transform.y + y
        return {
          target: [left, top, width, height],
          ...(transform.isMirrored && { isMirrored: true as const }), ...(transform.isUpsideDown && { isUpsideDown: true as const }),
        }
      }
      return {
        save: () => { saved.push(transform) },
        restore: () => { transform = saved.pop() ?? transform },
        translate: (x: number, y: number) => { transform = { ...transform, x: transform.x + x, y: transform.y + y } },
        scale: (x: number, y: number) => {
          transform = { ...transform, isMirrored: transform.isMirrored !== x < 0, isUpsideDown: transform.isUpsideDown !== y < 0 }
        },
        clearRect: clear,
        fillRect: clear,
        drawImage: (image: ImageStub | HTMLImageElement | HTMLCanvasElement, ...numbers: number[]) => {
          if (image instanceof HTMLCanvasElement) {
            // A copy shows what is on the other canvas. Transparent pixels keep their position there.
            calls.push(...drawnOn(image).map((call) => ({
              ...call,
              // The other canvas can show a whole image, of which this one shows a section.
              source: call.target.length === 0 ? numbers.slice(0, 4) : call.source,
              ...place(numbers.slice(4)),
            })))
            transparentPixels.set(this, new Set([...transparentOn(this), ...transparentOn(image)]))
            return
          }
          const path = 'path' in image ? image.path : image.getAttribute('src') ?? ''
          // Some images are loaded with a timestamp to avoid the browser cache.
          calls.push({ image: path.replace(/\?v=\d+$/, ''), source: numbers.slice(0, 4), ...place(numbers.slice(4)) })
        },
        getImageData: (x: number, y: number, width: number, height: number) => ({
          data: Uint8ClampedArray.from(Array.from({ length: width * height }, (_, index) => [x + (index % width), y + Math.floor(index / width), 255, 255]).flat()),
          width,
          height,
        }),
        putImageData: ({ data, width }: ImageData, x: number, y: number) => {
          const transparent = transparentPixels.get(this) ?? new Set()
          transparentPixels.set(this, transparent)
          for (let index = 0; index * 4 < data.length; index += 1) {
            if (data[index * 4 + 3] === 0) transparent.add(`${x + (index % width)},${y + Math.floor(index / width)}`)
          }
        },
      } as unknown as RenderingContext
    } as typeof HTMLCanvasElement.prototype.getContext),
    // The content of an exported image is readable: what was drawn, and which pixels were made transparent.
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement) {
      return `data:${describe(this)}`
    }),
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback: BlobCallback) {
      callback(new File([describe(this)], describe(this)))
    }),
  ]
  onTestFinished(() => { for (const spy of spies) spy.mockRestore() })

  return {
    /** What is visible on the canvas, in drawing order. */
    drawnOn,
    /** Image sections visible on the canvas, e.g. "/assets/30.png 16,0 16x16". */
    sectionsOn,
    /** Pixels of the canvas that were made transparent, e.g. "3,2". */
    transparentOn,
    /** Keeps an image loading until `release`. Use a URL no other test loads: thumbnails cache images. */
    hold: (path: string) => { held.add(path) },
    release: (path: string) => {
      held.delete(path)
      for (const image of waiting) if (image.path === path) image.load()
    },
  }
}

export type CanvasStub = ReturnType<typeof stubCanvas>
