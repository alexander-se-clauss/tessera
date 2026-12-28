// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { PROJECT_ID } from '../../__tests__/harness/fixtures'
import type { ProjectSounds, SoundPreset } from '../../model/soundCues'
import { ConfigureSoundsDialog } from '../ConfigureSoundsDialog'
import { BUNDLED, renderAudio } from './renderAudio'

const PRESET: SoundPreset = { id: 'adventure', name: 'Adventure', sounds: { areaMusic: 'bundled:overworld', battleMusic: 'bundled:overworld', rupee: 'bundled:coin' } }

async function show(sounds: ProjectSounds) {
  const onSave = vi.fn()
  const onClose = vi.fn()
  const page = await renderAudio(
    <ConfigureSoundsDialog
      open projectId={PROJECT_ID} sounds={sounds} error={null} isSaving={false} presets={[PRESET]} bundledClips={BUNDLED}
      onOpenLibrary={vi.fn()} onClose={onClose} onSave={onSave}
    />,
  )
  return { ...page, onSave, onClose, save: () => page.click(page.button('Save Changes')) }
}

it('TESS-480: chooses, silences and clears single sounds', async () => {
  const page = await show({ bossMusic: 'custom:village' })
  await page.choose('Exploration', 'Village')
  await page.choose('Battle', 'Off')
  await page.choose('Boss battle', 'Not set')
  await page.save()
  expect(page.onSave).toHaveBeenCalledWith({ areaMusic: 'custom:village', battleMusic: 'off' })
})

it('TESS-480: a preset fills a project without own choices at once', async () => {
  const page = await show({})
  await page.click(page.button('Use “Adventure”'))
  expect(page.text()).not.toContain('Replace your own choices?')
  await page.save()
  expect(page.onSave).toHaveBeenCalledWith(PRESET.sounds)
})

it.each([
  ['Keep mine', { ...PRESET.sounds, areaMusic: 'custom:village', rupee: 'off' }],
  ['Replace all', PRESET.sounds],
] as const)('TESS-480: a preset asks about own choices: %s', async (answer, expected) => {
  const page = await show({ areaMusic: 'custom:village', rupee: 'off' })
  await page.click(page.button('Use “Adventure”'))
  expect(page.text()).toContain('You have chosen these yourself: Exploration, Rupees.')
  await page.click(page.button(answer))
  await page.save()
  expect(page.onSave).toHaveBeenCalledWith(expected)
})

it('TESS-480: marks the section of a sound that no longer exists and keeps it', async () => {
  const page = await show({ rupee: 'custom:deleted' })
  await vi.waitFor(() => expect(document.querySelector('#sounds-tab-items')?.textContent).toContain('Needs a repair'))
  expect(document.querySelector('#sounds-tab-music')?.textContent).toBe('Music')
  await page.save()
  expect(page.onSave).toHaveBeenCalledWith({ rupee: 'custom:deleted' })
})

it('TESS-480: asks before it discards changes', async () => {
  const page = await show({})
  await page.click(page.button('Cancel'))
  expect(page.onClose).toHaveBeenCalledTimes(1)

  await page.choose('Battle', 'Off')
  await page.click(page.button('Cancel'))
  expect(page.onClose).toHaveBeenCalledTimes(1)
  await page.click(page.button('Discard'))
  expect(page.onClose).toHaveBeenCalledTimes(2)
})
