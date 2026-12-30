import { canFail, type Dialog, type DialogChoice, type DialogExchange, type DialogItem, type DialogNode, hasConditions } from '../model/dialog'

export type PathRow = {
  /** The way that leads here. The same step can have several rows. */
  key: string
  label: string
  ancestors: string[]
  kind: 'step' | 'join' | 'loop' | 'missing' | 'end'
  index: number
  /** The answer whose conditions have to be met on the way there. The ones of a step belong to the step itself. */
  conditions: DialogExchange | null
  /** What the player receives on the way there. */
  rewards: DialogItem[]
}

/** Expand each destination once, independent of which branches are folded in the UI. */
export function dialogPaths({ entryId, nodes }: Dialog) {
  const indices = new Map(nodes.map((node, index) => [node.id, index]))
  const seen = new Set<string>()
  const rows: PathRow[] = []

  function visit(key: string, id: string | null | undefined, label: string, ancestors: string[], rewards: DialogItem[] = [], conditions: DialogExchange | null = null) {
    const index = id == null ? -1 : indices.get(id) ?? -1
    const row = { key, index, label, ancestors, rewards, conditions }
    if (id == null || index < 0) {
      rows.push({ ...row, kind: id == null ? 'end' : 'missing' })
      return
    }
    if (seen.has(id)) {
      rows.push({ ...row, kind: ancestors.includes(id) ? 'loop' : 'join' })
      return
    }

    rows.push({ ...row, kind: 'step' })
    seen.add(id)
    const next = [...ancestors, id]
    const node = nodes[index]
    if (!node.choices?.length) {
      leave(id, node, 'Continue', next, hasConditions(node))
      return
    }
    for (const choice of node.choices) leave(`${id}/${choice.id}`, choice, choice.label.trim() || 'Empty answer', next, canFail(choice))
  }

  /** The rewards of a step without conditions belong to the step itself. */
  function leave(key: string, from: DialogNode | DialogChoice, label: string, ancestors: string[], isChecked: boolean) {
    if (!isChecked) return visit(`${key}/next`, from.nextId, label, ancestors)
    visit(`${key}/next`, from.nextId, label + ' · Success', ancestors, from.rewards ?? [], 'label' in from && hasConditions(from) ? from : null)
    visit(`${key}/failure`, from.failureId, label + ' · Failure', ancestors)
  }

  visit('start', entryId, 'Start', [])
  const detached = rows.length
  for (const node of nodes) {
    if (!seen.has(node.id)) visit(`unreachable/${node.id}`, node.id, '', [])
  }
  return { rows, detached }
}
