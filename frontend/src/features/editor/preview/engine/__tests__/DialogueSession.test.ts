import { expect, it, vi } from 'vitest'
import type { Dialog, DialogChoice, DialogExchange, DialogNode } from '../../../model/dialog'
import { DialogueSession } from '../DialogueSession'
import { wrapText } from '../DialogueBox'

const wrap = (text: string) => wrapText(text, 10, (line) => line.length)
const node = (id: string, text: string, next: Partial<DialogNode> = {}): DialogNode => ({ id, text, ...next })
const choice = (label: string, next: Partial<DialogChoice> = {}): DialogChoice => ({ id: label, label, ...next })

function setup(...contents: Array<string | Dialog>) {
  const effects = { attempt: vi.fn(({ cost }: DialogExchange) => !cost), give: vi.fn() }
  const session = new DialogueSession({ textLines: wrap, choiceLines: wrap }, effects)
  for (const content of contents) session.open(content)
  return {
    session,
    effects,
    press: (...keys: string[]) => session.press(keys),
    /** The visible lines, with a mark in front of the selected answer. */
    lines: () => {
      const { view } = session
      if (!view) return null
      return view.type === 'text' ? view.lines : view.lines.map(({ text, isSelected }) => (isSelected ? `>${text}` : text))
    },
  }
}

const greeting: Dialog = {
  entryId: 'hello',
  nodes: [
    node('bye', 'Bye'),
    node('hello', '1\n2\n3\n4', { choices: [choice('Again', { nextId: 'hello' }), choice('More', { nextId: 'more' }), choice('Leave')] }),
    node('more', 'More', { nextId: 'bye' }),
  ],
}

it('starts with the entry and shows the answers after the last page', () => {
  const { lines, press, session } = setup(greeting)
  expect(lines()).toEqual(['1', '2', '3'])
  expect(session.view).toMatchObject({ isLast: false })
  press('k')
  expect([lines(), session.view]).toEqual([['4'], { type: 'text', lines: ['4'], isLast: false }])
  press('k')
  expect(lines()).toEqual(['>Again', 'More', 'Leave'])
})

it('follows answers and next steps, also back to an earlier step', () => {
  const { lines, press, session } = setup(greeting)
  press('k', 'k', 'k')
  expect(lines()).toEqual(['1', '2', '3'])
  press('k', 'k', 's', 'k')
  expect([lines(), session.view]).toEqual([['More'], { type: 'text', lines: ['More'], isLast: false }])
  press('k')
  expect([lines(), session.view]).toEqual([['Bye'], { type: 'text', lines: ['Bye'], isLast: true }])
  press('k')
  expect(session.isOpen).toBe(false)
})

it('ends with an answer without a target', () => {
  const { press, session } = setup(greeting)
  press('k', 'k', 'arrowdown', 's', 's', 'arrowup', 's', 'k')
  expect(session.isOpen).toBe(false)
})

it('goes to the failure target of an answer that fails, or ends without one', () => {
  const shop: Dialog = {
    entryId: 'a', nodes: [
      node('a', 'Hi', { choices: [choice('Buy', { cost: 1, nextId: 'yes', failureId: 'no' }), choice('Rob', { cost: 1, nextId: 'yes' })] }),
      node('yes', 'Yes'), node('no', 'No', { nextId: 'a' }),
    ],
  }
  const { lines, press, session } = setup(shop)
  press('k', 'k')
  expect(lines()).toEqual(['No'])
  press('k', 'k')
  expect(lines()).toEqual(['>Buy', 'Rob'])
  press('s', 'k')
  expect(session.isOpen).toBe(false)
})

it('returns only the keys that moved the selection', () => {
  const { press } = setup(greeting)
  expect(press('s', 'k', 'k')).toEqual([])
  expect(press('s', 'a', 'j', 'arrowup')).toEqual(['s', 'arrowup'])
})

it('shows the dialogs one after the other', () => {
  const { lines, press, session } = setup('First', ' \n ', greeting)
  expect(session.view).toEqual({ type: 'text', lines: ['First'], isLast: false })
  session.open('Last')
  press('k')
  expect(lines()).toEqual(['1', '2', '3'])
  press('k', 'k', 's', 's', 'k')
  expect(session.view).toEqual({ type: 'text', lines: ['Last'], isLast: true })
  press('k')
  expect([session.isOpen, session.view]).toEqual([false, null])
})

it('scrolls through many and long answers in both directions', () => {
  const labels = ['A', 'B', 'C', 'D', '1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17', 'E']
  const { lines, press } = setup({ entryId: 'a', nodes: [node('a', 'Hi', { choices: labels.map((label) => choice(label)) })] })
  const steps = (key: string, count: number) => Array.from({ length: count }, () => { press(key); return lines() })
  press('k')
  expect(lines()).toEqual(['>A', 'B', 'C'])
  const down = steps('s', 6)
  expect(down).toEqual([
    ['A', '>B', 'C'], ['A', 'B', '>C'], ['B', 'C', '>D'],
    ['>1 2 3 4 5', '>6 7 8 9 10', '>11 12 13'], ['>11 12 13', '>14 15 16', '>17'],
    ['14 15 16', '17', '>E'],
  ])
  press('s')
  expect(lines()).toEqual(down.at(-1))
  expect(steps('w', 4)).toEqual([
    ['>11 12 13', '>14 15 16', '>17'], ['>1 2 3 4 5', '>6 7 8 9 10', '>11 12 13'],
    ['>D', '1 2 3 4 5', '6 7 8 9 10'], ['>C', 'D', '1 2 3 4 5'],
  ])
})

