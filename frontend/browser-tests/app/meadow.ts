import { type EditorData, makeEnemyType, makeObject, makeObjectType } from '../../src/features/editor/__tests__/harness/fixtures'
import { addStoryVillage } from './storyVillage'

/**
 * The village of the story tests, with two bushes and an enemy in the way. The tile of the bushes breaks after two strikes.
 *
 *   . S b . e . b W      W . . . . .
 *   E . . . . . . .      . . . . . .
 */
export function addMeadow(data: EditorData) {
  addStoryVillage(data)
  data.objectTypes.push({ ...makeObjectType('102', 'Bush', 3), tilesetId: 40 })
  const beetle = makeEnemyType('10', 'Beetle')
  data.enemyTypes.push({ ...beetle, config: { ...beetle.config, movement: { type: 'stand' }, touchDamage: 0 } })
  const [village] = data.maps
  const last = makeObject('bush-2', '102', 6, 0)
  // The way back leads to the cell of the last bush, so it must not come back.
  village.objects = [makeObject('bush-1', '102', 2, 0), { ...last, properties: { ...last.properties, resetOverride: 'never' } }]
  village.enemies = [{ id: 'beetle', enemyTypeId: '10', x: 4, y: 0, facing: 'down', returns: 'never' }]
}
