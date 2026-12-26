import { useEffect, useMemo, useState } from 'react'
import type { ActorImages } from '../../model/actionDrawing'
import { withoutBlockedColors } from '../../model/colorRemoval'
import type { SpriteDefinition } from '../../model/sprite'
import type { SpriteAction } from '../../model/spriteActions'
import { loadImage } from './useLoadedImage'

type Source = { key: string; spriteId: number | null; url: string; blockedColors: string[] }

/** The images that the actions of a sprite need: its own and those of the held art. Null until its own is loaded. */
export function useActorImages(imageUrl: string, blockedColors: string[], actions: SpriteAction[], heldSprites: SpriteDefinition[]): ActorImages | null {
  const [loaded, setLoaded] = useState<ReadonlyMap<string, HTMLCanvasElement>>(new Map())

  const sources = useMemo(() => {
    const used = new Set(actions.flatMap(({ sequences }) => Object.values(sequences).flatMap((sequence) => (
      'steps' in sequence ? sequence.steps.map(({ held }) => held?.spriteId ?? null) : []
    ))))
    const source = (spriteId: number | null, url: string, colors: string[]): Source => ({ key: JSON.stringify([url, colors]), spriteId, url, blockedColors: colors })
    return [
      source(null, imageUrl, blockedColors),
      ...heldSprites.filter(({ id }) => used.has(Number(id))).map((sprite) => source(Number(sprite.id), sprite.imageUrl, sprite.blockedColors)),
    ]
  }, [actions, blockedColors, heldSprites, imageUrl])

  // Editing an action does not change the images, so they must not load again.
  const keys = sources.map(({ key }) => key).join('\n')
  useEffect(() => {
    if (!imageUrl) return
    const cancel = keys.split('\n').map((key) => {
      const [url, colors] = JSON.parse(key) as [string, string[]]
      return loadImage(url, (image) => {
        const canvas = withoutBlockedColors(image, colors)
        setLoaded((current) => new Map(current).set(key, canvas))
      })
    })
    return () => { for (const stop of cancel) stop() }
  }, [imageUrl, keys])

  return useMemo(() => {
    const [own, ...others] = sources
    const sprite = loaded.get(own.key)
    if (!sprite) return null
    const held = new Map(others.flatMap(({ key, spriteId }) => {
      const image = loaded.get(key)
      return image && spriteId !== null ? [[spriteId, image] as const] : []
    }))
    return { sprite, held }
  }, [loaded, sources])
}
