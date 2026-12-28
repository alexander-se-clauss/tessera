import { describe, expect, it } from 'vitest'
import { applyPreset, customCues, effectClips, hasSameSounds, resolveSound, SOUND_CUES, type SoundPreset, withSound } from '../soundCues'

const CALM: SoundPreset = { id: 'calm', name: 'Calm', sounds: { swing: 'bundled:soft-swing', rupee: 'bundled:soft-coin', bump: 'bundled:soft-bump' } }
const LOUD: SoundPreset = { id: 'loud', name: 'Loud', sounds: { swing: 'bundled:loud-swing', rupee: 'bundled:loud-coin' } }
const PRESETS = [CALM, LOUD]

describe('resolveSound', () => {
  it.each([
    ['nothing is set', {}, [], null],
    ['only the project has a sound', { swing: 'custom:a' }, [null, undefined], 'custom:a'],
    ['a local choice wins', { swing: 'custom:a' }, ['custom:b'], 'custom:b'],
    ['the first local choice wins', { swing: 'custom:a' }, [null, 'custom:b', 'custom:c'], 'custom:b'],
    ['a local "off" silences the project default', { swing: 'custom:a' }, ['off'], null],
    ['a local choice wins over "off" in the project', { swing: 'off' }, ['custom:b'], 'custom:b'],
    ['the project is silent', { swing: 'off' }, [], null],
  ] as const)('TESS-480: %s', (_name, sounds, local, expected) => {
    expect(resolveSound(sounds, 'swing', ...local)).toBe(expected)
  })
})

describe('presets', () => {
  it('TESS-480: fill a project without sounds and keep cues that they do not have', () => {
    expect(customCues({ footstep: 'custom:a' }, CALM, PRESETS)).toEqual([])
    expect(applyPreset({ footstep: 'custom:a' }, CALM, [])).toEqual({ footstep: 'custom:a', ...CALM.sounds })
  })

  it('TESS-480: replace the sounds of another preset without a question', () => {
    expect(customCues(LOUD.sounds, CALM, PRESETS)).toEqual([])
    expect(customCues(CALM.sounds, CALM, PRESETS)).toEqual([])
  })

  it('TESS-480: keep own choices, also "off", unless they are replaced', () => {
    const sounds = { swing: 'custom:a', rupee: 'off', bump: 'bundled:soft-bump' } as const
    const custom = customCues(sounds, CALM, PRESETS)
    expect(custom).toEqual(['swing', 'rupee'])
    expect(applyPreset(sounds, CALM, custom)).toEqual(sounds)
    expect(applyPreset(sounds, CALM, [])).toEqual(CALM.sounds)
  })

  it('TESS-480: an included sound that was chosen for another cue is an own choice', () => {
    expect(customCues({ swing: 'bundled:soft-coin' }, CALM, PRESETS)).toEqual(['swing'])
  })
})

it('TESS-480: removes a choice instead of storing it empty', () => {
  const sounds = withSound({ swing: 'custom:a', bump: 'off' }, 'swing', null)
  expect(sounds).toEqual({ bump: 'off' })
  expect('swing' in sounds).toBe(false)
  expect(hasSameSounds(sounds, { bump: 'off' })).toBe(true)
  expect(hasSameSounds(sounds, {})).toBe(false)
})

it('TESS-480: every cue has a unique name that the backend accepts', () => {
  const ids = SOUND_CUES.map(({ id }) => id)
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids.filter((id) => !/^[a-z][A-Za-z]{0,39}$/.test(id))).toEqual([])
})

it('TESS-483: finds the clips of all effects once', () => {
  expect(effectClips([{ areaMusic: 'custom:song', swing: 'custom:swing', block: 'off' }, null, { swing: 'custom:swing', enemyHurt: 'bundled:hurt' }]))
    .toEqual(['custom:swing', 'bundled:hurt'])
})
