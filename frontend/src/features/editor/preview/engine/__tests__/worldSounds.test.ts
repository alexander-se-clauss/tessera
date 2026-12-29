import { expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { SoundCue } from '../../../model/soundCues'
import type { ObjectType } from '../../../model/types'
import { type StateChange, stateChangeCue } from '../worldSounds'

const base = makeObjectType('bush', 'bush', 0)
const bush: ObjectType = {
  ...base,
  config: {
    ...base.config, isStateful: true,
    stateDefs: [
      { id: 'solid', name: '', sprite: { tileIndex: 0 }, collision: 'solid' },
      { id: 'other', name: '', sprite: { tileIndex: 0 }, collision: 'solid' },
      { id: 'gone', name: '', sprite: { tileIndex: 0 }, collision: 'solid', absent: true },
    ],
  },
}

it.each<[StateChange['cause'], string, string, SoundCue]>([
  ['action', 'solid', 'gone', 'break'],
  ['action', 'solid', 'other', 'switch'],
  ['action', 'gone', 'solid', 'door'],
  ['defeat', 'solid', 'other', 'break'],
  ['on_trigger', 'solid', 'gone', 'door'],
  ['on_pushed', 'solid', 'other', 'switch'],
])('TESS-485: "%s" from %s to %s is heard as %s', (cause, fromStateId, toStateId, cue) => {
  expect(stateChangeCue({ object: makeObject('a', 'bush', 0, 0), fromStateId, toStateId, cause }, bush)).toBe(cue)
})
