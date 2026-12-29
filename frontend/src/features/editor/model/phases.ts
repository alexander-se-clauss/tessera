import { convertTileToObject } from './mapEdits'
import { STANDARD_PHASE_NAME, type StoryPhase } from './story'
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

/** The map as the phase gets it from the ones before. */
export function resolveInheritedMap(map: GameMap, phases: StoryPhase[], phaseId: string): GameMap {
  const index = phases.findIndex(({ id }) => id === phaseId)
  return resolveMap(map, phases, index > 0 ? phases[index - 1].id : null)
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

// ── Edits in a phase ──

/**
 * Applies a change of the resolved map. What it does with placements is stored in the phase, and everything else, such as
 * tiles, is changed in all phases. Values that the change does not touch still follow the earlier phases.
 */
export function editInPhase(map: GameMap, phases: StoryPhase[], phaseId: string | null, edit: (resolved: GameMap) => GameMap): GameMap {
  if (phaseId === null) return edit(map)
  const before = resolveMap(map, phases, phaseId)
  const after = edit(before)
  if (after === before) return map
  const shared = { ...after, objects: map.objects, enemies: map.enemies, npcs: map.npcs }
  if (PLACEMENT_KINDS.every((kind) => after[kind] === before[kind])) return shared
  const inherited = resolveInheritedMap(map, phases, phaseId)
  const stored = map.phases.find((edits) => edits.phaseId === phaseId) ?? { phaseId, objects: NO_EDITS, enemies: NO_EDITS, npcs: NO_EDITS }
  const next: PhaseEdits = {
    phaseId,
    objects: editsOf(inherited.objects, before.objects, after.objects, stored.objects),
    enemies: editsOf(inherited.enemies, before.enemies, after.enemies, stored.enemies),
    npcs: editsOf(inherited.npcs, before.npcs, after.npcs, stored.npcs),
  }
  const isStored = map.phases.includes(stored)
  return { ...shared, phases: (isStored ? map.phases.map((edits) => (edits === stored ? next : edits)) : [...map.phases, next]).filter(hasEdits) }
}

function editsOf<T extends AnyPlacement>(inherited: T[], before: T[], after: T[], stored: PlacementEdits<T>): PlacementEdits<T> {
  if (after === before) return stored
  const inheritedById = new Map(inherited.map((placement) => [placement.id, placement]))
  const beforeById = new Map(before.map((placement) => [placement.id, placement]))
  const fieldsById = new Map(stored.changed.map(({ id, fields }) => [id, fields]))
  const remaining = new Set(after.map(({ id }) => id))
  return {
    added: after.filter(({ id }) => !inheritedById.has(id)),
    changed: [
      // Changes of something that is gone are a conflict. They are not dropped unnoticed.
      ...stored.changed.filter(({ id }) => !inheritedById.has(id)),
      ...after.flatMap((placement) => {
        const { id } = placement
        const base = inheritedById.get(id)
        if (!base) return []
        const fields = updateFields(fieldsById.get(id) ?? {}, base, beforeById.get(id) ?? base, placement)
        return Object.keys(fields).length > 0 ? [{ id, fields }] : []
      }),
    ],
    removed: inherited.filter(({ id }) => !remaining.has(id)).map(({ id }) => id),
  }
}

/** Adds what differs between before and after. A value that is the inherited one again is not stored anymore. */
function updateFields(stored: PlacementChange['fields'], inherited: AnyPlacement, before: AnyPlacement, after: AnyPlacement): PlacementChange['fields'] {
  const { x, y, properties, ...others } = stored
  const rest = (placement: AnyPlacement): Values => (
    Object.fromEntries(Object.entries(placement).filter(([key]) => !['id', 'x', 'y', 'properties'].includes(key)))
  )
  const propertiesOf = (placement: AnyPlacement) => ((placement as { properties?: Values }).properties ?? {})
  const isMoved = after.x !== before.x || after.y !== before.y
  const position = !isMoved ? (x === undefined ? {} : { x, y }) : after.x === inherited.x && after.y === inherited.y ? {} : { x: after.x, y: after.y }
  const nextProperties = updateValues((properties ?? {}) as Values, propertiesOf(inherited), propertiesOf(before), propertiesOf(after))
  return {
    ...updateValues(others, rest(inherited), rest(before), rest(after)),
    ...position,
    ...(Object.keys(nextProperties).length > 0 ? { properties: nextProperties } : {}),
  }
}

type Values = Record<string, unknown>

function updateValues(stored: Values, inherited: Values, before: Values, after: Values): Values {
  const next = { ...stored }
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (isSameValue(before[key], after[key])) continue
    if (isSameValue(inherited[key], after[key])) delete next[key]
    else next[key] = after[key] ?? null
  }
  return next
}

/** A missing value is the same as null. */
export function isSameValue(a: unknown, b: unknown): boolean {
  if (a == null || b == null) return a == null && b == null
  if (typeof a !== 'object' || typeof b !== 'object') return a === b
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const [first, second] = [a as Values, b as Values]
  return [...new Set([...Object.keys(first), ...Object.keys(second)])].every((key) => isSameValue(first[key], second[key]))
}

/** For a form that fills in defaults: keeps what is stored wherever the user changed nothing, so that a phase stores no defaults. */
export function withoutDefaults<T extends object>(stored: T, shown: T, edited: T): T {
  const [from, before, next] = [stored as Values, shown as Values, { ...edited } as Values]
  for (const key of Object.keys(next)) {
    if (!isSameValue(before[key], next[key])) continue
    if (key in from) next[key] = from[key]
    else delete next[key]
  }
  return next as T
}

