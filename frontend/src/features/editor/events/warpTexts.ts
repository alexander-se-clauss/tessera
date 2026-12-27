import type { EventActivation } from '../model/eventActivation'
import type { GameMap } from '../model/types'

export const ACTIVATIONS: ReadonlyArray<{ value: EventActivation; label: string; shortLabel: string }> = [
  { value: 'on_interact', label: 'With the action key', shortLabel: 'Action key' },
  { value: 'on_enter', label: 'When the player enters the tile', shortLabel: 'On entering' },
  { value: 'on_trigger', label: 'When it receives a trigger', shortLabel: 'On trigger' },
]

export const tileText = ({ x, y }: { x: number; y: number }) => `col ${x}, row ${y}`

export const mapName = (maps: GameMap[], mapId: number) => maps.find(({ id }) => id === mapId)?.name ?? 'Missing map'