const HERB = { itemType: 'custom', itemId: 'herb', amount: 1 }

it('TESS-467: gives the gift of a step once when it opens, whatever its length and also after a loop', () => {
  const dialog: Dialog = { entryId: 'gift', nodes: [node('gift', '1\n2\n3\n4', { rewards: [HERB], nextId: 'end' }), node('end', 'Again?', { choices: [choice('Yes', { nextId: 'gift' }), choice('No')] })] }
  const { effects, press, session } = setup('First', dialog)
  expect(effects.give).not.toHaveBeenCalled()
  press('k')
  expect(effects.give.mock.calls).toEqual([[[HERB]]])
  press('k', 'k', 'k', 'k')
  expect(session.view).toMatchObject({ lines: ['1', '2', '3'] })
  press('k', 'k', 'k', 's', 'k')
  expect([session.isOpen, effects.give.mock.calls.length]).toEqual([false, 1])
  session.open(dialog)
  expect(effects.give).toHaveBeenCalledTimes(2)
})

it('TESS-467: repeats the reward of an answer in a loop only if the player pays again', () => {
  const answers = [
    choice('Free', { nextId: 'a', rewards: [HERB] }),
    choice('Pay', { nextId: 'a', rewards: [HERB], requests: [{ itemType: 'small_key', amount: 1, action: 'handover' }] }),
  ]
  const { effects, press } = setup({ entryId: 'a', nodes: [node('a', 'Hi', { choices: answers })] })
  press('k', 'k', 'k', 'k', 'k', 's', 'k', 'k', 's', 'k')
  expect(effects.attempt.mock.calls.map(([{ rewards, ...answer }]) => [(answer as DialogChoice).label, rewards?.length ?? 0])).toEqual([['Free', 1], ['Free', 0], ['Pay', 1], ['Pay', 1]])
})

it('TESS-473: checks a step after its text, and gives its reward once and only on success', () => {
  const check = (values: Partial<DialogNode>) => node('a', '1\n2\n3\n4', { rewards: [HERB], nextId: 'yes', failureId: 'no', ...values })
  const dialog = (values: Partial<DialogNode>): Dialog => ({ entryId: 'a', nodes: [check(values), node('yes', 'Yes', { choices: [choice('Back', { nextId: 'a' }), choice('End')] }), node('no', 'No')] })
  const show = { requests: [{ itemType: 'small_key', amount: 1, action: 'check' as const }] }

  const { effects, lines, press } = setup(dialog(show))
  press('k')
  expect([effects.attempt.mock.calls.length, effects.give.mock.calls.length]).toEqual([0, 0])
  press('k')
  expect(lines()).toEqual(['Yes'])
  press('k', 'k', 'k', 'k')
  expect(lines()).toEqual(['Yes'])
  expect(effects.attempt.mock.calls.filter(([{ requests }]) => requests).map(([{ rewards }]) => rewards)).toEqual([[HERB], null])
  expect(effects.give).not.toHaveBeenCalled()

  const poor = setup(dialog({ cost: 5 }))
  poor.press('k', 'k')
  expect(poor.lines()).toEqual(['No'])
})

it('TESS-473: tells that a check can go on after its text', () => {
  const { session } = setup({ entryId: 'a', nodes: [node('a', 'Key?', { requires: { checkpointId: 1 }, failureId: 'b' }), node('b', 'No')] })
  expect(session.view).toMatchObject({ isLast: false })
})

it('TESS-496: reports after each dialog what its successful answers advance', () => {
  const onEnd = vi.fn()
  const question: Dialog = {
    entryId: 'a', nodes: [
      node('a', 'Help?', { choices: [choice('No'), choice('Pay', { cost: 5, fromPhase: 'first', failureId: 'a' }), choice('Yes', { fromPhase: 'second', nextId: 'a' })] }),
    ],
  }
  const session = new DialogueSession({ textLines: wrap, choiceLines: wrap }, {
    attempt: ({ cost }) => !cost, give: vi.fn(), onEnd: (sources) => onEnd([...sources], session.isOpen),
  })
  session.open(question)
  session.open('Bye')
  // Fails, then succeeds twice, and only then leaves.
  session.press(['k', 's', 'k', 'k', 's', 's', 'k', 'k', 's', 's', 'k', 'k'])
  expect(onEnd).not.toHaveBeenCalled()
  session.press(['k'])
  expect(onEnd.mock.calls).toEqual([[['second'], false]])
  session.press(['k'])
  expect(onEnd.mock.calls.slice(1)).toEqual([[[], false]])
})
