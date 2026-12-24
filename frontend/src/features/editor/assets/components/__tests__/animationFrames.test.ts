// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { stubCanvas } from '../../../__tests__/harness/canvasStub'
import type { ExtractedTile } from '../../../model/types'
import { animationFrameTilesReady, createAnimationBlob, resolveAnimationFrames, tileOverridesForFrames } from '../animationFrames'
import type { AnimationFrameRef, GroupDraft, TileOverride } from '../types'

/** Tile `id` of the sheet "/assets/40.png", at the position 16 * (id - 1) and with the index id - 1. */
const existingTile = (id: number): ExtractedTile => ({
  id,
  index: id - 1,
  hash: `existing-${id}`,
  imageUrl: '/assets/40.png',
  sourceOccurrences: [{ x: (id - 1) * 16, y: 0 }] as ExtractedTile['sourceOccurrences'],
})
/** A tile whose region of a source image is known. The server cuts it out. */
const tileWithSource = (id: number): ExtractedTile => ({ ...existingTile(id), source: { imageId: 5, x: 10, y: 20, width: 16, height: 16 } })
const frame = (tileId: number, x = 0, y = 0): AnimationFrameRef => ({ tileId, tileIndex: tileId - 1, x, y })

const TILES = [existingTile(1), existingTile(2), existingTile(3)]

describe('resolveAnimationFrames', () => {
  const resolve = (override: TileOverride) => resolveAnimationFrames(TILES[1], override, TILES)

  it('is the tile itself without an animation', () => {
    expect(resolve({})).toEqual([frame(2)])
    expect(resolve({ animationFrames: [], animationFrameTileIds: [] })).toEqual([frame(2)])
  })

  it('keeps explicit frames that start with the tile, including repeated and missing tiles', () => {
    const animationFrames = [frame(2, 1, 2), frame(9), frame(2), frame(1, 3)]
    expect(resolve({ animationFrames, animationFrameTileIds: [2, 3] })).toBe(animationFrames)
  })

  it('puts the tile first and drops its later frames', () => {
    expect(resolve({ animationFrames: [frame(3, 4), frame(2, 5), frame(1)] })).toEqual([frame(2), frame(3, 4), frame(1)])
  })

  it('reads the older list of tile IDs, puts the tile first and drops missing tiles', () => {
    expect(resolve({ animationFrameTileIds: [3, 9, 2, 1] })).toEqual([frame(2), frame(3), frame(1)])
  })

  it('has no frame when the tile itself is missing', () => {
    expect(resolveAnimationFrames(existingTile(9), {}, TILES)).toEqual([])
  })
})

describe('animationFrameTilesReady', () => {
  it.each<[string, TileOverride, boolean]>([
    ['no animation', {}, true],
    ['explicit frames', { animationFrames: [frame(1), frame(3)] }, true],
    ['an explicit frame without a tile', { animationFrames: [frame(1), frame(9)] }, false],
    ['a list of IDs', { animationFrameTileIds: [1, 2] }, true],
    ['an ID without a tile', { animationFrameTileIds: [1, 9] }, false],
    ['a list without the tile itself, which hides one missing tile', { animationFrameTileIds: [2, 9] }, true],
    ['the tile repeated after another first frame', { animationFrames: [frame(2), frame(1), frame(1)] }, false],
  ])('%s', (_name, override, ready) => {
    expect(animationFrameTilesReady(TILES[0], override, TILES)).toBe(ready)
  })
})

it('tileOverridesForFrames merges all groups, and the last group wins', () => {
  const group = (tileOverrides?: Record<string, TileOverride>) => ({ metadata: tileOverrides ? { tileOverrides } : {} }) as unknown as GroupDraft
  expect(tileOverridesForFrames([
    group({ 1: { solid: true, tileType: 'wall' }, 2: { solid: true } }),
    group(),
    group({ 1: { solid: false } }),
  ])).toEqual({ 1: { solid: false }, 2: { solid: true } })
})

describe('createAnimationBlob', () => {
  type Input = Parameters<typeof createAnimationBlob>[0]

  /** Describes the image: the sections drawn from left to right. */
  async function render(input: Partial<Input>) {
    const blob = await createAnimationBlob({ frames: [frame(1)], tiles: TILES, width: 16, height: 16, ...input })
    return blob && (blob as File).name
  }

  it('draws the frames next to each other in their order', async () => {
    const canvas = stubCanvas()
    const createElement = vi.spyOn(document, 'createElement')
    expect(await render({ frames: [frame(3), frame(1)] })).toBe('/assets/40.png 32,0 16x16 | /assets/40.png 0,0 16x16')
    const element = createElement.mock.results[0].value as HTMLCanvasElement
    createElement.mockRestore()
    expect([element.width, element.height]).toEqual([32, 16])
    expect(canvas.drawnOn(element).map(({ target }) => target)).toEqual([[0, 0, 16, 16], [16, 0, 16, 16]])
  })

  it('is null without frames', async () => {
    stubCanvas()
    expect(await render({ frames: [] })).toBeNull()
  })

  it('leaves a gap for a frame whose tile is missing', async () => {
    const canvas = stubCanvas()
    const createElement = vi.spyOn(document, 'createElement')
    await render({ frames: [frame(1), frame(9), frame(2)] })
    const element = createElement.mock.results[0].value as HTMLCanvasElement
    createElement.mockRestore()
    expect(element.width).toBe(48)
    expect(canvas.drawnOn(element).map(({ target }) => target[0])).toEqual([0, 32])
  })

  it('leaves a gap for a frame that the server cuts out of its source image', async () => {
    const canvas = stubCanvas()
    const createElement = vi.spyOn(document, 'createElement')
    await render({ frames: [frame(7), frame(2)], tiles: [...TILES, tileWithSource(7)] })
    const element = createElement.mock.results[0].value as HTMLCanvasElement
    createElement.mockRestore()
    expect(element.width).toBe(32)
    expect(canvas.drawnOn(element).map(({ image, target }) => [image, target[0]])).toEqual([['/assets/40.png', 16]])
  })

  it('is null when the sources of all frames are known', async () => {
    stubCanvas()
    expect(await render({ frames: [frame(7)], tiles: [tileWithSource(7)] })).toBeNull()
  })

  it('reads from the corner of the image when a tile has no position', async () => {
    stubCanvas()
    expect(await render({ frames: [frame(3)], tiles: [{ ...existingTile(3), sourceOccurrences: [] }] })).toBe('/assets/40.png 0,0 16x16')
  })

  it('fails when an image cannot be loaded', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(0)
    stubCanvas({ damaged: ['/assets/broken.png?v=0'] })
    await expect(render({ tiles: [{ ...existingTile(1), imageUrl: '/assets/broken.png' }] })).rejects.toThrow('Could not load tile image.')
    vi.mocked(Date.now).mockRestore()
  })

  it('is null when the browser has no canvas context', async () => {
    stubCanvas()
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
    expect(await render({})).toBeNull()
  })
})
