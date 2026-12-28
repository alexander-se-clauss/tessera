import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { onTestFinished, vi } from 'vitest'
import { setCredentials } from '../../../auth/model/authSlice'
import { stubAudio } from '../../__tests__/harness/audioStub'
import { required } from '../../__tests__/harness/elements'
import { makeAudioClip, makeEditorData, PROJECT_ID } from '../../__tests__/harness/fixtures'
import { createMockApi, TEST_TOKEN, TEST_USER } from '../../__tests__/harness/mockApi'
import { createTestStore } from '../../__tests__/harness/renderEditor'
import type { PlayableClip } from '../../model/audioClips'
import { audioApi } from '../audioApi'

export const BUNDLED: PlayableClip[] = [
  { reference: 'bundled:overworld', name: 'Overworld', kind: 'music', audioUrl: '/audio/overworld.mp3' },
  { reference: 'bundled:coin', name: 'Coin', kind: 'effect', audioUrl: '/audio/coin.mp3' },
]

/** Renders a component of the audio folder in a project with the song "Village" and the effect "Key". */
export async function renderAudio(element: ReactNode) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const audio = stubAudio()
  const data = makeEditorData()
  data.audioClips.push(makeAudioClip('village', 'Village', 'music'), makeAudioClip('key', 'Key', 'effect'))
  vi.stubGlobal('fetch', createMockApi(data).fetch)
  const store = createTestStore()
  store.dispatch(setCredentials({ token: TEST_TOKEN, user: TEST_USER }))
  // The editor page does this in the app.
  await act(async () => { await store.dispatch(audioApi.endpoints.listAudioClips.initiate(PROJECT_ID)) })
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })
  const render = (next: ReactNode) => act(async () => root.render(<Provider store={store}>{next}</Provider>))
  await render(element)
  const text = () => document.body.textContent
  await vi.waitFor(() => { if (text().includes('Loading…')) throw new Error('still loading') })

  const click = (target: Element, type = 'click') => act(async () => { target.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 })) })
  /** The first button whose name starts with one of these. */
  const button = (...names: string[]) => required(
    [...document.querySelectorAll('button')].find((candidate) => names.some((name) => (candidate.getAttribute('aria-label') ?? candidate.textContent).startsWith(name))),
    `button ${names.join(' or ')}`,
  )
  const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]
  const field = (label?: string) => required(
    [...document.querySelectorAll('.MuiTextField-root')].find((candidate) => !label || candidate.querySelector('.MuiInputLabel-root')?.textContent === label)?.querySelector('[role="combobox"]'),
    `select ${label ?? ''}`,
  )
  const open = async (label?: string) => {
    await click(field(label), 'mousedown')
    await vi.waitFor(() => { if (options().length === 0) throw new Error('no options') })
  }
  return {
    audio, render, text, click, button, options, open,
    valueOf: (label: string) => field(label).textContent,
    choose: async (label: string, option: string) => {
      await open(label)
      await click(required(options().find(({ textContent }) => textContent === option), `option ${option}`))
      await vi.waitFor(() => { if (options().length > 0) throw new Error('still open') })
    },
  }
}
