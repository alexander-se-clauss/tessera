import { GAMEPLAY_ITEM_OPTIONS, itemHasAmount, type ItemRef } from './gameplayItems'

export type DialogItem = ItemRef & { amount: number }
export type DialogRequest = DialogItem & { action: 'check' | 'handover' }

/** The dialog of a message event, stored as `dialog` in its properties. The order of the nodes and choices is the one of the author. */
export type Dialog = {
  entryId: string
  nodes: DialogNode[]
}

/** What is checked, taken and given, and where the dialog goes on. */
export type DialogExchange = {
  /** What the player must have. Only a handover is used up. */
  requests?: DialogRequest[] | null
  rewards?: DialogItem[] | null
  /** Where it leads if it has no checks or all of them are met. Without a value, the dialog ends. */
  nextId?: string | null
  /** All of them must be met. Nothing of it is used up. */
  requires?: DialogRequirements | null
  /** The rupees that the player pays, and must have. */
  cost?: number | null
  /** Where it leads if a check is not met. Without a value, the dialog ends. */
  failureId?: string | null
}

/**
 * A text that is followed by choices, by the next node or by the end of the dialog. Only a node without choices has an
 * exchange. With conditions, it takes place after the text. Without them, the rewards are given when the node opens.
 */
export type DialogNode = DialogExchange & {
  /** Unique in the dialog. Stays the same when the node changes. */
  id: string
  text: string
  choices?: DialogChoice[] | null
}

/** Its exchange takes place when the player confirms it. */
export type DialogChoice = DialogExchange & {
  /** Unique in its node. */
  id: string
  label: string
  /** If the answer succeeds in this phase, the story goes on to the next one when the dialog ends. An ID as in `storySource`. */
  fromPhase?: string | null
}

export type DialogRequirements = {
  /** An item of the project that the player must own. */
  itemId?: string | null
  /** The ID of a checkpoint event on any map of the project that the player must have reached. */
  checkpointId?: number | null
  minRupees?: number | null
}

/** A broken part of a dialog. Without a node, it concerns the whole dialog. */
export type DialogProblem = {
  nodeId?: string
  choiceId?: string
  /** The value that is wrong, if it is a single one. */
  field?: 'text' | 'nextId' | 'failureId' | 'rupees' | 'items'
  message: string
}

export const MAX_DIALOG_NODES = 100
export const MAX_DIALOG_CHOICES = 20
export const MAX_DIALOG_TEXT = 5000
export const MAX_DIALOG_LABEL = 200
/** The player cannot carry more. */
export const MAX_RUPEES = 9999
const MAX_ITEMS = 20
const MAX_ID = 120

/** The dialog of a message, or null if it has only a text. A broken dialog also counts as none, so nothing half-readable is played. */
export function playableDialog(properties: Record<string, unknown>): Dialog | null {
  const dialog = readableDialog(properties)
  return dialog && dialogProblems(dialog).length === 0 ? dialog : null
}

/** The dialog of a message, also with problems that the editor can repair. Null if there is none or it has another form. */
export function readableDialog({ dialog }: Record<string, unknown>): Dialog | null {
  return isDialog(dialog) ? dialog : null
}

/** What the player must have and hands over, with the single item and the rupees that older dialogs store in their own fields. */
export function allRequests({ requires, cost, requests }: DialogExchange): DialogRequest[] {
  const { itemId, minRupees } = requires ?? {}
  return [
    ...(itemId ? [{ itemType: 'equipment', itemId, amount: 1, action: 'check' as const }] : []),
    ...(minRupees ? [{ itemType: 'rupee', amount: minRupees, action: 'check' as const }] : []),
    ...(cost ? [{ itemType: 'rupee', amount: cost, action: 'handover' as const }] : []),
    ...(requests ?? []),
  ]
}

export function hasConditions(exchange: DialogExchange): boolean {
  return allRequests(exchange).length > 0 || exchange.requires?.checkpointId != null
}

/** Whether a choice can lead to its failure target. A reward can fail, too, because it has to fit completely. */
export function canFail(choice: DialogChoice): boolean {
  return hasConditions(choice) || !!choice.rewards?.length
}

/** Whether it checks something that stays with the player. A payment is none, because a trade takes and gives at once. */
export function hasChecks(exchange: DialogExchange): boolean {
  return exchange.requires?.checkpointId != null || allRequests(exchange).some(({ action }) => action === 'check')
}

