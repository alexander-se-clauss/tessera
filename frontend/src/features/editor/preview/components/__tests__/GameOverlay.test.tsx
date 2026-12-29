import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { pixelColor, stubCanvas } from '../../../__tests__/harness/canvasStub'
import { makeComposedTileset, makeMap, makeTileset, tileImageUrl } from '../../../__tests__/harness/fixtures'
import { createTestStore } from '../../../__tests__/harness/renderEditor'
import type { Tileset } from '../../../model/types'
import type { SpriteDefinition } from '../../../sprites/types/sprite'
import type { GameEngine } from '../../engine/GameEngine'
import { emptyEquipment } from '../../../model/equipment'
import { GameOverlay } from '../GameOverlay'

type EngineArguments = ConstructorParameters<typeof GameEngine>

const { engines, engineError } = vi.hoisted(() => ({
  engines: [] as Array<{ args: EngineArguments; calls: string[] }>,
  engineError: { current: null as Error | null },
}))

vi.mock('../../engine/GameEngine', () => ({
  GameEngine: class {
    calls: string[] = []
    args: EngineArguments
    constructor(...args: EngineArguments) {
      if (engineError.current) throw engineError.current
      this.args = args
      engines.push(this)
    }
    start() { this.calls.push('start') }
    pause() { this.calls.push('pause') }
    resume() { this.calls.push('resume') }
    stop() { this.calls.push('stop') }
    showContacts(isOn: boolean) { this.calls.push(isOn ? 'show contacts' : 'hide contacts') }
  },
}))

const SPRITE_URL = '/assets/hero.png'
const SHEET_URL = '/assets/10.png'
const sprite: SpriteDefinition = {
  id: '1', projectId: '1', name: 'Hero', imageUrl: SPRITE_URL, blockedColors: [], actions: [], baseFrameWidth: 16, baseFrameHeight: 16,
  columns: 1, rows: 1, states: [], createdAt: '', updatedAt: '',
}

beforeEach(() => {
  engines.length = 0
  engineError.current = null
})

async function openPreview({ damaged = [], hold, tileMap }: { damaged?: string[]; hold?: string; tileMap?: Tileset['tileMap'] } = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const images = stubCanvas({ damaged })
  if (hold) images.hold(hold)
  const onClose = vi.fn()
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const store = createTestStore()
  const render = (paused = false) => act(async () => root.render(
    <Provider store={store}>
      <GameOverlay
        storyPhases={[]}
        map={makeMap(1, 'Village')}
        events={[]}
        tilesets={[makeComposedTileset(10, 'Terrain', ['0,0'], [], tileMap && { tileMap }), makeTileset(11, 'Old tiles', 2)]}
        objectTypes={[]}
        mapGroups={[]}
        maps={[]}
        sprites={[]}
        enemyTypes={[]}
        equipment={emptyEquipment} hudSettings={null} audioClips={[]} sounds={{}}
        sprite={sprite}
        spriteImageSrc={SPRITE_URL}
        spawnPoint={{ x: 0, y: 0 }}
        playerConfig={{ spriteId: 1, moveSpeed: 3, collisionBox: { offsetX: 0, offsetY: 0, width: 16, height: 16 } }}
        paused={paused}
        onClose={onClose}
      />
    </Provider>,
  ))
  const unmount = () => act(async () => root.unmount())
  onTestFinished(async () => {
    await unmount()
    container.remove()
    vi.unstubAllGlobals()
  })
  await render()
  return {
    images,
    onClose,
    render,
    unmount,
    alert: () => container.querySelector('[role="alert"]')?.textContent ?? null,
    header: () => container.querySelector('span')?.textContent,
    hasCanvas: () => container.querySelector('canvas') !== null,
    click: (name: string) => act(async () => { [...container.querySelectorAll('button')].find((button) => button.textContent === name)!.click() }),
    release: (path: string) => act(async () => { images.release(path) }),
  }
}

