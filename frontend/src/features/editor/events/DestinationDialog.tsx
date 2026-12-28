import MapIcon from '@mui/icons-material/Map'
import { Box, Button, MenuItem, Typography } from '@mui/material'
import { type ReactNode, useState } from 'react'
import { hintSx, panelSx } from '../components/actor-settings/panelStyles'
import { SettingRow, SettingSelect, SettingSwitch } from '../components/actor-settings/SettingFields'
import { AppDialog } from '../components/AppDialog'
import { sectionLabelSx } from '../components/assetDialogStyles'
import { dialogCancelButtonSx, dialogPrimaryButtonSx, dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { GroupTypeIcon } from '../components/GroupTypeIcon'
import { IconLabel } from '../components/IconLabel'
import type { GameMap, MapGroup, SelectedCell, Tileset } from '../model/types'
import type { WarpDestination } from '../model/warp'
import { ArrivalTilePicker } from './ArrivalTilePicker'
import { tileText } from './warpTexts'

type DestinationDialogProps = {
  sourceId: number
  mapGroups: MapGroup[]
  maps: GameMap[]
  tilesets: Tileset[]
  destination: WarpDestination | null
  bidirectional: boolean
  /** Null clears the destination. */
  onSave: (destination: WarpDestination | null, bidirectional: boolean) => void
  onClose: () => void
}

const UNGROUPED = 'ungrouped'

/** Chooses the map, the arrival tile and the direction of a warp. */
export function DestinationDialog({ sourceId, mapGroups, maps, tilesets, destination, bidirectional, onSave, onClose }: DestinationDialogProps) {
  const [mapId, setMapId] = useState(maps.find(({ id }) => id === destination?.mapId)?.id ?? sourceId)
  const [target, setTarget] = useState(destination?.mapId === mapId ? destination : null)
  const [isClearing, setIsClearing] = useState(false)
  const [returns, setReturns] = useState(bidirectional)
  const map = maps.find(({ id }) => id === mapId)
  const groupId = map?.mapGroupId ?? null
  const groupIds = [...new Set(maps.map(({ mapGroupId }) => mapGroupId))]

  const selectMap = (id: number) => {
    setMapId(id)
    setTarget(null)
    setIsClearing(false)
  }
  const selectGroup = (value: string) => {
    const id = value === UNGROUPED ? null : Number(value)
    const first = maps.find(({ mapGroupId }) => mapGroupId === id)
    if (first) selectMap(first.id)
  }
  const selectTile = (cell: SelectedCell) => {
    setTarget({ mapId, ...cell })
    setIsClearing(false)
  }
  const save = () => {
    onSave(target, returns)
    onClose()
  }

  return (
    <AppDialog
      open
      onClose={onClose}
      title="Edit destination"
      maxWidth={false}
      paperSx={{ width: 'min(1200px, calc(100vw - 48px))', maxWidth: 'none', height: 'min(720px, 90vh)', maxHeight: '90vh' }}
      contentSx={{ p: '0 !important', overflow: 'hidden' }}
      actions={
        <>
          <Button disabled={isClearing || (!destination && !target)} onClick={() => { setTarget(null); setIsClearing(true) }} sx={dialogSecondaryButtonSx}>
            Clear destination
          </Button>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button onClick={onClose} sx={dialogCancelButtonSx}>Cancel</Button>
            <Button variant="contained" disabled={!isClearing && (!target || !map)} onClick={save} sx={dialogPrimaryButtonSx}>Save destination</Button>
          </Box>
        </>
      }
    >
      <Box
        sx={{
          display: 'grid', gap: 2, flex: 1, minHeight: 0, px: { xs: 2, sm: 3 }, pt: 1.5, pb: 1, overflowY: { xs: 'auto', md: 'hidden' },
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'clamp(264px, 26vw, 312px) minmax(0, 1fr)' },
          gridTemplateRows: { xs: 'max-content minmax(320px, 1fr)', md: 'minmax(0, 1fr)' },
        }}
      >
        <Box sx={{ ...panelSx, gap: 3 }}>
          <Step title="Map">
            <SettingRow label="Group">
              <SettingSelect label="Map group" value={groupId ?? UNGROUPED} onChange={selectGroup}>
                {groupIds.map((id) => (
                  <MenuItem key={id ?? UNGROUPED} value={id ?? UNGROUPED}>
                    <GroupLabel id={id} group={mapGroups.find((group) => group.id === id)} />
                  </MenuItem>
                ))}
              </SettingSelect>
            </SettingRow>
            <SettingRow label="Map">
              <SettingSelect label="Destination map" value={map?.id ?? ''} onChange={(value) => selectMap(Number(value))}>
                {maps.filter(({ mapGroupId }) => mapGroupId === groupId).map(({ id, name }) => <MenuItem key={id} value={id}><IconLabel icon={<MapIcon />}>{name} (#{id})</IconLabel></MenuItem>)}
              </SettingSelect>
            </SettingRow>
          </Step>
          <Step title="Arrival tile">
            <Typography role="status" sx={target ? { fontSize: 14, lineHeight: 1.5 } : hintSx}>
              {isClearing ? 'Destination will be cleared.' : target ? `Arrival: ${tileText(target)}` : 'Choose an arrival tile on the map.'}
            </Typography>
          </Step>
          <Step title="Direction">
            <SettingSwitch label="Bidirectional" checked={returns && !isClearing} disabled={isClearing} onChange={setReturns} />
            <Typography sx={hintSx}>The player can also return from the arrival tile.</Typography>
          </Step>
        </Box>
        {map && <ArrivalTilePicker key={map.id} map={map} tilesets={tilesets} selected={target} onSelect={selectTile} />}
      </Box>
    </AppDialog>
  )
}

function GroupLabel({ id, group }: { id: number | null; group: MapGroup | undefined }) {
  return <IconLabel icon={group && <GroupTypeIcon type={group.type} size={20} />}>{id === null ? 'Ungrouped' : group?.name ?? `Group #${id}`}</IconLabel>
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box role="group" aria-label={title} sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flexShrink: 0 }}>
      <Typography sx={{ ...sectionLabelSx, lineHeight: '24px' }}>{title}</Typography>
      {children}
    </Box>
  )
}
