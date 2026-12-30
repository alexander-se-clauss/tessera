import OpenIcon from '@mui/icons-material/ArrowForwardRounded'
import MapIcon from '@mui/icons-material/Map'
import { Box, Button, Typography } from '@mui/material'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { sectionLabelSx } from '../components/assetDialogStyles'
import { eventActivation, isOneTimeEvent } from '../model/eventActivation'
import type { GameMap, MapEvent } from '../model/types'
import { warpDestination } from '../model/warp'
import { InfoRow, WarpIdentity } from './WarpParts'
import { ACTIVATIONS, mapName, tileText } from './warpTexts'

type ReturnRouteInspectorProps = {
  /** From `returnWarp`. */
  route: MapEvent
  maps: GameMap[]
  /** Null while its tile is in view. */
  position: string | null
  /** Opens the bidirectional warp that the route belongs to. */
  onOpenSource: () => void
}

/** Shows the way back of a bidirectional warp. It is changed only in its source warp. */
export function ReturnRouteInspector({ route, maps, position, onOpenSource }: ReturnRouteInspectorProps) {
  const source = warpDestination(route.properties.destination)
  const activation = eventActivation(route.properties)
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <WarpIdentity name="Return route" position={position} />
      <Box>
        <Typography sx={{ ...sectionLabelSx, lineHeight: '32px' }}>Route</Typography>
        {source && <InfoRow label="Leads to" icon={<MapIcon />} value={mapName(maps, source.mapId)} detail={tileText(source)} />}
        <InfoRow label="Runs" value={ACTIVATIONS.find(({ value }) => value === activation)!.label} detail={isOneTimeEvent(route.properties) ? 'Only once' : undefined} />
      </Box>
      <Typography sx={{ fontSize: 12, lineHeight: 1.5, color: 'text.secondary' }}>
        This is the way back of the bidirectional warp "{route.name}". Change or remove it there.
      </Typography>
      <Button startIcon={<OpenIcon sx={{ fontSize: 16 }} />} onClick={onOpenSource} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start' }}>
        Open source warp
      </Button>
    </Box>
  )
}