/** What a node and its choices do together. Only one of both is allowed. */
export function nodeEffects({ choices, ...node }: DialogNode): { checks: boolean; rewards: boolean } {
  const exchanges: DialogExchange[] = [node, ...(choices ?? [])]
  return { checks: exchanges.some(hasChecks), rewards: exchanges.some(({ rewards }) => !!rewards?.length) }
}

/**
 * What has to be corrected before a dialog can be saved: what keeps it from being played, and effects at a place where
 * they are no longer allowed. Older dialogs can have such effects, and are still played with all of them.
 */
export function draftProblems(dialog: Dialog): DialogProblem[] {
  const problems = dialogProblems(dialog)
  for (const node of dialog.nodes) {
    const { checks, rewards } = nodeEffects(node)
    if (checks && rewards) problems.push({ nodeId: node.id, message: 'A step and its answers can check something or give a reward, but not both. Let the check lead to a last step that gives the reward.' })
    if (node.rewards?.length && node.nextId != null) problems.push({ nodeId: node.id, message: 'This step gives a reward, so the dialog has to end after it. Move the reward to the last step, or end the dialog here.' })
    for (const choice of node.choices ?? []) {
      if (choice.rewards?.length && choice.nextId != null) problems.push({ nodeId: node.id, choiceId: choice.id, message: 'An answer that gives a reward has to end the dialog. Move the reward to the last step, or end the dialog with the answer.' })
    }
  }
  return problems
}

/** Everything that keeps a dialog from being played, except for references to items and checkpoints. The server has the same rules, and the ones of `draftProblems`, in `DialogValidation`. */
export function dialogProblems({ entryId, nodes }: Dialog): DialogProblem[] {
  const problems: DialogProblem[] = []
  const nodeIds = new Set(nodes.map(({ id }) => id))
  if (nodes.length === 0) return [{ message: 'The dialog needs at least one step.' }]
  if (nodes.length > MAX_DIALOG_NODES) problems.push({ message: `A dialog can have at most ${MAX_DIALOG_NODES} steps.` })
  if (nodeIds.size < nodes.length) problems.push({ message: 'Two steps have the same ID.' })
  if (!nodeIds.has(entryId)) problems.push({ message: 'The first step does not exist.' })

  const isBrokenLink = (id: string | null | undefined) => id != null && !nodeIds.has(id)
  for (const node of nodes) {
    const add = (message: string, field?: DialogProblem['field'], choiceId?: string) => problems.push({ nodeId: node.id, choiceId, field, message })
    const choices = node.choices ?? []
    const checkExchange = ({ nextId, failureId, cost, requires, requests, rewards }: DialogExchange, choiceId?: string) => {
      const itemProblem = itemsProblem(requests) ?? itemsProblem(rewards)
      if (itemProblem) add(itemProblem, 'items', choiceId)
      if (cost && requests?.some((item) => item.itemType === 'rupee' && item.action === 'handover')) add('Use only one way to charge rupees.', 'rupees', choiceId)
      if (isBrokenLink(nextId)) add('The next step does not exist.', 'nextId', choiceId)
      if (isBrokenLink(failureId)) add('The step for a failed check does not exist.', 'failureId', choiceId)
      if (!isAmount(cost) || !isAmount(requires?.minRupees)) add(`Rupees must be a whole number from 0 to ${MAX_RUPEES}.`, 'rupees', choiceId)
    }
    if (choices.length > 0 && (node.rewards?.length || hasConditions(node))) add('Put conditions and rewards on the answers of this step.')
    checkExchange(node)
    if (!isId(node.id)) add('The ID is missing or too long.')
    if (!node.text.trim()) add('Enter a text.', 'text')
    if (node.text.length > MAX_DIALOG_TEXT) add(`The text can have at most ${MAX_DIALOG_TEXT} characters.`, 'text')
    if (choices.length > 0 && node.nextId != null) add('A step can have answers or a next step, but not both.')
    if (choices.length > MAX_DIALOG_CHOICES) add(`A step can have at most ${MAX_DIALOG_CHOICES} answers.`)
    if (new Set(choices.map(({ id }) => id)).size < choices.length) add('Two answers have the same ID.')
    for (const choice of choices) {
      const { id, label } = choice
      checkExchange(choice, id)
      if (!isId(id)) add('The ID is missing or too long.', undefined, id)
      if (!label.trim()) add('Enter the text of the answer.', 'text', id)
      if (label.length > MAX_DIALOG_LABEL) add(`The answer can have at most ${MAX_DIALOG_LABEL} characters.`, 'text', id)
    }
  }

  // A broken link would be reported a second time.
  if (problems.length === 0) {
    const leaving = nodesWithExit(nodes)
    for (const { id } of nodes) {
      if (!leaving.has(id)) problems.push({ nodeId: id, message: 'The dialog can never end from here. Add an answer or a next step that ends it, also if a check fails.' })
    }
  }
  return problems
}

