// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeEvent, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { ObjectType } from '../../../model/types'
import type { GameObservation } from '../observation'
import { buildEngine, groupMap } from './harness/buildEngine'
import { startScenario } from './harness/scenario'

const crate: ObjectType = { ...makeObjectType('crate', 'crate', 0), config: { ...makeObjectType('crate', 'crate', 0).config, defaultSolid: true } }

/** The player starts at 1,1 and looks at a block that can be pushed to the right. A coin lies below the player. */
function options() {
  const block = makeObject('block', 'crate', 2, 1)
  const coin = makeObject('coin', 'coin', 1, 2)
  const map = groupMap(1, 0, 0, { objects: [
    { ...block, properties: { ...block.properties, movement: { pattern: 'push_once' }, resetBehavior: 'on_room_exit' } },
    { ...coin, properties: { ...coin.properties, interaction: { type: 'collect', lootType: 'rupee', lootAmount: 1 }, emitter: { triggerId: 'coin', condition: 'on_collected' } } },
  ] })
  return {
    map, maps: [map, groupMap(2, 1, 0)], objectTypes: [crate, makeObjectType('coin', 'coin', 1)],
    events: [makeEvent(1, 4, 0, { type: 'message', properties: { activation: 'on_trigger', listener: { triggerId: 'none' }, text: 'Hi' } })],
    spawn: { x: 1, y: 1, facing: 'right' as const },
  }
}

it('the same keys at the same times lead to the same game', async () => {
  const play = async () => {
    const game = startScenario(options())
    const seen: GameObservation[] = []
    const see = () => seen.push(game.observe())
    see()
    game.walk('right', 0.6)
    see()
    game.wait(0.1)
    see()
    game.walk('left', 0.5)
    game.walk('down', 1)
    see()
    game.walk('right', 4)
    await game.cross('right')
    see()
    return { seen, events: game.events() }
  }
  const first = await play()
  expect(await play()).toEqual(first)
  expect(first.seen.at(-1)).toMatchObject({ mapId: 2, travel: null, player: { rupees: 1 }, objectsByMap: { 1: [{ id: 'block', x: 2 }], 2: [] } })
  expect(first.events.map(({ type }) => type)).toEqual(['objectRemoved', 'triggerSent', 'objectsReset', 'mapEntered'])
})

it('an observation is a copy: the game does not change it, and it does not change the game', () => {
  const game = startScenario(options())
  const before = game.observe()
  const copy = structuredClone(before)
  game.walk('right')
  expect(before).toEqual(copy)

  const expected = game.observe()
  const changed = game.observe()
  Object.assign(changed.player, { x: 0, halfHearts: 0, rupees: 99 })
  changed.player.cell.x = 4
  Object.assign(changed.objectsByMap[1][0], { x: 0, canBePushed: false, isPresent: false })
  changed.objectsByMap[1].pop()
  changed.solidCells.push('0,0')
  expect(game.observe()).toEqual(expected)
  game.wait(0.1)
  expect(game.observe()).toEqual(expected)
})

it('a step is one frame of the loop: at most 0.1 s, and nothing while the game is paused', () => {
  const { engine, press } = buildEngine({ ...options(), spawn: { x: 0, y: 3 } })
  press('d')
  engine.step(5)
  // 4 tiles per second
  expect(engine.observe().player.x).toBeCloseTo(6.4)
  engine.pause()
  engine.step(0.1)
  expect(engine.observe().player.x).toBeCloseTo(6.4)
})
