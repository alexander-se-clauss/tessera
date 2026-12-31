// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { ContactResponse } from '../model/contactReactions'
import type { Equipment } from '../model/equipment'
import type { MapObject, ObjectType, PlayerConfig } from '../model/types'
import { createEngine } from '../preview/engine/__tests__/harness/createEngine'
import { makeMap, makeObject, makeObjectType, withRules } from './harness/fixtures'
import { openPlayer, SAVE_SETUP, STAB, SWING } from './harness/playerDialog'

const NO_ITEMS = { equipment: { revision: 0, items: [], actionSets: [] }, loadout: { actionBindings: [], ownedItemIds: [], startingSlots: [null, null] as [null, null] } }
const OPEN = 'open'

/** Blocks the way until it is in its second state. */
function roomType(id: string, responses: ContactResponse[]): ObjectType {
  const type = makeObjectType(id, id, 0)
  const sprite = { tileIndex: 0, x: 0, y: 0 }
  return {
    ...type,
    config: {
      ...type.config,
      isStateful: true,
      stateDefs: [{ id: 'before', name: 'Before', collision: 'solid', sprite }, { id: 'after', name: 'After', collision: 'passable', sprite }],
      stateTransitions: id === 'door' ? withRules([{ id: 'opens', fromStateId: 'before', toStateId: 'after', condition: 'on_trigger' }]) : [],
      ...(responses.length > 0 && { contactReactions: { destructible: id === 'target', hitPoints: 2, defeatStateId: 'after', responses } }),
    },
  }
}
const TYPES = [
  roomType('target', [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'blunt', type: 'damage' }]),
  roomType('switch', [{ contactTag: 'blunt', type: 'switch_state', stateId: 'after' }]),
  roomType('door', []),
]

function place(id: string, x: number, y: number, properties: Partial<MapObject['properties']> = {}): MapObject {
  const object = makeObject(id, id, x, y)
  return { ...object, properties: { ...object.properties, ...properties } }
}

/** The player starts above the target or above the switch and looks down. */
function play({ playerConfig, equipment }: { playerConfig: PlayerConfig; equipment: Equipment }, below: 'target' | 'switch') {
  // The engine is cleaned up first and resets all globals, but the editor still needs this one.
  onTestFinished(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
  const objects = [
    place('target', 1, 2),
    place('switch', 4, 2, { emitter: { triggerId: OPEN, condition: 'on_state_change' } }),
    place('door', 7, 1, { listener: { triggerId: OPEN } }),
  ]
  const game = createEngine({
    map: makeMap(1, 'Practice room', { width: 10, height: 8, objects }), objectTypes: TYPES, actions: [SWING, STAB],
    spawn: { x: below === 'target' ? 1 : 4, y: 1 }, player: { loadout: playerConfig.loadout }, equipment,
  })
  return {
    ...game,
    use: (key: 'j' | 'l') => { game.tap(key); game.advance(1) },
    changed: () => ['target', 'switch', 'door'].filter((id) => game.find(id).properties.currentState === 'after'),
  }
}

/** Builds a sword in slot J and a hammer in slot L, with nothing but the dialog. */
async function buildItems() {
  const player = await openPlayer(NO_ITEMS)
  const addItem = async (name: string, action: string, tag: string, damage: string, animation: string) => {
    await player.show('New item')
    await player.enter('Item name', name)
    await player.show('New action')
    await player.enter('Action name', action)
    await player.enter('Contact tag', tag)
    await player.enter('Damage', damage)
    await player.choose('Animation of Hero', animation)
  }
  await player.show('Items & Actions')
  await addItem('Sword', 'Slash', 'blade', '1', 'Swing')
  await player.show('Step 2')
  await player.show('Add contact area')
  await addItem('Hammer', 'Smash', 'blunt', '2', 'Stab')
  await player.show('Step 1')
  await player.show('Add contact area')
  await player.show('Starting Equipment')
  await player.toggleOwned('Sword')
  await player.toggleOwned('Hammer')
  await player.choose('Item in slot J', 'Sword')
  await player.show('Slot L: Empty')
  await player.choose('Item in slot L', 'Hammer')
  await player.save()
  return { player, saved: () => player.api.requests<{ playerConfig: PlayerConfig; equipment: Equipment }>(SAVE_SETUP).at(-1)! }
}

// Each test goes through the whole editor, which takes more than the default 5 s on a slow machine.
describe('TESS-371: from the player dialog to a hit', { timeout: 30_000 }, () => {
  it('two items do what was entered for them', async () => {
    const { saved } = await buildItems()

    const atTarget = play(saved(), 'target')
    atTarget.use('j')
    expect(atTarget.changed()).toEqual([])
    atTarget.use('j')
    expect(atTarget.changed()).toEqual(['target'])

    const atSwitch = play(saved(), 'switch')
    atSwitch.use('j')
    expect(atSwitch.changed()).toEqual([])
    atSwitch.use('l')
    expect(atSwitch.changed()).toEqual(['switch', 'door'])
  })

  it('new names change nothing in the game, and another slot moves the item to the other key', async () => {
    const { player, saved } = await buildItems()
    await player.open()
    await player.show('Items & Actions')
    await player.show('Hammer')
    await player.enter('Item name', 'Mallet')
    await player.enter('Action name', 'Pound')
    await player.show('Starting Equipment')
    await player.show('Slot J: Sword')
    await player.choose('Item in slot J', 'Mallet')
    await player.show('Slot L: Sword')
    await player.choose('Item in slot L', 'Empty')
    await player.save()

    const game = play(saved(), 'switch')
    game.use('l')
    expect(game.changed()).toEqual([])
    game.use('j')
    expect(game.changed()).toEqual(['switch', 'door'])
  })
})
