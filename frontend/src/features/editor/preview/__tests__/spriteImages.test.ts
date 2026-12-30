// @vitest-environment happy-dom
import { expect, it, onTestFinished, vi } from 'vitest'
import { makeSprite, makeState } from '../../__tests__/harness/spriteDialog'
import { tilesetToSpriteDefinition } from '../../model/sprite'
import { loadSpriteImages } from '../spriteImages'

it('TESS-522: loads each requested sprite once and leaves out the ones that cannot be used', async () => {
  // Reading the pixels fails, for example for an image that is too large. Only blocked colors need that.
  const context = { drawImage: () => {}, getImageData: () => { throw new Error('unreadable') } }
  const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as RenderingContext)
  onTestFinished(() => spy.mockRestore())
  const sprites = [
    makeSprite(1, 'Puff', [makeState('idle', [])]), makeSprite(2, 'Offline', []), makeSprite(3, 'Unreadable', [], { blockedColors: ['#ff00ff'] }), makeSprite(4, 'Unused', []),
  ].map(tilesetToSpriteDefinition)
  const load = vi.fn(async (_src: string, name: string) => {
    if (name === 'Offline') throw new Error('offline')
    return { naturalWidth: 64, naturalHeight: 32 } as HTMLImageElement
  })
  const images = await loadSpriteImages([1, 1, 2, 3, 99], sprites, load)
  expect([...images].map(([id, { sprite, image }]) => [id, sprite.name, image.width, image.height])).toEqual([[1, 'Puff', 64, 32]])
  expect(load.mock.calls.map(([, name]) => name)).toEqual(['Puff', 'Offline', 'Unreadable'])
})
