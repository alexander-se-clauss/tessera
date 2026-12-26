import { expect, it } from 'vitest'
import { isComplete } from '../completion'

const check = (members: string[], satisfied: string[]) => isComplete(members, (member) => satisfied.includes(member))

it.each<[string, string[], string[], boolean]>([
  ['no members', [], ['a'], false],
  ['a single one', ['a'], ['a'], true],
  ['a single one that is missing', ['a'], ['b'], false],
  ['all of several, in any order', ['a', 'b', 'c'], ['c', 'a', 'b'], true],
  ['only some of several', ['a', 'b', 'c'], ['b', 'a'], false],
  ['a repeated one in place of another', ['a', 'b'], ['a', 'a'], false],
  ['a member that is listed twice', ['a', 'a'], ['a'], true],
])('TESS-419: %s', (_case, members, satisfied, expected) => {
  expect(check(members, satisfied)).toBe(expected)
})

it('TESS-419: is complete again after a member was not satisfied for a while', () => {
  const satisfied = new Set(['a', 'b'])
  const isReady = () => isComplete(['a', 'b'], (member) => satisfied.has(member))
  expect(isReady()).toBe(true)
  satisfied.delete('b')
  expect(isReady()).toBe(false)
  satisfied.add('b')
  expect(isReady()).toBe(true)
})
