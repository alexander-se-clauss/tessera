import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { loadSharedImage } from '../sharedImage'

class FakeImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  src = ''
  constructor() { created.push(this) }
}
let created: FakeImage[] = []

beforeEach(() => {
  created = []
  vi.stubGlobal('Image', FakeImage)
  onTestFinished(() => { vi.unstubAllGlobals() })
})

it('shares an image while someone uses it, and loads it again later', () => {
  const [first, second, third, late] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()]
  const releases = [first, second].map((onLoad) => loadSharedImage('/a.png', onLoad))
  expect(created.map((image) => image.src)).toEqual(['/a.png'])
  created[0].onload?.()
  releases.push(loadSharedImage('/a.png', third))
  for (const onLoad of [first, second, third]) expect(onLoad.mock.calls).toEqual([[created[0]]])

  for (const release of releases) release()
  loadSharedImage('/a.png', late)()
  expect(created).toHaveLength(2)
})

it('does not call back after the release', () => {
  const [released, waiting] = [vi.fn(), vi.fn()]
  loadSharedImage('/a.png', waiting)
  loadSharedImage('/a.png', released)()
  created[0].onload?.()
  expect(released).not.toHaveBeenCalled()
  expect(waiting).toHaveBeenCalledOnce()
})

it('loads an image again after it failed, also while the failed one is still in use', () => {
  const retried = vi.fn()
  const release = loadSharedImage('/broken.png', vi.fn())
  created[0].onerror?.()
  loadSharedImage('/broken.png', retried)
  release()
  created[1].onload?.()
  expect(retried).toHaveBeenCalledOnce()
  loadSharedImage('/broken.png', vi.fn())
  expect(created).toHaveLength(2)
})
