import { describe, expect, it } from 'vitest'
import { type Dialog, type DialogNode, dialogProblems } from '../../model/dialog'
import { addChoice, addNode, changeChoice, changeNode, deleteChoice, deleteNode, dialogFromText, moveChoice, setCheckpoint, setRequests, setRewards, setTarget, withDialog, withoutDialog } from '../dialogDraft'

const DIALOG: Dialog = {
  entryId: 'a',
  nodes: [{ id: 'a', text: 'Hi', choices: [{ id: 'x', label: 'Go', nextId: 'b' }, { id: 'y', label: 'Stay' }, { id: 'z', label: 'Wait' }] }, { id: 'b', text: 'Bye' }],
}
const [NODE] = DIALOG.nodes
const order = ({ choices }: DialogNode) => choices?.map(({ id }) => id)

describe('steps', () => {
  it('get their own ID and stay in order', () => {
    const { dialog, nodeId } = addNode(DIALOG)
    expect(dialog.nodes.map(({ id }) => id)).toEqual(['a', 'b', nodeId])
    expect(new Set([nodeId, addNode(dialog).nodeId, 'a', 'b']).size).toBe(4)
  })

  it('leave broken links behind when they are deleted, and the next one becomes the start', () => {
    const withoutTarget = deleteNode(DIALOG, 'b')
    expect(dialogProblems(withoutTarget)).toMatchObject([{ nodeId: 'a', choiceId: 'x', field: 'nextId' }])
    expect(deleteNode(DIALOG, 'a')).toEqual({ entryId: 'b', nodes: [DIALOG.nodes[1]] })
    expect(deleteNode(withoutTarget, 'a')).toBe(withoutTarget)
  })

  it('keep their links when the text changes', () => {
    const changed = changeNode(DIALOG, 'b', (node) => ({ ...node, text: 'Farewell' }))
    expect([changed.nodes[0], changed.nodes[1]]).toEqual([NODE, { id: 'b', text: 'Farewell' }])
  })
})

describe('answers', () => {
  it('take over the next step of the text, and give it back', () => {
    const node = setTarget({ id: 'c', text: 'Hm' }, 'nextId', 'b')
    const { node: first, choiceId } = addChoice(node)
    expect(first).toEqual({ id: 'c', text: 'Hm', choices: [{ id: choiceId, label: '', nextId: 'b' }] })
    expect(addChoice(first).node.choices![1].nextId).toBeUndefined()
    expect(deleteChoice(first, choiceId)).toEqual(node)
  })

  it('move within the list', () => {
    expect(order(moveChoice(NODE, 'x', 1))).toEqual(['y', 'x', 'z'])
    expect(order(moveChoice(NODE, 'z', -1))).toEqual(['x', 'z', 'y'])
    expect([moveChoice(NODE, 'x', -1), moveChoice(NODE, 'z', 1)]).toEqual([NODE, NODE])
    expect(order(deleteChoice(NODE, 'y'))).toEqual(['x', 'z'])
  })

  it('store only what is set', () => {
    const choice = { id: 'x', label: 'Go' }
    expect(setTarget(setTarget(choice, 'failureId', 'b'), 'failureId', null)).toEqual(choice)
    const herb = { itemType: 'custom', itemId: 'herb', amount: 3 }
    const required = setRequests(setCheckpoint(setRewards(choice, [herb]), 7), 'check', [herb])
    expect(required).toEqual({ ...choice, rewards: [herb], requires: { checkpointId: 7 }, requests: [{ ...herb, action: 'check' }] })
    expect(setRewards(setRequests(setCheckpoint(required, null), 'check', []), [])).toEqual(choice)
    expect(changeChoice(NODE, 'y', () => ({ id: 'y', label: 'Leave' })).choices![1].label).toBe('Leave')
  })
})

it('TESS-469 takes the fields of an older answer over when its items change, and only then', () => {
  const old = { id: 'x', label: 'Buy', cost: 5, requires: { itemId: 'bow', checkpointId: 7, minRupees: 20 } }
  const rupees = (amount: number, action: 'check' | 'handover') => ({ itemType: 'rupee', amount, action })
  const bow = { itemType: 'equipment', itemId: 'bow', amount: 1, action: 'check' }
  expect(setCheckpoint(old, 8)).toEqual({ ...old, requires: { ...old.requires, checkpointId: 8 } })
  expect(setRequests(old, 'handover', [{ itemType: 'rupee', amount: 6 }]))
    .toEqual({ id: 'x', label: 'Buy', requires: { checkpointId: 7 }, requests: [bow, rupees(20, 'check'), rupees(6, 'handover')] })
  expect(setRequests(old, 'check', [])).toEqual({ id: 'x', label: 'Buy', requires: { checkpointId: 7 }, requests: [rupees(5, 'handover')] })
})

it('TESS-469 moves the gift of a step to its first answer, because only one of them can give it', () => {
  const rewards = [{ itemType: 'rupee', amount: 5 }]
  const { node } = addChoice({ id: 'a', text: 'Hi', rewards })
  expect(node).toEqual({ id: 'a', text: 'Hi', choices: [{ id: expect.any(String), label: '', rewards }] })
  expect(addChoice(node).node.choices![1].rewards).toBeUndefined()
})

describe('the message', () => {
  it('keeps its text and other settings with a dialog, and has them again without it', () => {
    const properties = { text: 'Old', activation: 'on_enter' }
    const saved = withDialog(properties, DIALOG)
    expect(saved).toEqual({ ...properties, dialog: DIALOG })
    expect(withoutDialog(saved)).toEqual(properties)
  })

  it('stays a plain text with a single step', () => {
    expect(withDialog({ text: 'Old', dialog: DIALOG }, dialogFromText('New'))).toEqual({ text: 'New' })
  })
})

it('TESS-466 keeps a single gift step when saving', () => {
  const dialog = dialogFromText('Take this')
  dialog.nodes[0].rewards = [{ itemType: 'equipment', itemId: 'sword', amount: 1 }]
  expect(withDialog({}, dialog)).toEqual({ dialog })
})

it('TESS-473 keeps a single step with a check, and moves the check to its first answer', () => {
  const check = setTarget(setRequests({ id: 'a', text: 'The key?' }, 'check', [{ itemType: 'small_key', amount: 1 }]), 'failureId', 'b')
  const { node } = addChoice(check)
  expect(withDialog({}, { entryId: 'a', nodes: [check] })).toEqual({ dialog: { entryId: 'a', nodes: [check] } })
  expect(node).toEqual({ id: 'a', text: 'The key?', choices: [{ id: expect.any(String), label: '', requests: [{ itemType: 'small_key', amount: 1, action: 'check' }], failureId: 'b' }] })
})
