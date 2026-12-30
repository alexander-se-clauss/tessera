import EditIcon from '@mui/icons-material/Edit'
import MapIcon from '@mui/icons-material/Map'
import { Box, Button, MenuItem } from '@mui/material'
import { type ReactNode, useState } from 'react'
import { SettingRow, SettingSelect, SettingSwitch } from '../components/actor-settings/SettingFields'
import { useGroups } from '../components/actor-settings/useGroups'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { InspectorGroup } from '../components/InspectorGroup'
import { RESET_BEHAVIORS } from '../components/resetBehaviors'
import { type EventActivation, eventActivation, eventResetBehavior, eventTriggerIds, isOneTimeEvent } from '../model/eventActivation'
import type { GameMap, MapEvent, MapGroup, ResetBehavior, Tileset } from '../model/types'
import { returnActivation, warpDestination, type WarpDestination } from '../model/warp'
import { TriggerIdsField } from '../objects'
import { DestinationDialog } from './DestinationDialog'
import { InfoRow, WarpIdentity } from './WarpParts'
import { ACTIVATIONS, activationsFor, mapName, tileText } from './warpTexts'

type WarpEditorProps = {
  event: MapEvent
  mapGroups: MapGroup[]
  maps: GameMap[]
  tilesets: Tileset[]
  /** Null while its tile is in view. */
  position: string | null
  availableTriggerIds: string[]
  /** The settings of a warp without a destination, which can still have the interaction of an older map. */
  interaction: ReactNode
  /** Null clears the destination, and with it the return route. */
  onChangeDestination: (destination: WarpDestination | null, bidirectional: boolean) => void
  onChangeActivation: (activation: EventActivation) => void
  onChangeTriggerIds: (triggerIds: string[]) => void
  onChange: (changes: { oneTime: boolean } | { resetBehavior: ResetBehavior }) => void
}

/** Edits a warp: where it leads, and when it runs. */
export function WarpEditor({
  event, mapGroups, maps, tilesets, position, availableTriggerIds, interaction, onChangeDestination, onChangeActivation, onChangeTriggerIds, onChange,
}: WarpEditorProps) {
  const { properties } = event
  const { groups } = useGroups<'route' | 'activation' | 'interaction'>()
  const [isChoosing, setIsChoosing] = useState(false)
  const destination = warpDestination(properties.destination)
  /** Then only the coordinates tell the two ends apart. */
  const isSameMap = destination?.mapId === event.mapId
  const isBidirectional = properties.bidirectional === true
  const activation = eventActivation(properties)
  const activationText = ACTIVATIONS.find(({ value }) => value === activation)?.shortLabel

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <WarpIdentity name={event.name} position={isSameMap ? null : position} />

      <InspectorGroup title="Route" summary={destination ? mapName(maps, destination.mapId) : 'Not set'} {...groups('route')}>
        <InfoRow label="From" icon={<MapIcon />} value={mapName(maps, event.mapId)} detail={isSameMap ? tileText(event) : undefined} />
        {destination
          ? <InfoRow label="To" icon={<MapIcon />} value={mapName(maps, destination.mapId)} detail={tileText(destination)} />
          : <InfoRow label="To" value="Not set" detail="Choose where the player arrives." />}
        {destination && (
          <InfoRow
            label="Direction"
            value={isBidirectional ? 'Both ways' : 'One way'}
            detail={!isBidirectional ? undefined : returnActivation(properties) === 'on_enter'
              ? 'Returns by entering the arrival tile.' : 'Returns with the action key at the arrival tile.'}
          />
        )}
        <Button startIcon={<EditIcon sx={{ fontSize: 16 }} />} onClick={() => setIsChoosing(true)} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start', mt: 0.5 }}>
          Edit destination
        </Button>
      </InspectorGroup>

      {destination ? (
        <InspectorGroup title="Activation" summary={activationText} {...groups('activation')}>
          <SettingRow label="Runs">
            <SettingSelect label="Runs" value={activation} renderValue={() => activationText} onChange={(value) => onChangeActivation(value as EventActivation)}>
              {activationsFor('warp').map(({ value, label }) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
            </SettingSelect>
          </SettingRow>
          {activation === 'on_trigger' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, py: 1 }}>
              <TriggerIdsField triggerIds={eventTriggerIds(properties)} availableTriggerIds={availableTriggerIds} onChange={onChangeTriggerIds} />
            </Box>
          )}
          <SettingSwitch label="Only once" checked={isOneTimeEvent(properties)} onChange={(oneTime) => onChange({ oneTime })} />
          {isOneTimeEvent(properties) && (
            <SettingRow label="Resets">
              <SettingSelect label="Reset behavior" value={eventResetBehavior(properties)} onChange={(value) => onChange({ resetBehavior: value as ResetBehavior })}>
                {RESET_BEHAVIORS.map(({ value, label }) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
              </SettingSelect>
            </SettingRow>
          )}
        </InspectorGroup>
      ) : (
        <InspectorGroup title="Interaction" {...groups('interaction')}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, pt: 1 }}>{interaction}</Box>
        </InspectorGroup>
      )}

      {isChoosing && (
        <DestinationDialog
          sourceId={event.mapId} mapGroups={mapGroups} maps={maps} tilesets={tilesets}
          destination={destination} bidirectional={isBidirectional}
          onSave={onChangeDestination} onClose={() => setIsChoosing(false)}
        />
      )}
    </Box>
  )
}
