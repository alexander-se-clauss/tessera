import { tileSection } from '../model/tilePixels'
import { compareSlots, positionOfTile, slotKey, tileOfSlot } from '../model/tileSlots'
import type { ObjectStateDef, Tileset } from '../model/types'
import { TileCanvas } from './TileCanvas'

type TilePictureProps = {
  tileset: Tileset | undefined
  tileIndex: number | undefined
  size: number
  /** Leave it out if the name is next to the picture. */
  label?: string
}

const fillSx = { width: '100%', height: '100%', display: 'block' }

/** One tile of a tileset, or null if it does not exist. */
export function TilePicture({ tileset, tileIndex, size, label }: TilePictureProps) {
  if (!tileset || tileIndex === undefined) return null
  const { col, row } = positionOfTile(tileIndex, tileset.columns)
  if (!tileset.tileMap?.[slotKey(col, row)]) return null
  return <TileCanvas imageUrl={tileset.imageUrl} section={tileSection(tileset, col, row)} size={size} label={label} sx={fillSx} />
}

/** The first tile of a tileset, to recognize it. */
export function TilesetPicture({ tileset, size = 24 }: { tileset: Tileset; size?: number }) {
  const [firstSlot] = Object.keys(tileset.tileMap ?? {}).sort(compareSlots)
  const tileIndex = firstSlot === undefined ? undefined : tileOfSlot(firstSlot, tileset.columns)
  return <TilePicture tileset={tileset} tileIndex={tileIndex} size={size} />
}

/** What an object looks like in a state. Nothing if it is absent then. A tile has no empty border, so it is smaller than other pictures in a field. */
export function StatePicture({ state, tileset, size = 20 }: { state: ObjectStateDef | undefined; tileset: Tileset | undefined; size?: number }) {
  return state && !state.absent ? <TilePicture tileset={tileset} tileIndex={state.sprite.tileIndex} size={size} /> : null
}