describe('images that cannot be loaded', () => {
  it.each([
    ['sprite', SPRITE_URL, 'Hero'],
    ['tilesheet', SHEET_URL, 'Terrain'],
  ])('shows an error for the %s, and starts after a successful retry', async (_name, url, name) => {
    const damaged = [url]
    const { alert, click, hasCanvas, onClose } = await openPreview({ damaged })
    expect(alert()).toContain(`The image of "${name}" could not be loaded.`)
    expect(engines).toHaveLength(0)

    await click('Try again')
    expect(alert()).toContain(name)

    damaged.length = 0
    await click('Try again')
    expect(alert()).toBeNull()
    expect(hasCanvas()).toBe(true)
    expect(engines.map(({ calls }) => calls)).toEqual([['start']])
    expect(onClose).not.toHaveBeenCalled()
  })

  it('can be closed after an error', async () => {
    const { click, onClose } = await openPreview({ damaged: [SPRITE_URL] })
    await click('×')
    expect(onClose).toHaveBeenCalledOnce()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('starts without a single tile image of an old tileset', async () => {
    const { alert } = await openPreview({ damaged: [tileImageUrl(11, 0)] })
    expect(alert()).toBeNull()
    expect([...engines[0].args[3].tileImages.keys()].sort()).toEqual(['10:0', '11:1'])
  })
})

it('shows an error when the engine does not start', async () => {
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  engineError.current = new Error('no context')
  const { alert, click } = await openPreview()
  expect(alert()).toContain('An unexpected error occurred.')
  expect(consoleError).toHaveBeenCalledWith('Could not start the preview', engineError.current)

  engineError.current = null
  await click('Try again')
  expect(engines).toHaveLength(1)
  consoleError.mockRestore()
})

it.each([
  ['loads', []],
  ['fails', [SPRITE_URL]],
])('does nothing when it is closed before the sprite %s', async (_name, damaged) => {
  const { unmount, release } = await openPreview({ damaged, hold: SPRITE_URL })
  await unmount()
  await release(SPRITE_URL)
  expect(engines).toHaveLength(0)
})

describe('pausing while the images load', () => {
  it.each([
    ['paused', [true], ['start', 'pause']],
    ['paused and resumed', [true, false], ['start']],
    ['paused, resumed and paused', [true, false, true], ['start', 'pause']],
  ])('starts in the latest state: %s', async (_name, states, calls) => {
    const { render, release } = await openPreview({ hold: SPRITE_URL })
    for (const paused of states) await render(paused)
    expect(engines).toHaveLength(0)
    await release(SPRITE_URL)
    expect(engines[0].calls).toEqual(calls)
  })

  it('still pauses and resumes a running game', async () => {
    const { render } = await openPreview()
    await render(true)
    await render(false)
    expect(engines[0].calls).toEqual(['start', 'pause', 'resume'])
  })
})

it('shows the name of the active map in the header', async () => {
  const { header } = await openPreview()
  const { onMapChange } = engines[0].args[4]
  expect(header()).toBe('Village')
  await act(async () => onMapChange!(makeMap(2, 'Forest')))
  expect(header()).toBe('Forest')
  await act(async () => onMapChange!(makeMap(1, 'Village')))
  expect(header()).toBe('Village')
})

it('hides the blocked colors and deleted pixels of a tile, also in animation frames', async () => {
  const { images } = await openPreview({ tileMap: { '0,0': { deletedPixels: ['3,2'] }, '1,0': { blockedColors: [pixelColor(5, 6)] }, '2,0': {} } })
  const tileImages = [...engines[0].args[3].tileImages.values()].filter((image) => image instanceof HTMLCanvasElement)
  expect(tileImages.map(images.transparentOn)).toEqual([['3,2'], ['5,6'], []])
})

describe('showing contacts', () => {
  const button = () => [...document.querySelectorAll('button')].find(({ textContent }) => textContent === 'Show contacts')!
  const legend = () => [...document.querySelectorAll('[aria-label="Legend"] li')].map(({ textContent }) => textContent)

  it('is off at the start, and explains the marks while it is on', async () => {
    const { click } = await openPreview()
    expect([button().getAttribute('aria-pressed'), legend()]).toEqual(['false', []])
    await click('Show contacts')
    expect([button().getAttribute('aria-pressed'), legend().length]).toEqual(['true', 10])
    await click('Show contacts')
    expect([button().getAttribute('aria-pressed'), legend()]).toEqual(['false', []])
    expect(engines[0].calls).toEqual(['start', 'show contacts', 'hide contacts'])
  })

  it('works before the images are loaded', async () => {
    const { click, release } = await openPreview({ hold: SPRITE_URL })
    await click('Show contacts')
    await release(SPRITE_URL)
    expect(engines[0].calls).toEqual(['show contacts', 'start'])
  })

  it('gives the focus back to the game after a click, but not after a key', async () => {
    await openPreview()
    button().focus()
    await act(async () => { button().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })) })
    expect(document.activeElement).toBe(button())
    await act(async () => { button().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })) })
    expect(document.activeElement?.tagName).toBe('CANVAS')
  })
})

it('has the focus while it is open, so that Enter does not press the Play button behind it', async () => {
  const play = document.createElement('button')
  document.body.append(play)
  onTestFinished(() => play.remove())
  play.focus()
  const { unmount } = await openPreview()
  expect(document.activeElement).toBeInstanceOf(HTMLCanvasElement)
  await unmount()
  expect(document.activeElement).toBe(play)
})
