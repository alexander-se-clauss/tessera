import { describe, expect, it } from 'vitest'
import { dialogProblems, playableDialog, type Dialog, type DialogChoice } from '../dialog'

const shop: Dialog = {
  entryId: 'hello',
  nodes: [
    { id: 'thanks', text: 'Thank you!', nextId: null },
    {
      id: 'hello', text: 'A potion?', choices: [
        { id: 'buy', label: 'Buy', nextId: 'thanks', failureId: 'poor', cost: 10, requires: { itemId: 'bottle', checkpointId: 7, minRupees: 20 } },
        { id: 'leave', label: 'Leave' },
      ],
    },
    { id: 'poor', text: 'Come back later.', nextId: 'hello' },
  ],
}

const withChoices = (...choices: Partial<DialogChoice>[]): Dialog => ({
  entryId: 'a',
  nodes: [{ id: 'a', text: 'Hi', choices: choices.map((choice, index) => ({ id: `c${index}`, label: 'Go', ...choice })) }],
})
const problems = (dialog: Dialog) => dialogProblems(dialog).map(({ message }) => message)

describe('dialogProblems', () => {
  it('has none for a shop with a way back', () => {
    expect(dialogProblems(shop)).toEqual([])
  })

  it('finds links to missing steps', () => {
    expect(problems({ entryId: 'b', nodes: [{ id: 'a', text: 'Hi' }] })).toEqual(['The first step does not exist.'])
    expect(problems({ entryId: 'a', nodes: [{ id: 'a', text: 'Hi', nextId: 'b' }] })).toEqual(['The next step does not exist.'])
    expect(dialogProblems(withChoices({}, { nextId: 'b', failureId: 'c' }))).toEqual([
      { nodeId: 'a', choiceId: 'c1', field: 'nextId', message: 'The next step does not exist.' },
      { nodeId: 'a', choiceId: 'c1', field: 'failureId', message: 'The step for a failed check does not exist.' },
    ])
  })

  it('finds duplicate IDs', () => {
    expect(problems({ entryId: 'a', nodes: [{ id: 'a', text: 'Hi' }, { id: 'a', text: 'Bye' }] })).toEqual(['Two steps have the same ID.'])
    expect(problems(withChoices({ id: 'x' }, { id: 'x' }))).toEqual(['Two answers have the same ID.'])
  })

  it.each([-1, 1.5, 10_000, NaN])('rejects %s rupees', (amount) => {
    const message = 'Rupees must be a whole number from 0 to 9999.'
    expect(problems(withChoices({ cost: amount }))).toEqual([message])
    expect(problems(withChoices({ requires: { minRupees: amount } }))).toEqual([message])
  })

  it.each<Partial<DialogChoice>>([
    { cost: 1 }, { requires: { minRupees: 1 } }, { requires: { itemId: 'bottle' } }, { requires: { checkpointId: 7 } },
  ])('needs an exit that %j cannot close', (check) => {
    const choice = { ...check, failureId: 'a' }
    expect(problems(withChoices(choice))).toEqual([expect.stringContaining('never end')])
    expect(problems(withChoices(choice, {}))).toEqual([])
    expect(problems(withChoices(check))).toEqual([])
  })

  it('finds a loop, but accepts a failure target that no check can reach', () => {
    expect(problems({ entryId: 'a', nodes: [{ id: 'a', text: 'Hi', nextId: 'b' }, { id: 'b', text: 'Ho', nextId: 'a' }] })).toHaveLength(2)
    expect(problems(withChoices({ failureId: 'a', cost: 0, requires: {} }))).toEqual([])
  })
})

describe('playableDialog', () => {
  it('returns the stored dialog as it is', () => {
    expect(playableDialog({ text: 'Old', dialog: shop })).toBe(shop)
  })

  it.each([
    undefined, null, 'text', [], {}, { entryId: 'a', nodes: [null] }, { entryId: 'a', nodes: [{ id: 'a', text: 5 }] },
    { entryId: 'a', nodes: [{ id: 'a', text: 'Hi', choices: [{ id: 'x', label: 'Go', requires: 'item' }] }] },
    { entryId: 'b', nodes: [{ id: 'a', text: 'Hi' }] },
  ])('ignores %j', (dialog) => {
    expect(playableDialog({ dialog })).toBeNull()
  })
})
