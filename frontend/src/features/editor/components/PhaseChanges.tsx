import { Box, Button, Tooltip, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { findOrigin, findRemoved, findRevertConflict, type PhaseConflict, type PlacementKind } from '../model/phases'
import { STANDARD_PHASE_NAME, type StoryPhase } from '../model/story'
import type { GameMap, MapObject, PlacedEnemy, PlacedNpc } from '../model/types'
import { InspectorAccordion } from './InspectorAccordion'
import { miniActionSx } from './miniActionSx'

/** The named phase in which the map is edited. */
export type PhaseEditing = {
  phase: StoryPhase
  /** All named phases of the story. */
  phases: StoryPhase[]
  /** The draft with the edits of all phases. */
  map: GameMap
  onRevert: (kind: PlacementKind, id: string) => void
}

type PhaseChangesProps = PhaseEditing & {
  kind: PlacementKind
  selected: MapObject | PlacedEnemy | PlacedNpc | null
  nameOf: (placement: MapObject | PlacedEnemy | PlacedNpc) => string
}

const KIND_NAMES: Record<PlacementKind, string> = { objects: 'object', enemies: 'enemy', npcs: 'NPC' }

const FIELD_NAMES: Record<string, string> = {
  x: 'Position', y: 'Position', facing: 'Direction', spriteId: 'Sprite', messageId: 'Message', enemyTypeId: 'Type', triggerId: 'Trigger',
  isBoss: 'Boss', currentState: 'State', initialStateId: 'State', solidOverride: 'Collision', emitter: 'Sent trigger', listener: 'Received trigger',
  transitionRule: 'Transitions', transitionRules: 'Transitions', resetBehavior: 'Reset', dialogue: 'Text',
}

/** "pushDirections" becomes "Push directions". */
const fieldName = (field: string) => FIELD_NAMES[field] ?? field.charAt(0).toUpperCase() + field.slice(1).replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)

const textSx = { fontSize: 12, lineHeight: 1.5, color: 'text.secondary', overflowWrap: 'anywhere' }

/** Shows what the phase does with the selected placement, and what it removes. Both can be taken back. */
export function PhaseChanges({ phase, phases, map, kind, selected, nameOf, onRevert }: PhaseChangesProps) {
  const removed = findRemoved(map, phases, phase.id, kind)
  if (!selected && removed.length === 0) return null

  const revertButton = (id: string, text: string, label?: string) => {
    const conflict = findRevertConflict(map, phases, phase.id, kind, id)
    const reason = conflict && conflictText(conflict, phases)
    return (
      <Tooltip title={reason ?? ''} describeChild>
        <Box component="span" sx={{ flexShrink: 0 }}>
          <Button aria-label={label} disabled={reason !== null} onClick={() => onRevert(kind, id)} sx={miniActionSx}>{text}</Button>
        </Box>
      </Tooltip>
    )
  }

  return (
    <InspectorAccordion label="Story phase" defaultExpanded>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {selected && <SelectedPlacement phase={phase} origin={findOrigin(map, phases, phase.id, kind, selected.id)} revertButton={revertButton(selected.id, 'Revert changes')} />}
        {removed.length > 0 && (
          <Box role="group" aria-label={`Removed in ${phase.name}`} sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            <Typography sx={textSx}>Removed in {phase.name}</Typography>
            {removed.map((placement) => {
              const place = `${nameOf(placement)} at ${placement.x}, ${placement.y}`
              return (
                <Box key={placement.id} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography noWrap sx={{ flex: 1, minWidth: 0, fontSize: 13 }}>{place}</Typography>
                  {revertButton(placement.id, 'Restore', `Restore ${place}`)}
                </Box>
              )
            })}
          </Box>
        )}
      </Box>
    </InspectorAccordion>
  )
}

function SelectedPlacement({ phase, origin, revertButton }: { phase: StoryPhase; origin: ReturnType<typeof findOrigin>; revertButton: ReactNode }) {
  if (origin.status === 'added') return <Typography sx={textSx}>Added in {phase.name}. Earlier phases do not have it.</Typography>
  const source = origin.inheritedFrom?.name ?? STANDARD_PHASE_NAME
  if (origin.status === 'inherited') return <Typography sx={textSx}>Inherited from {source}. Changes apply from {phase.name} on.</Typography>
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}>
      <Typography sx={textSx}>
        Changed in {phase.name}: {[...new Set(origin.fields.map(fieldName))].join(', ')}. Everything else is inherited from {source}.
      </Typography>
      {revertButton}
    </Box>
  )
}

function conflictText({ phaseId, kind, cell, reason }: PhaseConflict, phases: StoryPhase[]): string {
  const phaseName = phases.find(({ id }) => id === phaseId)?.name ?? STANDARD_PHASE_NAME
  const place = cell ? ` at ${cell.x}, ${cell.y}` : ''
  if (reason === 'occupied') return `In ${phaseName}, another ${KIND_NAMES[kind]} is in the cell${place}. Move it first.`
  if (reason === 'outside') return `In ${phaseName}, the ${KIND_NAMES[kind]}${place} would be outside of the map.`
  return `${phaseName} changes the ${KIND_NAMES[kind]}${place}, which would be gone.`
}
