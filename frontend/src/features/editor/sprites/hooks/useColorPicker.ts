import { useEffect, useRef } from 'react'
import { loadImage } from './useLoadedImage'
import { samplePixelColor } from '../../model/colorRemoval'
import type { Point } from '../utils/frameGeometry'

export function useColorPicker(imageUrl: string, blockedColors: string[], onAdd: (color: string) => void) {
  const offscreenRef = useRef<HTMLCanvasElement | null>(null)

  // Keep an offscreen canvas in sync with the imageUrl for pixel sampling
  useEffect(() => {
    offscreenRef.current = null
    if (!imageUrl) return
    return loadImage(imageUrl, (img) => {
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.drawImage(img, 0, 0)
        offscreenRef.current = canvas
      }
    })
  }, [imageUrl])

  return ({ x, y }: Point) => {
    if (!offscreenRef.current) return
    const color = samplePixelColor(offscreenRef.current, x, y)
    if (color && !blockedColors.includes(color)) onAdd(color)
  }
}
