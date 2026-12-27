import { allRequests, type Dialog, type DialogChoice, type DialogItem, type DialogNode, type DialogRequest } from '../model/dialog'

/** Steps that lead to the end are stored without a target. */
export type StepTarget = string | null

const newNode = (text = ''): DialogNode => ({ id: crypto.randomUUID(), text })

/** What a message with a plain text becomes. */
export function dialogFromText(text: string): Dialog {
  const node = newNode(text)
  return { entryId: node.id, nodes: [node] }
}

/** The properties of the message with the dialog. A single text needs none, so the message stays a simple sign. The old text is kept. */
export function withDialog(properties: Record<string, unknown>, dialog: Dialog): Record<string, unknown> {
  const [node, ...others] = dialog.nodes
  if (others.length === 0 && !node.choices?.length && !node.rewards?.length) return { ...withoutDialog(properties), text: node.text }
  return { ...properties, dialog }
}

export function withoutDialog(properties: Record<string, unknown>): Record<string, unknown> {
  return without(properties, 'dialog')
}

export function addNode(dialog: Dialog): { dialog: Dialog; nodeId: string } {
  const node = newNode()
  return { dialog: { ...dialog, nodes: [...dialog.nodes, node] }, nodeId: node.id }
}

/** Links to the node stay, so that the author sees what has to lead elsewhere. The last node cannot be deleted. */
export function deleteNode(dialog: Dialog, nodeId: string): Dialog {
  const nodes = dialog.nodes.filter(({ id }) => id !== nodeId)
  if (nodes.length === 0) return dialog
  return { entryId: dialog.entryId === nodeId ? nodes[0].id : dialog.entryId, nodes }
}

export function changeNode(dialog: Dialog, nodeId: string, change: (node: DialogNode) => DialogNode): Dialog {
  return { ...dialog, nodes: dialog.nodes.map((node) => (node.id === nodeId ? change(node) : node)) }
}

/** The first choice takes over where the node led to and what it gave, because a node with choices gives nothing itself. */
export function addChoice(node: DialogNode): { node: DialogNode; choiceId: string } {
  const choice: DialogChoice = {
    id: crypto.randomUUID(), label: '',
    ...(!node.choices?.length && node.nextId != null && { nextId: node.nextId }), ...(node.rewards?.length && { rewards: node.rewards }),
  }
  return { node: { ...without(without(node, 'nextId'), 'rewards'), choices: [...(node.choices ?? []), choice] }, choiceId: choice.id }
}

/** Without its last choice, the node leads to where this one led. */
export function deleteChoice(node: DialogNode, choiceId: string): DialogNode {
  const choices = (node.choices ?? []).filter(({ id }) => id !== choiceId)
  if (choices.length > 0) return { ...node, choices }
  return { ...without(node, 'choices'), ...targetValue('nextId', node.choices?.find(({ id }) => id === choiceId)?.nextId ?? null) }
}

export function moveChoice(node: DialogNode, choiceId: string, offset: -1 | 1): DialogNode {
  const choices = [...(node.choices ?? [])]
  const index = choices.findIndex(({ id }) => id === choiceId)
  if (index < 0 || !(index + offset in choices)) return node
  choices.splice(index + offset, 0, ...choices.splice(index, 1))
  return { ...node, choices }
}

export function changeChoice(node: DialogNode, choiceId: string, change: (choice: DialogChoice) => DialogChoice): DialogNode {
  return { ...node, choices: node.choices?.map((choice) => (choice.id === choiceId ? change(choice) : choice)) }
}

export function setNodeTarget(node: DialogNode, target: StepTarget): DialogNode {
  return { ...without(node, 'nextId'), ...targetValue('nextId', target) }
}

export function setChoiceTarget(choice: DialogChoice, field: 'nextId' | 'failureId', target: StepTarget): DialogChoice {
  return { ...without(choice, field), ...targetValue(field, target) }
}

/** Replaces what the player must have, or what the player gives. The fields of older dialogs are taken over into the list. */
export function setRequests(choice: DialogChoice, action: DialogRequest['action'], items: DialogItem[]): DialogChoice {
  const others = allRequests(choice).filter((request) => request.action !== action)
  const changed = items.map((item) => ({ ...item, action }))
  const requests = action === 'check' ? [...changed, ...others] : [...others, ...changed]
  const checkpointId = choice.requires?.checkpointId
  return {
    ...without(without(without(choice, 'requires'), 'cost'), 'requests'),
    ...(checkpointId != null && { requires: { checkpointId } }), ...(requests.length > 0 && { requests }),
  }
}

/** For a step or an answer. */
export function setRewards<T extends DialogNode | DialogChoice>(owner: T, rewards: DialogItem[]): T {
  const rest = { ...owner }
  delete rest.rewards
  return rewards.length > 0 ? { ...rest, rewards } : rest
}

export function setCheckpoint(choice: DialogChoice, checkpointId: number | null): DialogChoice {
  const requires = { ...choice.requires }
  delete requires.checkpointId
  if (checkpointId !== null) requires.checkpointId = checkpointId
  return { ...without(choice, 'requires'), ...(Object.keys(requires).length > 0 && { requires }) }
}

function targetValue(field: 'nextId' | 'failureId', target: StepTarget) {
  return target === null ? {} : { [field]: target }
}

function without<T extends object, K extends keyof T>(value: T, key: K): Omit<T, K> {
  const rest = { ...value }
  delete (rest as Partial<T>)[key]
  return rest
}
