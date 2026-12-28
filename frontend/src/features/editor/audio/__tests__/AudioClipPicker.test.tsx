// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { PROJECT_ID } from '../../__tests__/harness/fixtures'
import type { SoundChoice } from '../../model/soundCues'
import { AudioClipPicker } from '../AudioClipPicker'
import { BUNDLED, renderAudio } from './renderAudio'

async function show(value: SoundChoice | null) {
  const onChange = vi.fn()
  const page = await renderAudio(<AudioClipPicker projectId={PROJECT_ID} kind="music" label="Song" value={value} bundledClips={BUNDLED} onChange={onChange} />)
  return { ...page, onChange, button: () => page.button('Play', 'Stop') }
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
