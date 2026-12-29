import type { StoryPhase } from './story'
import type { GameMap, MapObject, PlacedEnemy, PlacedNpc, SelectedCell } from './types'

/**
 * A change of an inherited placement. Missing fields still follow the earlier phases. `x` and `y` are always changed together.
 * The keys of `properties` are changed one by one, and null removes one.
 */
export type PlacementChange = { id: string; fields: Record<string, unknown> }

export type PlacementEdits<T> = {
  /** With IDs that no other placement of the kind has in any phase. */
  added: T[]
  changed: PlacementChange[]
  removed: string[]
}

type PlacementsByKind = { objects: MapObject; enemies: PlacedEnemy; npcs: PlacedNpc }
export type PlacementKind = keyof PlacementsByKind
export const PLACEMENT_KINDS: PlacementKind[] = ['objects', 'enemies', 'npcs']

/** What a named phase changes on a map. A phase without an entry is the same as the one before. */
export type PhaseEdits = { phaseId: string } & { [Kind in PlacementKind]: PlacementEdits<PlacementsByKind[Kind]> }

type AnyPlacement = SelectedCell & { id: string }
type AnyEdits = PlacementEdits<AnyPlacement>

/** A change that cannot be saved, because it no longer fits to the earlier phases. */
export type PhaseConflict = {
  phaseId: string
  kind: PlacementKind
  placementId: string
  /** Null if a change of something that is gone does not say where it was. */
  cell: SelectedCell | null
  /** Changes something that is gone, shares a cell with another placement, or is outside of the map. */
  reason: 'missing' | 'occupied' | 'outside'
}

export const NO_EDITS: PlacementEdits<never> = { added: [], changed: [], removed: [] }

function changePlacement<T extends AnyPlacement>(placement: T, fields: PlacementChange['fields']): T {
  const { properties, ...others } = fields
  const changed = { ...placement, ...others }
  if (!properties) return changed
  const merged: Record<string, unknown> = { ...(placement as { properties?: Record<string, unknown> }).properties, ...properties }
  for (const key of Object.keys(merged)) if ((properties as Record<string, unknown>)[key] === null) delete merged[key]
  return { ...changed, properties: merged }
}

/** Changed placements keep their place in the list, and added ones come last. */
function applyEdits<T extends AnyPlacement>(inherited: T[], { added, changed, removed }: PlacementEdits<T>): T[] {
  if (added.length + changed.length + removed.length === 0) return inherited
  const changes = new Map(changed.map(({ id, fields }) => [id, fields]))
  return [
    ...inherited.filter(({ id }) => !removed.includes(id)).map((placement) => {
      const fields = changes.get(placement.id)
      return fields ? changePlacement(placement, fields) : placement
    }),
    ...added,
  ]
}

function applyPhase(map: GameMap, edits: PhaseEdits): GameMap {
  return {
    ...map,
    objects: applyEdits(map.objects, edits.objects),
    enemies: applyEdits(map.enemies, edits.enemies),
    npcs: applyEdits(map.npcs, edits.npcs),
  }
}

/** The entries of the map in the order of the story, up to and including the phase. */
function editsUpTo(map: GameMap, phases: StoryPhase[], phaseId: string): PhaseEdits[] {
  const end = phases.findIndex(({ id }) => id === phaseId)
  return phases.slice(0, end + 1).flatMap(({ id }) => map.phases.filter((edits) => edits.phaseId === id))
}

/**
 * The map as it is in a phase, or in the built-in one for null. `MapPlacements` in the backend has the same rules.
 * The result still has the edits of all phases, so do not save its placements. Returns the same map if no phase changes it.
 */
export function resolveMap(map: GameMap, phases: StoryPhase[], phaseId: string | null): GameMap {
  return phaseId === null ? map : editsUpTo(map, phases, phaseId).reduce(applyPhase, map)
}

/** Takes back what the phase does with one placement, so that the inherited one is shown again. Returns the same map if that is nothing. */
export function revertPlacement(map: GameMap, phaseId: string, kind: PlacementKind, id: string): GameMap {
  const edits = map.phases.find((phase) => phase.phaseId === phaseId)?.[kind] as AnyEdits | undefined
  if (!edits) return map
  const isOther = (placement: { id: string }) => placement.id !== id
  const next: AnyEdits = { added: edits.added.filter(isOther), changed: edits.changed.filter(isOther), removed: edits.removed.filter((removed) => removed !== id) }
  if (countEdits(next) === countEdits(edits)) return map
  return { ...map, phases: map.phases.map((phase) => (phase.phaseId === phaseId ? { ...phase, [kind]: next } : phase)).filter(hasEdits) }
}

const countEdits = ({ added, changed, removed }: PlacementEdits<unknown>) => added.length + changed.length + removed.length

export const hasEdits = (phase: PhaseEdits) => PLACEMENT_KINDS.some((kind) => countEdits(phase[kind]) > 0)

/** Everything for which the server would reject the map, see `PhaseValidation`. */
export function findPhaseConflicts(map: GameMap, phases: StoryPhase[]): PhaseConflict[] {
  const conflicts: PhaseConflict[] = []
  let current = map
  for (const { id: phaseId } of phases) {
    const edits = map.phases.find((phase) => phase.phaseId === phaseId)
    if (!edits) continue
    const next = applyPhase(current, edits)
    for (const kind of PLACEMENT_KINDS) {
      conflicts.push(...conflictsOf(map, current[kind], next[kind], edits[kind]).map((conflict) => ({ phaseId, kind, ...conflict })))
    }
    current = next
  }
  return conflicts
}

function conflictsOf(map: GameMap, before: AnyPlacement[], after: AnyPlacement[], edits: AnyEdits): Array<Omit<PhaseConflict, 'phaseId' | 'kind'>> {
  const earlier = new Map(before.map((placement) => [placement.id, placement]))
  const missing = edits.changed.filter(({ id }) => !earlier.has(id)).map(({ id, fields: { x, y } }) => (
    { placementId: id, cell: typeof x === 'number' && typeof y === 'number' ? { x, y } : null, reason: 'missing' as const }
  ))
  const touched = new Set([...edits.added, ...edits.changed].map(({ id }) => id))
  const shareCell = (a: SelectedCell, b: SelectedCell) => a.x === b.x && a.y === b.y
  /** Older maps can have more than one in a cell. The phases inherit that. */
  const wasShared = (a: AnyPlacement, b: AnyPlacement) => {
    const [first, second] = [earlier.get(a.id), earlier.get(b.id)]
    return first !== undefined && second !== undefined && shareCell(first, second)
  }
  const misplaced = after.flatMap((placement) => {
    const { id, x, y } = placement
    const reason = x < 0 || y < 0 || x >= map.width || y >= map.height ? 'outside' as const
      : touched.has(id) && after.some((other) => other.id !== id && shareCell(other, placement) && !wasShared(other, placement)) ? 'occupied' as const
      : null
    return reason ? [{ placementId: id, cell: { x, y }, reason }] : []
  })
  return [...missing, ...misplaced]
}
