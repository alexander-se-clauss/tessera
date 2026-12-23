import { useEffect, useState } from 'react'

/** Loads an image. The returned function cancels it, so that an outdated image is never used. */
export function loadImage(url: string, onLoad: (image: HTMLImageElement) => void) {
  const image = new Image()
  image.onload = () => onLoad(image)
  image.src = url
  return () => { image.onload = null }
}

/** The image of this URL, or null until it is loaded. */
export function useLoadedImage(url: string) {
  const [loaded, setLoaded] = useState<{ url: string; image: HTMLImageElement } | null>(null)
  useEffect(() => {
    if (url) return loadImage(url, (image) => setLoaded({ url, image }))
  }, [url])
  return loaded?.url === url ? loaded.image : null
}
