import LayersIcon from '@mui/icons-material/Layers'
import MapIcon from '@mui/icons-material/Map'
import PublicIcon from '@mui/icons-material/Public'
import { editorTokens as tok } from '../../../app/theme'
import type { MapGroupType } from '../model/types'

type GroupTypeIconProps = {
  type: MapGroupType
  /** Size in pixels. */
  size: number
}

export function GroupTypeIcon({ type, size }: GroupTypeIconProps) {
  const Icon = type === 'world' ? PublicIcon : type === 'dungeon' ? LayersIcon : MapIcon
  return <Icon sx={{ fontSize: size, color: type === 'world' ? tok.text.accent : tok.text.muted, flexShrink: 0 }} />
}
