import { useEffect, useState } from 'react'

export function loadImage(url: string, onLoad: (image: HTMLImageElement) => void) {
  const image = new Image()
  image.onload = () => onLoad(image)
  image.src = url
}

export function useLoadedImage(url: string) {
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  useEffect(() => {
    if (url) loadImage(url, setImage)
    else setImage(null)
  }, [url])
  return image
}
