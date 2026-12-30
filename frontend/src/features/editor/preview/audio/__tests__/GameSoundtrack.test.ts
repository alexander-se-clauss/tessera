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
  const stopEffects = vi.fn()
  const soundtrack = new GameSoundtrack({ sounds, audio: { playMusic: (reference) => { song = reference }, playEffect, stopEffects } })
  soundtrack.enterMap('custom:village')
  return { soundtrack, playEffect, stopEffects, song: () => song }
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

it.each([
  ['the one of the project', null, 'custom:battle'],
  ['its own one', 'custom:drums', 'custom:drums'],
  ['none', 'off', 'custom:village'],
] as const)('TESS-509: a map has %s for ordinary fights, but not for bosses and enemies with their own', (_name, battle, expected) => {
  const { soundtrack, song } = create()
  soundtrack.enterMap('custom:village', battle)
  soundtrack.changeFights([slime])
  expect(song()).toBe(expected)
  soundtrack.changeFights([slime, dragon])
  expect(song()).toBe('custom:boss')
  soundtrack.changeFights([knight, slime])
  expect(song()).toBe('custom:knight')
  soundtrack.enterMap('custom:cave')
  soundtrack.changeFights([slime])
  expect(song()).toBe('custom:battle')
})

it('TESS-509: an enemy that keeps the music leaves it to the next one', () => {
  const { soundtrack, song } = create()
  soundtrack.enterMap('custom:village', 'off')
  soundtrack.changeFights([slime, knight])
  expect(song()).toBe('custom:knight')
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

it('TESS-487: the end of a run silences the music until the next life', () => {
  const { soundtrack, song, playEffect, stopEffects } = create({ ...SOUNDS, victory: 'custom:fanfare' })
  soundtrack.changeFights([dragon])
  soundtrack.finish('victory')
  expect([song(), playEffect.mock.calls]).toEqual([null, [['custom:fanfare']]])
  // Nothing that still happens in this moment can start the music or an effect again.
  soundtrack.changeFights([slime])
  soundtrack.run({ action: 'music', clip: 'custom:party' })
  soundtrack.run({ action: 'effect', clip: 'custom:bell' })
  expect([song(), playEffect.mock.calls.length, stopEffects.mock.calls.length]).toEqual([null, 1, 0])
  soundtrack.reset()
  expect([song(), stopEffects.mock.calls.length]).toEqual(['custom:village', 1])
})

it('TESS-487: of several endings, only the first one with a sound is heard', () => {
  const heard = ([{ gameOver: 'custom:over', playerDeath: 'custom:death' }, { gameOver: 'off', playerDeath: 'custom:death' }, {}] as ProjectSounds[]).map((sounds) => {
    const { soundtrack, playEffect } = create(sounds)
    soundtrack.finish('gameOver', 'playerDeath')
    return playEffect.mock.calls.flat()
  })
  expect(heard).toEqual([['custom:over'], ['custom:death'], []])
})

it('TESS-487: a new map does not cut the effects of a warp', () => {
  const { soundtrack, stopEffects } = create()
  soundtrack.enterMap('custom:cave')
  expect(stopEffects).not.toHaveBeenCalled()
})
