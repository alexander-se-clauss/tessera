import { expect, it } from 'vitest'
import { makeEvent, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapObject } from '../../../model/types'
import { interact } from '../interactions'
import type { StartResult } from '../stateRuns'

const TYPES = new Map([['sign', makeObjectType('sign', 'sign', 0)]])
const CELL = { x: 2, y: 1 }

function sign(id: string, properties: Record<string, unknown>, x = CELL.x): MapObject {
  const base = makeObject(id, 'sign', x, CELL.y)
  return { ...base, properties: { ...base.properties, ...properties } }
}

const trigger = (triggerId: string) => ({ interaction: { type: 'trigger', triggerId } })
const sends = { emitter: { triggerId: 'used', condition: 'on_interact' } }

/** Uses the cell and returns all effects in their order. */
function run({ objects = [], events = [], transition = 'none', hasItem = true }: {
  objects?: MapObject[]; events?: Array<Record<string, unknown>>; transition?: StartResult | 'running'; hasItem?: boolean
}) {
  const log: string[] = []
  interact({ objects, objectTypes: TYPES, events: events.map((properties, index) => makeEvent(index, CELL.x, CELL.y, { properties })), cell: CELL }, {
    triggers: {
      runTransition: ({ id }) => { log.push(`transition ${id}`); return transition },
      sendFromEmitter: ({ id }, condition) => { log.push(`emitter ${id} ${condition}`) },
    },
    useItem: ({ item, itemId, consume }, amount) => { log.push(`item ${amount} ${item} ${itemId} ${consume}`); return hasItem },
    collect: ({ id }) => { log.push(`collect ${id}`) },
    loot: ({ id }) => { log.push(`loot ${id}`) },
    onObjectsChanged: () => { log.push(`changed ${objects.map(({ properties }) => properties.currentState)}`) },
    send: (triggerId) => { log.push(`send ${triggerId}`) },
    say: (text) => { log.push(`say ${text}`) },
  })
  return log
}

it.each<[string, Parameters<typeof run>[0], string[]]>([
  ['an empty cell', {}, []],
  ['an object in another cell', { objects: [sign('a', trigger('go'), 3)] }, []],
  ['a hidden object above an event', { objects: [sign('a', { ...trigger('go'), visible: false })], events: [trigger('event')] }, ['send event']],
  ['the topmost object', { objects: [sign('a', trigger('low')), sign('b', trigger('high')), sign('c', {})] }, ['transition b', 'send high', 'emitter b on_interact']],
  ['an object that only sends', { objects: [sign('a', sends)], events: [trigger('event')] }, ['transition a', 'emitter a on_interact']],
  ['a locked object', { objects: [sign('a', { ...trigger('go'), ...sends })], events: [trigger('event')], transition: 'locked' }, ['transition a']],
  ['an object with a transition', { objects: [sign('a', { ...trigger('go'), ...sends })], transition: 'started' }, ['transition a', 'emitter a on_interact']],
  ['a collectible', { objects: [sign('a', { interaction: { type: 'collect' } })] }, ['transition a', 'collect a', 'emitter a on_interact']],
  ['a chest that opens', { objects: [sign('a', { interaction: { type: 'collect' }, ...sends })], transition: 'started' }, ['transition a', 'loot a', 'emitter a on_interact']],
  ['a chest that is already changing', { objects: [sign('a', { interaction: { type: 'collect' }, ...sends })], transition: 'running' }, ['transition a', 'emitter a on_interact']],
  ['a toggle', { objects: [sign('a', { interaction: { type: 'toggle_state', targetState: 'on', triggerId: 'go' } })] }, ['transition a', 'changed on', 'send go', 'emitter a on_interact']],
  ['an object that talks', { objects: [sign('a', { interaction: { type: 'talk' }, dialogue: 'Hi', ...sends })] }, ['transition a', 'say Hi', 'emitter a on_interact']],
  ['an object without a text', { objects: [sign('a', { interaction: { type: 'talk' }, dialogue: '' })] }, ['transition a', 'emitter a on_interact']],
  ['the topmost event', { events: [trigger('low'), trigger('high')] }, ['send high']],
  ['an event of another kind', { events: [{ interaction: { type: 'warp', triggerId: 'go' } }] }, []],
  ['an item event', { events: [{ interaction: { type: 'item', itemType: 'equipment', itemId: 'bow', consume: false, amount: 2 }, firesTriggerId: 'old' }] }, ['item 2 equipment bow false', 'send old']],
  ['an item event without the item', { events: [{ interaction: { type: 'item', triggerId: 'go' } }], hasItem: false }, ['item 1  undefined true']],
])('%s', (_name, input, expected) => {
  expect(run(input)).toEqual(expected)
})
