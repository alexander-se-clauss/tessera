import { expect, it } from 'vitest'
import type { Dialog, DialogChoice, DialogNode } from '../../../model/dialog'
import { DialogueSession } from '../DialogueSession'
import { wrapText } from '../DialogueBox'

const wrap = (text: string) => wrapText(text, 10, (line) => line.length)
const node = (id: string, text: string, next: Partial<DialogNode> = {}): DialogNode => ({ id, text, ...next })
const choice = (label: string, next: Partial<DialogChoice> = {}): DialogChoice => ({ id: label, label, ...next })

function setup(...contents: Array<string | Dialog>) {
  const session = new DialogueSession({ textLines: wrap, choiceLines: wrap }, ({ cost }) => !cost)
  for (const content of contents) session.open(content)
  return {
    session,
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
