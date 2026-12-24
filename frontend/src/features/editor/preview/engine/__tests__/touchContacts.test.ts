import { expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapObject } from '../../../model/types'
import { type Contact, updateContacts } from '../touchContacts'

const TYPES = new Map([['crate', makeObjectType('crate', 'crate', 0, 2)]])
const crate = makeObject('crate', 'crate', 2, 1)
const hidden: MapObject = { ...crate, properties: { ...crate.properties, visible: false } }

/** The player has a box of 16x16 px at the position. The crate covers x from 32 to 64 and y from 16 to 32. */
function update({ x, y = 16, previous, blocked = false, object = crate }: { x: number; y?: number; previous?: Contact; blocked?: boolean; object?: MapObject }) {
  const { contacts, touched } = updateContacts({
    previous: new Map(previous ? [['crate', previous]] : []),
    objects: [object],
    objectTypes: TYPES,
    tileSize: { tileWidth: 16, tileHeight: 16 },
    player: { tileX: Math.floor(x / 16), tileY: Math.floor(y / 16), collisionBox: { x, y, width: 16, height: 16 } },
    blockedBy: blocked ? object : null,
  })
  return [contacts.get('crate'), touched.map(({ id }) => id)]
}

it.each<[string, Parameters<typeof update>[0], [Contact | undefined, string[]]]>([
  ['a player in the first cell', { x: 32 }, ['on', ['crate']]],
  ['a player in the second cell', { x: 63 }, ['on', ['crate']]],
  ['a player who already stood on it', { x: 32, previous: 'on' }, ['on', []]],
  ['a player who stands beside it', { x: 16 }, [undefined, []]],
  ['a player who walks against it', { x: 16, blocked: true }, ['against', ['crate']]],
  ['a player who stays beside it after that', { x: 15.5, previous: 'against' }, ['against', []]],
  ['a player who leaves by 1 px', { x: 15, previous: 'against' }, [undefined, []]],
  ['a player who steps off beside it', { x: 16, previous: 'on' }, [undefined, []]],
  ['a player who walks from beside it onto it', { x: 32, previous: 'against' }, ['on', []]],
  ['a hidden object', { x: 32, previous: 'on', object: hidden }, [undefined, []]],
  ['an object of an unknown type', { x: 32, object: { ...crate, objectTypeId: 'missing' } }, [undefined, []]],
])('%s', (_name, input, expected) => {
  expect(update(input)).toEqual(expected)
})
