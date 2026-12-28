// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { PROJECT_ID } from '../../__tests__/harness/fixtures'
import type { ProjectSounds, SoundChoice } from '../../model/soundCues'
import { SoundChoiceField } from '../SoundChoiceField'
import { BUNDLED, renderAudio } from './renderAudio'

async function show(value: SoundChoice | null, projectSounds: ProjectSounds) {
  const onChange = vi.fn()
  const page = await renderAudio(
    <SoundChoiceField projectId={PROJECT_ID} cue="rupee" value={value} projectSounds={projectSounds} bundledClips={BUNDLED} onChange={onChange} />,
  )
  return { ...page, onChange }
}

it('TESS-480: shows and plays the sound of the project while nothing else is chosen', async () => {
  const page = await show(null, { rupee: 'custom:key' })
  await vi.waitFor(() => expect(page.valueOf('Rupees')).toBe('Project default (Key)'))
  await page.click(page.button('Play Key'))
  expect(page.audio.playing()).toHaveLength(1)
  await page.open('Rupees')
  expect(page.options().map(({ textContent }) => textContent)).toEqual(['Project default (Key)', 'Off', 'Key', 'CoinIncluded'])
})

it.each([
  ['silent', {}],
  ['silent', { rupee: 'off' }],
  ['missing sound', { rupee: 'custom:deleted' }],
] as const)('TESS-480: names a project default that is %s', async (name, sounds) => {
  const page = await show(null, sounds)
  await vi.waitFor(() => expect(page.valueOf('Rupees')).toBe(`Project default (${name})`))
})

it('TESS-480: turns the sound of one place off', async () => {
  const off = await show(null, { rupee: 'custom:key' })
  await off.choose('Rupees', 'Off')
  expect(off.onChange).toHaveBeenCalledWith('off')
})

it('TESS-480: clearing an own choice restores the project default', async () => {
  const page = await show('off', { rupee: 'custom:key' })
  expect(page.valueOf('Rupees')).toBe('Off')
  await vi.waitFor(async () => {
    await page.open('Rupees')
    expect(page.options()[0].textContent).toBe('Project default (Key)')
  })
  await page.click(page.options()[0])
  expect(page.onChange).toHaveBeenCalledWith(null)
})
