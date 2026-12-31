import { describe, expect, it } from 'vitest'
import { dialogProblems, playableDialog, type Dialog, type DialogChoice, type DialogNode, type DialogRequest, readableDialog } from '../dialog'

const rupees = (amount: number, action: DialogRequest['action']): DialogRequest => ({ itemType: 'rupee', amount, action })
const BOTTLE: DialogRequest = { itemType: 'equipment', itemId: 'bottle', amount: 1, action: 'check' }

const shop: Dialog = {
  entryId: 'hello',
  nodes: [
    { id: 'thanks', text: 'Thank you!', nextId: null },
    {
      id: 'hello', text: 'A potion?', choices: [
        { id: 'buy', label: 'Buy', nextId: 'thanks', failureId: 'poor', checkpointId: 7, requests: [BOTTLE, rupees(20, 'check'), rupees(10, 'handover')] },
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

  it.each([0, -1, 1.5, 10_000, NaN])('rejects %s rupees', (amount) => {
    for (const action of ['check', 'handover'] as const) expect(problems(withChoices({ requests: [rupees(amount, action)] }))).toEqual(['An item or its amount is not valid.'])
  })

  it.each<Partial<DialogChoice>>([
    { requests: [rupees(1, 'handover')] }, { requests: [rupees(1, 'check')] }, { requests: [BOTTLE] }, { checkpointId: 7 },
  ])('needs an exit that %j cannot close', (check) => {
    const choice = { ...check, failureId: 'a' }
    expect(problems(withChoices(choice))).toEqual([expect.stringContaining('never end')])
    expect(problems(withChoices(choice, {}))).toEqual([])
    expect(problems(withChoices(check))).toEqual([])
  })

  it('finds a loop, but accepts a failure target that no check can reach', () => {
    expect(problems({ entryId: 'a', nodes: [{ id: 'a', text: 'Hi', nextId: 'b' }, { id: 'b', text: 'Ho', nextId: 'a' }] })).toHaveLength(2)
    expect(problems(withChoices({ failureId: 'a', checkpointId: null, requests: [] }))).toEqual([])
  })
})

describe('playableDialog', () => {
  it('returns the stored dialog as it is', () => {
    expect(playableDialog({ text: 'Old', dialog: shop })).toBe(shop)
  })

  it.each([
    undefined, null, 'text', [], {}, { entryId: 'a', nodes: [null] }, { entryId: 'a', nodes: [{ id: 'a', text: 5 }] },
    { entryId: 'a', nodes: [{ id: 'a', text: 'Hi', choices: [{ id: 'x', label: 'Go', checkpointId: 'well' }] }] },
    { entryId: 'b', nodes: [{ id: 'a', text: 'Hi' }] },
  ])('ignores %j', (dialog) => {
    expect(playableDialog({ dialog })).toBeNull()
  })
})

it('TESS-466 preserves ordered exchanges and checks failure paths', () => {
  const trade: DialogChoice = {
    id: 'buy', label: 'Trade',
    requests: [
      { itemType: 'small_key', amount: 1, action: 'handover' },
      { itemType: 'custom', itemId: 'herb', amount: 3, action: 'handover' },
    ],
    rewards: [{ itemType: 'equipment', itemId: 'sword', amount: 1 }],
  }
  const read = (choice: DialogChoice) => playableDialog({ dialog: { entryId: 'a', nodes: [{ id: 'a', text: 'Trade?', choices: [choice] }] } })
  expect(read(trade)?.nodes[0].choices).toEqual([trade])
  expect(read({ ...trade, failureId: 'a' })).toBeNull()
  for (const amount of [0, -1, 0.5, 2]) expect(read({ ...trade, rewards: [{ itemType: 'map', amount }] })).toBeNull()
})

it.each([
  ['equipment without an item', { itemType: 'equipment', amount: 1 }, 'Choose an item.'],
  ['a quest item without an ID', { itemType: 'custom', itemId: ' ', amount: 1 }, 'Enter the ID of the quest item.'],
  ['an unknown kind', { itemType: 'gem', amount: 1 }, 'An item or its amount is not valid.'],
])('TESS-469 tells what is wrong with %s', (_name, item, message) => {
  const node = { id: 'a', text: 'Hi' }
  expect(dialogProblems({ entryId: 'a', nodes: [{ ...node, rewards: [item] }] })).toMatchObject([{ nodeId: 'a', field: 'items', message }])
  expect(dialogProblems({ entryId: 'a', nodes: [{ ...node, choices: [{ id: 'x', label: 'Go', requests: [{ ...item, action: 'check' }] }] }] }))
    .toMatchObject([{ nodeId: 'a', choiceId: 'x', field: 'items', message }])
})

it('TESS-473 checks a step without answers like an answer, but a gift alone cannot fail', () => {
  const step = (values: object) => dialogProblems({ entryId: 'a', nodes: [{ id: 'a', text: 'Key?', ...values }, { id: 'b', text: 'No' }] })
  const requests = [{ itemType: 'small_key', amount: 1, action: 'check' as const }]
  const rewards = [{ itemType: 'rupee', amount: 5 }]
  expect(step({ requests, nextId: 'b', failureId: 'b' })).toEqual([])
  expect(step({ requests, failureId: 'a' })).toMatchObject([{ nodeId: 'a', message: expect.stringContaining('never end') }])
  expect(step({ rewards, failureId: 'a' })).toEqual([])
  expect(step({ requests, failureId: 'gone' })).toMatchObject([{ nodeId: 'a', field: 'failureId' }])
  for (const values of [{ requests }, { rewards }, { checkpointId: 7 }]) {
    expect(step({ ...values, choices: [{ id: 'x', label: 'Go' }] })).toMatchObject([{ message: 'Put conditions and rewards on the answers of this step.' }])
  }
  expect(playableDialog({ dialog: { entryId: 'a', nodes: [{ id: 'a', text: 'Key?', requests: 'key' }] } })).toBeNull()
})

describe('TESS-474: checks and rewards', () => {
  const KEY = { requests: [{ itemType: 'small_key', amount: 1, action: 'check' as const }] }
  const PRICE = { requests: [{ itemType: 'small_key', amount: 1, action: 'handover' as const }] }
  const GIFT = { rewards: [{ itemType: 'rupee', amount: 5 }] }
  const SEPARATE = expect.stringContaining('but not both')
  const dialog = (values: Partial<DialogNode>): Dialog => ({ entryId: 'a', nodes: [{ id: 'a', text: 'Hi', ...values }, { id: 'b', text: 'Bye' }] })
  const answers = (...choices: Partial<DialogChoice>[]) => dialog({ choices: choices.map((choice, index) => ({ id: `c${index}`, label: 'Go', ...choice })) })

  it.each<[string, Dialog]>([
    ['a plain conversation', dialog({ nextId: 'b' })],
    ['a check with two routes', dialog({ ...KEY, nextId: 'b', failureId: 'b' })],
    ['a check before the end', dialog(KEY)],
    ['a single gift', dialog(GIFT)],
    ['a gift at only one ending', answers({ ...GIFT, failureId: 'b' }, { nextId: 'b' })],
    ['a trade as an ending', answers({ ...PRICE, ...GIFT, failureId: 'b' }, {})],
    ['a trade of a step', dialog({ requests: [rupees(5, 'handover')], ...GIFT, failureId: 'b' })],
    ['a price before a text', answers({ ...PRICE, nextId: 'b' })],
    ['a check next to a price', answers({ ...PRICE, nextId: 'b' }, KEY)],
  ])('allows %s', (_name, allowed) => {
    expect(dialogProblems(allowed)).toEqual([])
  })

  it.each<[string, Dialog, object[]]>([
    ['a step that does both', dialog({ ...KEY, ...GIFT }), [{ nodeId: 'a', message: SEPARATE }]],
    ['an answer that does both', answers({ checkpointId: 7, ...GIFT }), [{ nodeId: 'a', message: SEPARATE }]],
    ['answers that do one each', answers(GIFT, { requests: [rupees(5, 'check')] }), [{ nodeId: 'a', message: SEPARATE }]],
    ['a gift before another step', dialog({ ...GIFT, nextId: 'b' }), [{ nodeId: 'a', message: expect.stringContaining('has to end after it') }]],
    ['a trade before another step', answers({}, { ...PRICE, ...GIFT, nextId: 'b' }), [{ nodeId: 'a', choiceId: 'c1', message: expect.stringContaining('has to end the dialog') }]],
  ])('reports %s and does not play it', (_name, invalid, expected) => {
    expect(dialogProblems(invalid)).toEqual(expected)
    expect(playableDialog({ text: 'Hi', dialog: invalid })).toBeNull()
    expect(readableDialog({ dialog: invalid })).toBe(invalid)
  })
})
