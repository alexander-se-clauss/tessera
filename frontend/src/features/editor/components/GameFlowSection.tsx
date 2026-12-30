import { useMemo } from 'react'
import { Box, Button, ButtonBase, Typography } from '@mui/material'
import ErrorIcon from '@mui/icons-material/ErrorRounded'
import WarningIcon from '@mui/icons-material/WarningAmberRounded'
import { useEventsOfMaps } from '../hooks/useEventsOfMaps'
import { resolveObjectTypes } from '../model/objectSolidity'
import type { StoryPhase } from '../model/story'
import type { EnemyType, EntryPoint, GameMap, MapEvent, ObjectType, Tileset } from '../model/types'
import type { PlayerBoxes } from '../model/walkingArea'
import { buildTileHitboxMap } from '../preview/collisionMetadata'
import { findFlowProblems, type FlowProblem } from '../preview/gameFlow'
import { dialogSecondaryButtonSx } from './dialogButtonStyles'
import { InspectorAccordion } from './InspectorAccordion'

export type GameFlowChecks = {
  areMapsLoaded: boolean
  /** Null without a player configuration. */
  playerBoxes: PlayerBoxes | null
  /** The open map with its unsaved changes, in the built-in phase, because the game starts there. */
  activeMap: GameMap | null
  /** Opens the place of a problem. */
  onShow: (place: NonNullable<FlowProblem['place']>) => void
}

type GameFlowSectionProps = GameFlowChecks & {
  maps: GameMap[]
  activeEvents: MapEvent[]
  tilesets: Tileset[]
  objectTypes: ObjectType[]
  enemyTypes: EnemyType[]
  gameStart: EntryPoint | null
  storyPhases: StoryPhase[]
}

const noteSx = { fontSize: 12, color: '#667383' }

/** Lists what is broken on the way through the game, on all maps of the project. */
export function GameFlowSection({ areMapsLoaded, playerBoxes, onShow, maps, activeMap, activeEvents, tilesets, objectTypes, enemyTypes, gameStart, storyPhases }: GameFlowSectionProps) {
  const { events, hasFailed, retry } = useEventsOfMaps(maps.map(({ id }) => id).sort((a, b) => a - b))
  const tileHitboxes = useMemo(() => buildTileHitboxMap(tilesets), [tilesets])
  const resolvedTypes = useMemo(() => resolveObjectTypes(objectTypes, tilesets), [objectTypes, tilesets])
  const problems = useMemo(() => (areMapsLoaded ? findFlowProblems({
    maps: maps.map((map) => (map.id === activeMap?.id ? activeMap : map)).sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id),
    events: activeMap && events.has(activeMap.id) ? new Map(events).set(activeMap.id, activeEvents) : events,
    tilesets, tileHitboxes, objectTypes: resolvedTypes, enemyTypes, gameStart, storyPhases, playerBoxes,
  }) : []), [activeEvents, activeMap, areMapsLoaded, enemyTypes, events, gameStart, maps, playerBoxes, resolvedTypes, storyPhases, tileHitboxes, tilesets])
  const isChecking = !areMapsLoaded || (!hasFailed && events.size < maps.length)
  const blockers = problems.filter(({ severity }) => severity === 'blocker')
  const warnings = problems.filter(({ severity }) => severity === 'warning')
  const needsAttention = hasFailed || problems.length > 0
  const summary = problems.length > 0 ? String(problems.length) : hasFailed ? 'Not checked' : isChecking ? 'Checking…' : 'None'
  const summaryColor = blockers.length > 0 || hasFailed ? 'error.main' : warnings.length > 0 ? 'warning.main' : 'text.secondary'

  return (
    <InspectorAccordion
      // Opens with the first problem and closes with the last one. In between, the user decides.
      key={String(needsAttention)}
      label="Problems"
      defaultExpanded={needsAttention}
      endIcon={<Typography component="span" sx={{ fontSize: 11, color: summaryColor }}>{summary}</Typography>}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <ProblemList label="Prevents Play" problems={blockers} onShow={onShow} />
        <ProblemList label="Warnings" problems={warnings} onShow={onShow} />
        {hasFailed ? (
          <Box role="alert">
            <Typography sx={{ ...noteSx, color: 'error.main', mb: 1 }}>The events of some maps could not be loaded.</Typography>
            <Button size="small" onClick={retry} sx={dialogSecondaryButtonSx}>Try again</Button>
          </Box>
        ) : isChecking ? <Typography sx={noteSx}>Checking all maps…</Typography>
          : problems.length === 0 ? <Typography sx={noteSx}>No problems found.</Typography> : null}
      </Box>
    </InspectorAccordion>
  )
}

function ProblemList({ label, problems, onShow }: { label: string; problems: FlowProblem[]; onShow: GameFlowChecks['onShow'] }) {
  if (problems.length === 0) return null
  return (
    <Box role="group" aria-label={label} sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      <Typography sx={{ fontSize: 11, color: '#8f9baa' }}>{label}</Typography>
      {problems.map(({ key, severity, title, text, place }) => {
        const Icon = severity === 'blocker' ? ErrorIcon : WarningIcon
        return (
          <ButtonBase
            key={key}
            disabled={!place}
            onClick={() => { if (place) onShow(place) }}
            sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-start', gap: 0.75, px: 1, py: 0.75, borderRadius: '6px', textAlign: 'left', '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(255,255,255,0.045)' } }}
          >
            <Icon sx={{ fontSize: 14, mt: '1px', flexShrink: 0, color: severity === 'blocker' ? 'error.main' : 'warning.main' }} />
            <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <Typography component="span" sx={{ display: 'block', fontSize: 12, color: '#d6dee8' }}>{title}</Typography>
              <Typography component="span" sx={{ display: 'block', fontSize: 11, color: '#8f9baa' }}>{text}</Typography>
            </Box>
          </ButtonBase>
        )
      })}
    </Box>
  )
}
