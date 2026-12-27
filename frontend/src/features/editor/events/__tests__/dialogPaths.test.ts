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

it('TESS-473 has the routes of a checked step, and the rewards on the way that gives them', () => {
  const rupees = [{ itemType: 'rupee', amount: 5 }]
  const { rows } = dialogPaths({
    entryId: 'check',
    nodes: [
      { id: 'check', text: 'Key?', requests: [{ itemType: 'small_key', amount: 1, action: 'check' }], rewards: rupees, nextId: 'ask', failureId: 'no' },
      { id: 'ask', text: 'Which?', choices: [{ id: 'x', label: 'Left', rewards: rupees, nextId: 'bye' }, { id: 'y', label: 'Right', nextId: 'bye' }, { id: 'z', label: 'End', rewards: rupees }] },
      { id: 'bye', text: 'Bye', rewards: rupees }, { id: 'no', text: 'No' },
    ],
  })
  expect(rows.map(({ label, kind, rewards }) => [label, kind, rewards.length])).toEqual([
    ['Start', 'step', 0], ['Continue · Success', 'step', 1],
    ['Left · Success', 'step', 1], ['Continue', 'end', 0], ['Left · Failure', 'end', 0],
    ['Right', 'join', 0], ['End · Success', 'end', 1], ['End · Failure', 'end', 0],
    ['Continue · Failure', 'step', 0], ['Continue', 'end', 0],
  ])
})
