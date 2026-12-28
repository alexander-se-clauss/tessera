// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { expect, it, onTestFinished, vi } from 'vitest'
import { setCredentials } from '../../../auth/model/authSlice'
import { stubAudio } from '../../__tests__/harness/audioStub'
import { required } from '../../__tests__/harness/elements'
import { makeAudioClip, makeEditorData, PROJECT_ID } from '../../__tests__/harness/fixtures'
import { createMockApi, TEST_TOKEN, TEST_USER } from '../../__tests__/harness/mockApi'
import { createTestStore } from '../../__tests__/harness/renderEditor'
import type { PlayableClip } from '../../model/audioClips'
import { AudioClipPicker } from '../AudioClipPicker'

const BUNDLED: PlayableClip[] = [
  { reference: 'bundled:overworld', name: 'Overworld', kind: 'music', audioUrl: '/audio/overworld.mp3' },
  { reference: 'bundled:coin', name: 'Coin', kind: 'effect', audioUrl: '/audio/coin.mp3' },
]

async function show(value: string | null) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const audio = stubAudio()
  const data = makeEditorData()
  data.audioClips.push(makeAudioClip('village', 'Village', 'music'), makeAudioClip('key', 'Key', 'effect'))
  vi.stubGlobal('fetch', createMockApi(data).fetch)
  const store = createTestStore()
  store.dispatch(setCredentials({ token: TEST_TOKEN, user: TEST_USER }))
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })
  const onChange = vi.fn()
  await act(async () => root.render(
    <Provider store={store}>
      <AudioClipPicker projectId={PROJECT_ID} kind="music" label="Song" value={value} bundledClips={BUNDLED} onChange={onChange} />
    </Provider>,
  ))
  await vi.waitFor(() => { if (host.textContent!.includes('Loading…')) throw new Error('still loading') })
  const click = (element: Element, type = 'click') => act(async () => { element.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 })) })
  return {
    audio,
    onChange,
    text: () => host.textContent,
    button: () => required(host.querySelector('button'), 'audition button'),
    click,
    open: () => click(required(host.querySelector('[role="combobox"]'), 'select'), 'mousedown'),
    options: () => [...document.querySelectorAll<HTMLElement>('[role="option"]')],
  }
}

it('TESS-478: offers the clips of one kind from the project and the bundled ones', async () => {
  const picker = await show(null)
  expect(picker.button().disabled).toBe(true)
  await picker.open()
  await vi.waitFor(() => expect(picker.options().map(({ textContent }) => textContent)).toEqual(['None', 'Village', 'OverworldIncluded']))
  await picker.click(picker.options()[2])
  expect(picker.onChange).toHaveBeenCalledWith('bundled:overworld')
})

it('TESS-478: plays the chosen clip and stops it when the picker is removed', async () => {
  const picker = await show('custom:village')
  await picker.click(picker.button())
  expect(picker.audio.playing()).toEqual([`/assets/projects/${PROJECT_ID}/audio/village.mp3`])
  await picker.click(picker.button())
  expect(picker.audio.playing()).toEqual([])
})

it('TESS-478: keeps and marks a reference without a clip', async () => {
  const picker = await show('custom:deleted')
  await vi.waitFor(() => expect(picker.text()).toContain('Missing sound'))
  expect(picker.text()).toContain('This sound no longer exists.')
  expect(picker.button().disabled).toBe(true)
  expect(picker.onChange).not.toHaveBeenCalled()
})
