import { useEffect, useMemo, useState } from 'react'
import type { HudSettings } from '../../model/hudSettings'
import type { SpriteDefinition } from '../../model/sprite'
import type { HudIconImages } from '../../preview/engine/hudIcons'
import { hudIconImages, hudIconSpriteIds } from '../../preview/hudIconImages'
import { loadImage } from '../../preview/loadImage'
import { loadSpriteImages, type SpriteImages } from '../../preview/spriteImages'

const NO_IMAGES: SpriteImages = new Map()

/** The custom icons as the game draws them. An icon is missing until its sprite is loaded. */
export function useHudIconImages(settings: HudSettings, sprites: SpriteDefinition[]): HudIconImages {
  const [images, setImages] = useState(NO_IMAGES)
  // The sprites are only loaded again if other ones are used.
  const usedIds = hudIconSpriteIds(settings).join()

  useEffect(() => {
    let isOutdated = false
    const ids = usedIds.split(',').filter(Boolean).map(Number)
    void loadSpriteImages(ids, sprites, loadImage).then((loaded) => {
      if (!isOutdated) setImages(loaded)
    })
    return () => { isOutdated = true }
  }, [usedIds, sprites])

  return useMemo(() => hudIconImages(settings, images), [settings, images])
}
