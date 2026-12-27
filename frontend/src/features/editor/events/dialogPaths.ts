import { canFail, type Dialog } from '../model/dialog'

export type PathRow = {
  label: string
  ancestors: string[]
  kind: 'step' | 'join' | 'loop' | 'missing' | 'end'
  index: number
}

/** Expand each destination once, independent of which branches are folded in the UI. */
export function dialogPaths({ entryId, nodes }: Dialog) {
  const indices = new Map(nodes.map((node, index) => [node.id, index]))
  const seen = new Set<string>()
  const rows: PathRow[] = []

  function visit(id: string | null | undefined, label: string, ancestors: string[]) {
    const index = id == null ? -1 : indices.get(id) ?? -1
    const row = { index, label, ancestors }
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
      visit(node.nextId, 'Continue', next)
      return
    }
    for (const choice of node.choices) {
      const answer = choice.label.trim() || 'Empty answer'
      if (canFail(choice)) {
        visit(choice.nextId, answer + ' · Success', next)
        visit(choice.failureId, answer + ' · Failure', next)
      } else {
        visit(choice.nextId, answer, next)
      }
    }
  }

  visit(entryId, 'Start', [])
  const detached = rows.length
  for (const node of nodes) {
    if (!seen.has(node.id)) visit(node.id, '', [])
  }
  return { rows, detached }
}