/** The nodes from which the player can finish, whatever the checks answer. Otherwise the game would never go on. */
function nodesWithExit(nodes: DialogNode[]): Set<string> {
  const leaving = new Set<string>()
  const ends = (id: string | null | undefined) => id == null || leaving.has(id)
  const leaves = ({ choices, ...node }: DialogNode) => (!choices?.length
    ? ends(node.nextId) && (!hasConditions(node) || ends(node.failureId))
    : choices.some((choice) => ends(choice.nextId) && (!canFail(choice) || ends(choice.failureId))))
  let count: number
  do {
    count = leaving.size
    for (const node of nodes) if (leaves(node)) leaving.add(node.id)
  } while (leaving.size > count)
  return leaving
}

function isId(id: string) {
  return id.trim() !== '' && id.length <= MAX_ID
}

function isAmount(value: number | null | undefined) {
  return value == null || (Number.isInteger(value) && value >= 0 && value <= MAX_RUPEES)
}

/** Checks only the types, so that the rules can read any stored value. */
function isDialog(value: unknown): value is Dialog {
  return isRecord(value) && typeof value.entryId === 'string' && Array.isArray(value.nodes) && value.nodes.every(isNode)
}

function isItemList(value: unknown, request = false): boolean {
  return value == null || (Array.isArray(value) && value.every(item =>
    isRecord(item) && typeof item.itemType === 'string' && typeof item.amount === 'number'
    && (item.itemId === undefined || typeof item.itemId === 'string')
    && (request ? item.action === 'check' || item.action === 'handover' : item.action === undefined)))
}

/** Whether a dialog counts this kind. The player has every other one only once. */
export function isCounted(itemType: string): boolean {
  return itemType === 'custom' || itemHasAmount(itemType)
}

/** Whether the player can show or hand over this kind. */
export function canRequest(itemType: string): boolean {
  return itemType !== 'heart' && itemType !== 'heart_container'
}

function itemsProblem(items?: DialogItem[] | null): string | null {
  if (!items) return null
  if (items.length > MAX_ITEMS) return `A list can have at most ${MAX_ITEMS} items.`
  for (const item of items) {
    const { itemType, itemId, amount } = item
    const needsId = itemType === 'equipment' || itemType === 'custom'
    if (needsId && !itemId?.trim()) return itemType === 'custom' ? 'Enter the ID of the quest item.' : 'Choose an item.'
    const isValid = GAMEPLAY_ITEM_OPTIONS.some(({ value }) => value === itemType)
      && Number.isInteger(amount) && amount >= 1 && amount <= (isCounted(itemType) ? MAX_RUPEES : 1)
      && (!('action' in item) || canRequest(itemType))
      && (needsId ? isId(itemId!) : itemId === undefined)
    if (!isValid) return 'An item or its amount is not valid.'
  }
  return null
}

function isNode(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string' && typeof value.text === 'string' && isExchange(value)
    && (value.choices == null || (Array.isArray(value.choices) && value.choices.every(isChoice)))
}

function isChoice(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string' && typeof value.label === 'string' && isOptional(value.fromPhase, 'string') && isExchange(value)
}

function isExchange({ nextId, failureId, cost, requires, requests, rewards }: Record<string, unknown>): boolean {
  return isOptional(nextId, 'string') && isOptional(failureId, 'string') && isOptional(cost, 'number')
    && isItemList(requests, true) && isItemList(rewards)
    && (requires == null || (isRecord(requires) && isOptional(requires.itemId, 'string') && isOptional(requires.checkpointId, 'number') && isOptional(requires.minRupees, 'number')))
}

function isOptional(value: unknown, type: 'string' | 'number') {
  return value == null || typeof value === type
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
