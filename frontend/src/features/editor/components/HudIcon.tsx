import { useContext } from 'react'
import type { HudIconName } from '../model/hudSettings'
import { drawHudIcon, HUD_ICONS } from '../preview/engine/hudIcons'
import { drawPixelArt, type PixelArt } from '../preview/engine/pixelArt'
import { HudArtContext } from './hudArt'
import { PixelCanvas } from './player-menu/PixelCanvas'

/** Only whole multiples, so that all pixels have the same size. */
function scaledSize(width: number, height: number, size: number) {
  const scale = Math.max(1, Math.floor(size / Math.max(width, height)))
  return { width: width * scale, height: height * scale }
}

/** An icon of the HUD, as the game draws it for this project. */
export function HudIcon({ name, size }: { name: HudIconName; size: number }) {
  const images = useContext(HudArtContext)
  const { width, height } = HUD_ICONS[name]
  return <PixelCanvas width={width} height={height} draw={(ctx) => drawHudIcon(ctx, name, 0, 0, images)} sx={scaledSize(width, height, size)} />
}

/** Built-in art of the game that a project cannot change. */
export function PixelArtIcon({ art, size }: { art: PixelArt; size: number }) {
  const width = art[0].length
  return <PixelCanvas width={width} height={art.length} draw={(ctx) => drawPixelArt(ctx, art, 0, 0)} sx={scaledSize(width, art.length, size)} />
}
