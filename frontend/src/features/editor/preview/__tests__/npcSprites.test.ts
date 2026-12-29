import { expect, it } from 'vitest'
import { makeMap } from '../../__tests__/harness/fixtures'
import { NO_EDITS } from '../../model/phases'
import { npcSpriteIds } from '../spriteImages'

it('TESS-503: finds the sprites of the NPCs in all phases', () => {
  const npc = (id: string, spriteId: number) => ({ id, spriteId, x: 0, y: 0, facing: 'down' as const })
  const map = makeMap(1, 'Village', {
    npcs: [npc('elder', 1)],
    phases: [{ phaseId: 'search', objects: NO_EDITS, enemies: NO_EDITS, npcs: { ...NO_EDITS, added: [npc('scout', 2)], changed: [{ id: 'elder', fields: { spriteId: 3 } }, { id: 'other', fields: { x: 1 } }] } }],
  })
  expect(npcSpriteIds(map)).toEqual([1, 2, 3])
})
