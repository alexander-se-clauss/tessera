import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../../__tests__/harness/canvasStub'
import { required } from '../../../__tests__/harness/elements'
import { makeMap } from '../../../__tests__/harness/fixtures'
import { createTestStore } from '../../../__tests__/harness/renderEditor'
import { emptyEquipment } from '../../../model/equipment'
import { FakeAudioContext } from '../../audio/__tests__/fakeAudioContext'
import { GameEngine } from '../../engine/GameEngine'
import { GameOverlay } from '../GameOverlay'

async function open({ damaged = [] as string[] } = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  stubCanvas({ damaged })
  const start = vi.spyOn(GameEngine.prototype, 'start').mockImplementation(() => {})
  const contexts: FakeAudioContext[] = []
  vi.stubGlobal('AudioContext', class extends FakeAudioContext {
    constructor() {
      super()
      contexts.push(this)
    }
  })
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  const store = createTestStore()
  const close = () => act(async () => root.unmount())
  onTestFinished(async () => {
    await close()
    start.mockRestore()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
    localStorage.clear()
  })
  const map = makeMap(1, 'Village')
  const render = (paused = false) => act(async () => root.render(<Provider store={store}>
    <GameOverlay map={map} maps={[map]} events={[]} mapGroups={[]} tilesets={[]} objectTypes={[]}
      sprite={{ id: '1', projectId: '1', name: 'Hero', imageUrl: '/hero.png', blockedColors: [], actions: [],
        baseFrameWidth: 16, baseFrameHeight: 16, columns: 1, rows: 1, states: [], createdAt: '', updatedAt: '' }}
      sprites={[]} enemyTypes={[]} equipment={emptyEquipment} hudSettings={null} audioClips={[]} spriteImageSrc="/hero.png"
      spawnPoint={{ x: 0, y: 0 }} playerConfig={{ spriteId: 1, moveSpeed: 3, collisionBox: { offsetX: 0, offsetY: 0, width: 16, height: 16 } }}
      paused={paused} onClose={() => {}} />
  </Provider>))
  await render()
  const control = (selector: string) => required(document.querySelector<HTMLElement>(selector), selector)
  return {
    contexts, render, close,
    states: () => contexts.map(({ state }) => state),
    volumes: () => contexts.at(-1)!.gains.map(({ gain }) => gain.value),
    mute: () => control('button[aria-label="Mute"]'),
    click: (element: HTMLElement) => act(async () => { element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })) }),
  }
}

it('TESS-479: the sound pauses with the game and ends when the preview closes', async () => {
  const { render, states, close } = await open()
  expect(states()).toEqual(['running'])
  await render(true)
  expect(states()).toEqual(['suspended'])
  await render(false)
  expect(states()).toEqual(['running'])
  await close()
  expect(states()).toEqual(['closed'])
})

it('TESS-479: another start replaces the sound of the old one and keeps the settings', async () => {
  const damaged = ['/hero.png']
  const { states, volumes, mute, click } = await open({ damaged })
  await click(mute())
  damaged.length = 0
  await click([...document.querySelectorAll('button')].find(({ textContent }) => textContent === 'Try again')!)
  expect(states()).toEqual(['closed', 'running'])
  expect(volumes()).toEqual([0, 0])
})

it('TESS-479: mutes at once, gives the keys back to the game and remembers it', async () => {
  const first = await open()
  expect(first.volumes()).toEqual([0.7, 1])
  expect(first.mute().getAttribute('aria-pressed')).toBe('false')
  await first.click(first.mute())
  expect(first.volumes()).toEqual([0, 0])
  expect(first.mute().getAttribute('aria-pressed')).toBe('true')
  expect(document.activeElement?.tagName).toBe('CANVAS')
  await first.close()

  const second = await open()
  expect(second.mute().getAttribute('aria-pressed')).toBe('true')
  expect(second.volumes()).toEqual([0, 0])
  await second.click(second.mute())
  expect(second.volumes()).toEqual([0.7, 1])
})

it('TESS-479: arrow keys on a volume do not reach the game', async () => {
  await open()
  const pressed = vi.fn()
  window.addEventListener('keydown', pressed)
  onTestFinished(() => window.removeEventListener('keydown', pressed))
  const slider = required(document.querySelector<HTMLElement>('input[aria-label="Music volume"]'), 'volume of the music')
  const press = (key: string) => act(async () => { slider.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
  await press('ArrowRight')
  expect(pressed).not.toHaveBeenCalled()
  await press('w')
  expect(pressed).toHaveBeenCalledOnce()
})
