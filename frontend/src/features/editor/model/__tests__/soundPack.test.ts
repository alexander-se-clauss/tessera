import { expect, it } from 'vitest'
import { BUNDLED_CLIPS } from '../audioClips'
import { SOUND_CUES, SOUND_PRESETS } from '../soundCues'
import { SOUND_PACK } from '../soundPack'

it('TESS-488: names and IDs are unique, and the backend accepts the references', () => {
  for (const values of [SOUND_PACK.map(({ id }) => id), SOUND_PACK.map(({ kind, name }) => `${kind} ${name}`)]) expect(new Set(values).size).toBe(values.length)
  expect(BUNDLED_CLIPS.filter(({ reference }) => !/^bundled:[a-z0-9-]{1,60}$/.test(reference))).toEqual([])
})

it('TESS-488: the preset sets every cue to its own sound of the right kind', () => {
  const [{ sounds }] = SOUND_PRESETS
  const kindOf = (reference?: string) => BUNDLED_CLIPS.find((clip) => clip.reference === reference)?.kind
  expect(SOUND_CUES.map(({ id }) => [id, kindOf(sounds[id])])).toEqual(SOUND_CUES.map(({ id, kind }) => [id, kind]))
  expect(new Set(Object.values(sounds)).size).toBe(SOUND_CUES.length)
})
