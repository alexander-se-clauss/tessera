import { expect, it } from 'vitest'
import { dialogPaths } from '../dialogPaths'

it('TESS-471 traces continuations and answers once, including joins, cycles and detached steps', () => {
  const { rows, detached } = dialogPaths({
    entryId: 'start',
    nodes: [
      { id: 'lost', text: 'Unused', nextId: 'deleted' },
      { id: 'start', text: 'Hello', nextId: 'offer' },
      { id: 'offer', text: 'Potion?', choices: [
        { id: 'buy', label: 'Buy', cost: 1, nextId: 'reply', failureId: 'start' },
        { id: 'talk', label: 'Talk', nextId: 'reply' },
        { id: 'leave', label: 'Leave' },
      ] },
      { id: 'reply', text: 'Thanks' },
    ],
  })
  expect(rows.map(row => [row.label, row.kind, row.index])).toEqual([
    ['Start', 'step', 1], ['Continue', 'step', 2],
    ['Buy · Success', 'step', 3], ['Continue', 'end', -1],
    ['Buy · Failure', 'loop', 1], ['Talk', 'join', 3], ['Leave', 'end', -1],
    ['', 'step', 0], ['Continue', 'missing', -1],
  ])
  expect(detached).toBe(7)
  expect(rows[2].ancestors).toEqual(['start', 'offer'])
})
