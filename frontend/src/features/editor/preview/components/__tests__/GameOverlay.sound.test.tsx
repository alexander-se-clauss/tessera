import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../../__tests__/harness/canvasStub'
import { required } from '../../../__tests__/harness/elements'
import { makeAudioClip, makeEvent, makeGroup, makeMap } from '../../../__tests__/harness/fixtures'
import { createTestStore } from '../../../__tests__/harness/renderEditor'
import { emptyEquipment } from '../../../model/equipment'
import type { ProjectSounds } from '../../../model/soundCues'
import type { GameMap, MapEvent, MapGroup } from '../../../model/types'
import { FakeAudioContext } from '../../audio/__tests__/fakeAudioContext'
import { GameEngine } from '../../engine/GameEngine'
import type { GameSounds, RunOutcome } from '../../engine/types'
import { GameOverlay } from '../GameOverlay'

const CLIPS = [...['village', 'cave', 'field'].map((name) => makeAudioClip(name, name, 'music')), makeAudioClip('bell', 'bell', 'effect')]

type World = { damaged?: string[]; maps?: GameMap[]; mapGroups?: MapGroup[]; sounds?: ProjectSounds; events?: MapEvent[] }

async function open({ damaged = [], maps = [makeMap(1, 'Village')], mapGroups = [], sounds = {}, events = [] }: World = {}) {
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
  // The content of a file is the name of its clip.
  vi.stubGlobal('fetch', async (url: string) => new Response(/([^/]+)\.mp3$/.exec(url)?.[1] ?? '[]'))
  const close = () => act(async () => root.unmount())
  onTestFinished(async () => {
    await close()
    start.mockRestore()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
    localStorage.clear()
  })
  const render = (paused = false) => act(async () => root.render(<Provider store={store}>
    <GameOverlay map={maps[0]} maps={maps} events={events} mapGroups={mapGroups} storyPhases={[]} tilesets={[]} objectTypes={[]}
      sprite={{ id: '1', projectId: '1', name: 'Hero', imageUrl: '/hero.png', blockedColors: [], actions: [],
        baseFrameWidth: 16, baseFrameHeight: 16, columns: 1, rows: 1, states: [], createdAt: '', updatedAt: '' }}
      sprites={[]} enemyTypes={[]} equipment={emptyEquipment} hudSettings={null} audioClips={CLIPS} sounds={sounds} spriteImageSrc="/hero.png"
      spawnPoint={{ x: 0, y: 0 }} playerConfig={{ spriteId: 1, moveSpeed: 3, pushDuration: 0.15, invincibleDuration: 0.8, collisionBox: { offsetX: 0, offsetY: 0, width: 16, height: 16 } }}
      paused={paused} projectStart={{ mapId: maps[0].id, x: 0, y: 0 }} onClose={() => {}} />
  </Provider>))
  await render()
  const control = (selector: string) => required(document.querySelector<HTMLElement>(selector), selector)
  return {
    contexts, render, close,
    /** The songs from the oldest to the newest, also those that fade out. */
    songs: () => contexts.at(-1)!.playing(),
    sources: () => contexts.at(-1)!.sources,
    /** The player has arrived on a map. */
    enter: (map: GameMap) => act(async () => {
      const engine = start.mock.contexts.at(-1) as unknown as { onMapChange: (map: GameMap) => void }
      engine.onMapChange(map)
    }),
    end: (outcome: RunOutcome) => act(async () => { (start.mock.contexts.at(-1) as unknown as { onOutcome: (outcome: RunOutcome) => void }).onOutcome(outcome) }),
    /** What the engine reports. */
    engineSounds: () => (start.mock.contexts.at(-1) as unknown as { sounds: GameSounds }).sounds,
    states: () => contexts.map(({ state }) => state),
    volumes: () => contexts.at(-1)!.gains.slice(0, 2).map(({ gain }) => gain.value),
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

const inGroup = (id: number, mapGroupId: number | null, music: GameMap['music'] = null) => ({ ...makeMap(id, `Map ${id}`), mapGroupId, music })
const GROUPS = [makeGroup(5, 'Village', 'world', { music: 'custom:village' }), makeGroup(6, 'Caves', 'dungeon', { music: 'custom:cave' })]

it('TESS-481: starts with the music of the group and keeps it across its maps', async () => {
  const maps = [inGroup(1, 5), inGroup(2, 5)]
  const { songs, sources, enter } = await open({ maps, mapGroups: GROUPS })
  await vi.waitFor(() => expect(songs()).toEqual([{ name: 'village', volume: 0.7 }]))
  await enter(maps[1])
  await enter(maps[0])
  // A warp on the same map.
  await enter(maps[0])
  expect(sources()).toHaveLength(1)
  expect(songs()).toEqual([{ name: 'village', volume: 0.7 }])
})

it('TESS-481: only the destination stays audible in another region, also after a rapid traversal', async () => {
  const maps = [inGroup(1, 5), inGroup(2, 6), inGroup(3, null), inGroup(4, 5, 'off')]
  const { songs, enter } = await open({ maps, mapGroups: GROUPS, sounds: { areaMusic: 'custom:field' } })
  const audible = () => songs().filter(({ volume }) => volume > 0).map(({ name }) => name)
  await vi.waitFor(() => expect(audible()).toEqual(['village']))
  await enter(maps[1])
  await vi.waitFor(() => expect(audible()).toEqual(['cave']))
  // A map without a group plays the music of the project.
  await enter(maps[2])
  await vi.waitFor(() => expect(audible()).toEqual(['field']))
  // A silent interior.
  await enter(maps[3])
  expect(audible()).toEqual([])
  for (const map of [maps[0], maps[1], maps[2], maps[1]]) await enter(map)
  await vi.waitFor(() => expect(audible()).toEqual(['cave']))
  await vi.waitFor(() => expect(songs()).toEqual([{ name: 'cave', volume: 0.7 }]), { timeout: 3000 })
})

it('TESS-481: a project without music stays silent', async () => {
  const { sources, enter } = await open()
  await enter(makeMap(2, 'Cave'))
  expect(sources()).toEqual([])
})

it('TESS-482: a fight and a sound event change the music, and another map ends both', async () => {
  const maps = [inGroup(1, 5), inGroup(2, 6)]
  const bell = makeEvent(1, 0, 0, { mapId: 1, type: 'sound', properties: { sound: { action: 'effect', clip: 'custom:bell' } } })
  const { songs, sources, enter, engineSounds } = await open({ maps, mapGroups: GROUPS, sounds: { battleMusic: 'custom:field' }, events: [bell] })
  const audible = () => songs().filter(({ volume }) => volume > 0).map(({ name }) => name)
  await vi.waitFor(() => expect(audible()).toEqual(['village']))
  await act(async () => engineSounds().changeFights([{ isBoss: false, music: null }]))
  await vi.waitFor(() => expect(audible()).toEqual(['field']))
  await act(async () => engineSounds().run({ action: 'music', clip: 'off' }))
  expect(audible()).toEqual([])
  await act(async () => engineSounds().run({ action: 'effect', clip: 'custom:bell' }))
  await vi.waitFor(() => expect(sources().map(({ buffer }) => buffer?.name)).toContain('bell'))
  await enter(maps[1])
  await vi.waitFor(() => expect(audible().filter((name) => name !== 'bell')).toEqual(['cave']))
})

it('TESS-483: effects are loaded at the start and play when something happens', async () => {
  const { sources, engineSounds } = await open({ sounds: { swing: 'custom:bell' } })
  await act(async () => engineSounds().play('swing'))
  await vi.waitFor(() => expect(sources().map(({ buffer }) => buffer?.name)).toEqual(['bell']))
  await act(async () => engineSounds().play('swing', { swing: 'off' }))
  expect(sources()).toHaveLength(1)
})

const ENDING = { sounds: { areaMusic: 'custom:village', victory: 'custom:bell', gameOver: 'custom:bell' } as ProjectSounds }

it('TESS-487: a restart and closing the preview end the sound of the ending', async () => {
  const { contexts, engineSounds, end, click, songs, close } = await open(ENDING)
  const names = () => songs().map(({ name }) => name)
  const finish = async (cue: 'victory' | 'gameOver', outcome: RunOutcome) => {
    await act(async () => engineSounds().finish(cue))
    await vi.waitFor(() => expect(names()).toContain('bell'))
    await end(outcome)
  }
  await finish('gameOver', { kind: 'death' })
  await click([...document.querySelectorAll('button')].find(({ textContent }) => textContent === 'Restart')!)
  expect(contexts.map(({ state }) => state)).toEqual(['closed', 'running'])
  expect(contexts[0].names()).toEqual([])
  await vi.waitFor(() => expect(names()).toEqual(['village']))

  await finish('victory', { kind: 'victory', message: 'Done' })
  await close()
  expect(contexts.at(-1)!.names()).toEqual([])
})
