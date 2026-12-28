import { expect, it } from 'vitest'
import { soundAction } from '../soundEvent'

it.each([
  [{ action: 'effect', clip: 'custom:bell' }, { action: 'effect', clip: 'custom:bell' }],
  [{ action: 'music', clip: 'off' }, { action: 'music', clip: 'off' }],
  [{ action: 'restore', clip: 'custom:bell' }, { action: 'restore' }],
  [{ action: 'effect' }, null],
  [{ action: 'effect', clip: 'off' }, null],
  [{ action: 'music', clip: '' }, null],
  [{ action: 'music', clip: 7 }, null],
  [undefined, null],
])('TESS-482: reads the action of %o', (sound, action) => {
  expect(soundAction({ sound })).toEqual(action)
})
