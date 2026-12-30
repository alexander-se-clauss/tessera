import { type EditorData, FOREST_ID, HERO_ID, makeEnemyType, makeEvent, makeMap, makeObjectType, TERRAIN_ID, VILLAGE_ID } from '../../src/features/editor/__tests__/harness/fixtures'

const SLASH = 'slash'

/**
 * Two maps without any story. The village has a warp to the ruins at its right end and a Game End in the lower left corner:
 *
 *   . S . . . . . W      W . . . . .
 *   E . . . . . . .      . . . . . .
 *
 * The player has a sword on "j", and there is an enemy that one strike defeats.
 */
export function addStoryVillage(data: EditorData) {
  const grass = (width: number) => [0, 1].flatMap((y) => Array.from({ length: width }, (_, x) => ({ x, y, tilesetId: TERRAIN_ID, tileIndex: (x + y) % 2 })))
  data.maps = [
    makeMap(VILLAGE_ID, 'Village', { width: 8, height: 2 }, { background: grass(8) }),
    makeMap(FOREST_ID, 'Ruins', { width: 6, height: 2 }, { background: grass(6) }),
  ]
  const warp = (id: number, mapId: number, x: number, destination: { mapId: number; x: number; y: number }) => (
    makeEvent(id, x, 0, { mapId, properties: { destination, activation: 'on_enter' } })
  )
  data.events = [
    warp(700, VILLAGE_ID, 7, { mapId: FOREST_ID, x: 1, y: 0 }),
    warp(701, FOREST_ID, 0, { mapId: VILLAGE_ID, x: 6, y: 0 }),
    makeEvent(702, 0, 1, { type: 'game_end', name: 'Game End', properties: { activation: 'on_enter', victoryMessage: 'Peace at last' } }),
  ]
  const barricade = makeObjectType('100', 'Barricade', 0)
  data.objectTypes = [{ ...barricade, config: { ...barricade.config, defaultSolid: true } }]
  const guardian = makeEnemyType('9', 'Guardian')
  data.enemyTypes = [{ ...guardian, config: { ...guardian.config, movement: { type: 'stand' }, touchDamage: 0, hitPoints: 1 } }]

  const hero = data.tilesets.find(({ id }) => id === HERO_ID)!
  hero.metadata = { ...hero.metadata, actions: [{ id: 'swing', name: 'Swing', sequences: { right: { steps: [{ id: 'r1', duration: 100, body: null, held: null }] } } }] }
  const [project] = data.projects
  project.entryPoint = { mapId: VILLAGE_ID, x: 1, y: 0 }
  project.equipment = {
    revision: 1, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: SLASH }],
    actionSets: [{ id: SLASH, name: 'Slash', behavior: { type: 'directional_contact', contactTag: 'blade', damage: 1, contactAreas: { r1: { x: 16, y: 0, width: 16, height: 16 } } } }],
  }
  project.playerConfig = {
    ...project.playerConfig!, moveSpeed: 4,
    loadout: { actionBindings: [{ actionSetId: SLASH, spriteActionId: 'swing' }], ownedItemIds: ['sword'], startingSlots: ['sword', null] },
  }
}
