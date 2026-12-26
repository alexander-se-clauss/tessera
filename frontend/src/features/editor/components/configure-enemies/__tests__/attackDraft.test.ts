import { describe, expect, it } from 'vitest'
import type { SpriteAction } from '../../../model/spriteActions'
import type { AttackAction, EnemyAttack } from '../../../model/types'
import { type AttackEntry, canRemoveEntry, changeAttack, changeEntry, insertEntry, moveInList, newAttack, newBrokenLink, removeEntry } from '../attackDraft'

const BITE: SpriteAction = { id: 'bite', name: 'Bite', sequences: { right: { steps: [{ id: 'r1', duration: 100, body: null, held: null }] } } }
const area = { x: 0, y: 0, width: 4, height: 4 }
const strike = (changes: Partial<AttackAction> = {}): AttackAction => ({ type: 'action', spriteActionId: 'bite', damage: 1, contactAreas: {}, ...changes })
const pause: AttackEntry = { type: 'pause', duration: 300 }

describe('attacks', () => {
  it('start with an action and a free name', () => {
    const first = newAttack([], BITE)
    expect(first).toMatchObject({ name: 'Attack 1', sequence: [{ type: 'action', spriteActionId: 'bite', contactAreas: {} }] })
    const second = newAttack([first], BITE)
    expect(second.name).toBe('Attack 2')
    expect(second.id).not.toBe(first.id)
    expect(changeAttack([first, second], second.id, { range: 2.5 })).toEqual([first, { ...second, range: 2.5 }])
  })

  it('change places, but not beyond the ends', () => {
    expect(moveInList(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
    expect(moveInList(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moveInList(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
    expect(moveInList(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  })
})

describe('sequence', () => {
  it('gets an entry behind the selected one', () => {
    expect(insertEntry([strike(), strike({ damage: 2 })], 0, pause)).toEqual([strike(), pause, strike({ damage: 2 })])
  })

  it('changes one entry', () => {
    expect(changeEntry([strike(), pause], 1, { type: 'pause', duration: 5 })).toEqual([strike(), { type: 'pause', duration: 5 }])
  })

  it('keeps its last action', () => {
    expect(canRemoveEntry([pause, strike()], 1)).toBe(false)
    expect(removeEntry([pause, strike()], 1)).toEqual([pause, strike()])
    expect(removeEntry([pause, strike()], 0)).toEqual([strike()])
    expect(removeEntry([strike(), strike({ damage: 2 })], 0)).toEqual([strike({ damage: 2 })])
  })
})

describe('new broken links', () => {
  const attack = (id: string, ...sequence: AttackEntry[]): EnemyAttack => ({ id, name: id, range: 1, cooldown: 0, sequence })
  const gone = strike({ spriteActionId: 'gone', contactAreas: { g1: area } })
  const lost = strike({ contactAreas: { r1: area, g1: area } })

  it('are none if everything exists, or was stored with the same attack', () => {
    expect(newBrokenLink([attack('a', strike({ contactAreas: { r1: area } }))], [], [BITE])).toBeNull()
    expect(newBrokenLink([attack('a', pause, gone, lost)], [attack('a', gone, lost)], [BITE])).toBeNull()
  })

  it('are found if another attack had them, or another animation had the area', () => {
    expect(newBrokenLink([attack('b', pause, gone)], [attack('a', gone)], [BITE])).toEqual({ attackId: 'b', entryIndex: 1, missing: 'action' })
    expect(newBrokenLink([attack('a', strike({ contactAreas: { g1: area } }))], [attack('a', gone)], [BITE])).toEqual({ attackId: 'a', entryIndex: 0, missing: 'steps' })
  })
})
