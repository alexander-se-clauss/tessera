import { FACINGS, type Facing } from '../../model/spriteActions'
import type { SpriteState } from '../types/sprite'
import { oppositeSide } from './actionDraft'

export type StateGroup = {
  name: string
  members: SpriteState[]
  directions: Partial<Record<Facing, SpriteState>>
}

/** Group only the preset suffix convention. A plain idle remains the fallback. */
export function stateGroups(states: SpriteState[]) {
  const groups: StateGroup[] = []
  const families = new Map<string, StateGroup>()
  for (const state of states) {
    const side = FACINGS.find(side => state.name.endsWith('_' + side))
    const name = side && state.name.slice(0, -side.length - 1)
    if (!side || !name) {
      groups.push({ name: state.name, members: [state], directions: {} })
      continue
    }
    let group = families.get(name)
    if (!group || group.directions[side]) {
      group = { name, members: [], directions: {} }
      families.set(name, group)
      groups.push(group)
    }
    group.members.push(state)
    group.directions[side] = state
  }
  return groups
}

/** The other side, if the state of the direction can mirror it. The same rule as `linkableSide` of an action. */
export function linkableState({ directions }: StateGroup, facing: Facing): SpriteState | null {
  const side = oppositeSide(facing)
  const source = side && directions[side]
  return source && source.frames.length > 0 && directions[facing]?.mirrorOf === undefined ? source : null
}
