// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { makeTileset } from '../../../__tests__/harness/fixtures'
import { PlayerEntity } from '../PlayerEntity'
import { createEngine, groupMap } from './harness/createEngine'

type PlayerSprite = ConstructorParameters<typeof PlayerEntity>[3]
type Frame = PlayerSprite['states'][number]['frames'][number]

const cellFrame: Frame = { col: 2, row: 1, spanX: 1, spanY: 2, offsetX: 3, offsetY: -1, duration: 100 }

it.each<[string, Frame, number[]]>([
  ['cells of the base size', cellFrame, [2 * 16 + 3, 24 - 1, 16, 48]],
  ['pixels', { ...cellFrame, pixelX: 100, pixelY: 50, pixelW: 20, pixelH: 30 }, [103, 49, 20, 30]],
  ['cells when the area in pixels is incomplete', { ...cellFrame, pixelX: 100, pixelY: 50, pixelW: 20 }, [35, 23, 16, 48]],
])('draws a frame of the player from %s, with its offset', (_name, frame, area) => {
  for (const mirrored of [false, true]) {
    const player = new PlayerEntity(16, 16, {
      spriteId: 1, moveSpeed: 3, pushDuration: 0.15, invincibleDuration: 0.8, collisionBox: { offsetX: 0, offsetY: 0, width: 16, height: 16 },
    }, {
      id: '1', projectId: '1', name: 'Hero', imageUrl: '', blockedColors: [], actions: [], baseFrameWidth: 16, baseFrameHeight: 24, columns: 1, rows: 1, createdAt: '', updatedAt: '',
      states: [{ id: 'a', name: 'idle_left', tag: 'idle', frames: [frame] }, { id: 'b', name: 'idle_right', tag: 'idle', frames: [], mirrorOf: 'a' }],
    })
    player.direction = mirrored ? 'right' : 'left'
    player.updateAnimation(0, false)
    const ctx = { save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() }
    const image = {} as HTMLImageElement
    player.drawAt(ctx as unknown as CanvasRenderingContext2D, image, 50, 60)
    const [x, y] = mirrored ? [0, 0] : [50, 60]
    expect(ctx.drawImage.mock.calls).toEqual([[image, ...area, x, y, area[2], area[3]]])
    expect(ctx.translate.mock.calls).toEqual(mirrored ? [[50 + area[2], 60]] : [])
  }
})

it('a neighboring map keeps its own tile size, and animated tiles continue there', async () => {
  const tiles = [{ x: 2, y: 1, tilesetId: 1, tileIndex: 0 }]
  const size = { width: 4, height: 4 }
  const maps = [groupMap(1, 0, 0, size, { background: tiles }), groupMap(2, 1, 0, { ...size, tileWidth: 32, tileHeight: 32 }, { background: tiles })]
  const { advance, drawn, mapId, press, settle } = createEngine({
    map: maps[0], maps, spawn: { x: 3, y: 0 },
    tilesets: [makeTileset(1, 'Sheet', 0, { columns: 2, tileMap: { '0,0': { animated: true, frameCount: 2, frameDuration: 200, frameSlots: [{ col: 0, row: 0 }, { col: 1, row: 0 }] } } })],
    images: { '1:0': 'first', '1:1': 'second' },
  })
  const tile = () => drawn().filter(({ name }) => name !== 'player')
  expect(tile()).toEqual([{ name: 'first', x: 32, y: 16 }])
  press('d')
  advance(0.02)
  await settle()
  advance(0.34)
  expect(mapId()).toBe(2)
  expect(tile()).toEqual([{ name: 'second', x: 64, y: 32 }])
})
