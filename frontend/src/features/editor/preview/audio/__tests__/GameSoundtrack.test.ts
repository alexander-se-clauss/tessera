import { expect, it, vi } from 'vitest'
import type { ProjectSounds } from '../../../model/soundCues'
import type { Fight } from '../../engine/types'
import { GameSoundtrack } from '../GameSoundtrack'

const SOUNDS: ProjectSounds = { battleMusic: 'custom:battle', bossMusic: 'custom:boss' }
const slime: Fight = { isBoss: false, music: null }
const knight: Fight = { isBoss: false, music: 'custom:knight' }
const dragon: Fight = { isBoss: true, music: null }

function create(sounds = SOUNDS) {
  let song: string | null = null
  const playEffect = vi.fn()
  const soundtrack = new GameSoundtrack({ sounds, audio: { playMusic: (reference) => { song = reference }, playEffect } })
  soundtrack.enterMap('custom:village')
  return { soundtrack, playEffect, song: () => song }
}

it('TESS-482: a boss interrupts a fight, and the fight goes on after it', () => {
  const { soundtrack, song } = create()
  const heard = [[slime], [slime, dragon], [slime], []].map((fights) => {
    soundtrack.changeFights(fights)
    return song()
  })
  expect(heard).toEqual(['custom:battle', 'custom:boss', 'custom:battle', 'custom:village'])
})

it('TESS-482: the enemy that has fought the longest keeps its music', () => {
  const { soundtrack, song } = create()
  soundtrack.changeFights([knight, slime])
  expect(song()).toBe('custom:knight')
  soundtrack.changeFights([slime])
  expect(song()).toBe('custom:battle')
})

it('TESS-482: an enemy without music changes nothing', () => {
  const { soundtrack, song } = create()
  soundtrack.changeFights([{ isBoss: true, music: 'off' }])
  expect(song()).toBe('custom:village')
  soundtrack.changeFights([{ isBoss: true, music: 'off' }, slime])
  expect(song()).toBe('custom:battle')
  const silent = create({})
  silent.soundtrack.changeFights([slime, dragon])
  expect(silent.song()).toBe('custom:village')
})

it('TESS-482: scripted music goes before a boss, and its end restores what fits now', () => {
  const { soundtrack, song } = create()
  soundtrack.run({ action: 'music', clip: 'custom:ritual' })
  soundtrack.changeFights([dragon])
  expect(song()).toBe('custom:ritual')
  soundtrack.run({ action: 'music', clip: 'off' })
  expect(song()).toBeNull()
  soundtrack.run({ action: 'restore' })
  soundtrack.run({ action: 'restore' })
  expect(song()).toBe('custom:boss')
})

it('TESS-482: another map and the end of a run clear fights and scripted music', () => {
  const { soundtrack, song } = create()
  soundtrack.changeFights([dragon])
  soundtrack.run({ action: 'music', clip: 'custom:ritual' })
  soundtrack.enterMap('custom:cave')
  expect(song()).toBe('custom:cave')
  soundtrack.changeFights([dragon])
  soundtrack.run({ action: 'music', clip: 'custom:ritual' })
  soundtrack.reset()
  expect(song()).toBe('custom:cave')
})

it('TESS-483: a cue plays the own sound, then the one of the project, and "off" is silent', () => {
  const { soundtrack, playEffect } = create({ swing: 'custom:swing' })
  soundtrack.play('swing')
  soundtrack.play('swing', { swing: 'custom:axe' })
  soundtrack.play('swing', { swing: 'off' })
  soundtrack.play('block', { swing: 'custom:axe' })
  expect(playEffect.mock.calls).toEqual([['custom:swing'], ['custom:axe']])
})

it('TESS-482: an effect does not touch the music', () => {
  const { soundtrack, playEffect, song } = create()
  soundtrack.run({ action: 'effect', clip: 'custom:bell' })
  expect(playEffect).toHaveBeenCalledExactlyOnceWith('custom:bell')
  expect(song()).toBe('custom:village')
})