/** Turns a tile of the shared object layer into an object of all phases. Does nothing if a phase already has an object in the cell. */
export function convertTileInAllPhases(map: GameMap, phases: StoryPhase[], object: MapObject): GameMap {
  const isTaken = [null, ...phases.map(({ id }) => id)]
    .some((phaseId) => resolveMap(map, phases, phaseId).objects.some(({ x, y }) => x === object.x && y === object.y))
  return isTaken ? map : convertTileToObject(map, object)
}

// ── What a phase does with a placement ──

export type PlacementOrigin = {
  status: 'inherited' | 'changed' | 'added'
  /** The last earlier phase that added or changed it, or null for the built-in one. */
  inheritedFrom: StoryPhase | null
  /** The changed settings of the placement. Those of `properties` have their own names. */
  fields: string[]
}

export function findOrigin(map: GameMap, phases: StoryPhase[], phaseId: string, kind: PlacementKind, id: string): PlacementOrigin {
  const editsIn = (phase: string) => map.phases.find((edits) => edits.phaseId === phase)?.[kind] as AnyEdits | undefined
  const isAdded = (phase: string) => editsIn(phase)?.added.some((placement) => placement.id === id) ?? false
  const changeIn = (phase: string) => editsIn(phase)?.changed.find((change) => change.id === id)
  const earlier = phases.slice(0, Math.max(phases.findIndex((phase) => phase.id === phaseId), 0))
  const inheritedFrom = earlier.findLast((phase) => isAdded(phase.id) || changeIn(phase.id)) ?? null
  if (isAdded(phaseId)) return { status: 'added', inheritedFrom: null, fields: [] }
  const { properties, ...fields } = changeIn(phaseId)?.fields ?? {}
  const names = [...Object.keys(fields), ...Object.keys(properties ?? {})]
  return { status: names.length > 0 ? 'changed' : 'inherited', inheritedFrom, fields: names }
}

/** The inherited placements that the phase removes. */
export function findRemoved<Kind extends PlacementKind>(map: GameMap, phases: StoryPhase[], phaseId: string, kind: Kind): GameMap[Kind] {
  const removed = map.phases.find((edits) => edits.phaseId === phaseId)?.[kind].removed ?? []
  if (removed.length === 0) return [] as unknown as GameMap[Kind]
  return (resolveInheritedMap(map, phases, phaseId)[kind] as AnyPlacement[]).filter(({ id }) => removed.includes(id)) as GameMap[Kind]
}

/** Why the change cannot be taken back, or null. */
export function findRevertConflict(map: GameMap, phases: StoryPhase[], phaseId: string, kind: PlacementKind, id: string): PhaseConflict | null {
  return findNewConflicts(map, revertPlacement(map, phaseId, kind, id), phases)[0] ?? null
}

// ── Edits that do not fit to a later phase ──

/** The conflicts that a change causes. Others were there before. */
function findNewConflicts(before: GameMap, after: GameMap, phases: StoryPhase[]): PhaseConflict[] {
  if (after.phases === before.phases && PLACEMENT_KINDS.every((kind) => after[kind] === before[kind])) return []
  const conflicts = findPhaseConflicts(after, phases)
  if (conflicts.length === 0) return conflicts
  const known = new Set(findPhaseConflicts(before, phases).map((conflict) => JSON.stringify(conflict)))
  return conflicts.filter((conflict) => !known.has(JSON.stringify(conflict)))
}

export type BlockedEdit = {
  conflicts: PhaseConflict[]
  /** The edit without the later changes of what it removes. Null if that does not help. */
  withoutLaterChanges: GameMap | null
}

/** Says why an edit cannot be saved, or null if it can. */
export function findBlockedEdit(before: GameMap, after: GameMap, phases: StoryPhase[]): BlockedEdit | null {
  const conflicts = findNewConflicts(before, after, phases)
  if (conflicts.length === 0) return null
  const missing = conflicts.filter(({ reason }) => reason === 'missing')
  const reduced = missing.reduce((map, { phaseId, kind, placementId }) => revertPlacement(map, phaseId, kind, placementId), after)
  const remaining = findNewConflicts(before, reduced, phases)
  return remaining.length > 0 ? { conflicts: remaining, withoutLaterChanges: null } : { conflicts: missing, withoutLaterChanges: reduced }
}

const KIND_NAMES: Record<PlacementKind, string> = { objects: 'object', enemies: 'enemy', npcs: 'NPC' }

export function conflictText({ phaseId, kind, cell, reason }: PhaseConflict, phases: StoryPhase[]): string {
  const phaseName = phases.find(({ id }) => id === phaseId)?.name ?? STANDARD_PHASE_NAME
  const place = cell ? ` at ${cell.x}, ${cell.y}` : ''
  if (reason === 'occupied') return `In ${phaseName}, there would be more than one ${KIND_NAMES[kind]}${place}.`
  if (reason === 'outside') return `In ${phaseName}, the ${KIND_NAMES[kind]}${place} would be outside of the map.`
  return `${phaseName} changes the ${KIND_NAMES[kind]}${place}, which would be gone.`
}

/** Names the phases whose changes would be lost. */
export function laterChangesText(conflicts: PhaseConflict[], phases: StoryPhase[]): string {
  const changedIn = new Set(conflicts.map(({ phaseId }) => phaseId))
  const names = phases.filter(({ id }) => changedIn.has(id)).map(({ name }) => name)
  const [{ kind }] = conflicts
  const count = new Set(conflicts.map(({ placementId }) => placementId)).size
  const what = count === 1 ? `This ${KIND_NAMES[kind]} is` : `${count} of them are`
  return `${what} changed later, in ${names.join(', ')}. Removing ${count === 1 ? 'it' : 'them'} here also drops those changes.`
}
