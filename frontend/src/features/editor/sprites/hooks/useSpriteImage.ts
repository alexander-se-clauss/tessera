import { useCallback, useEffect, useRef, useState } from 'react'
import type { Tileset } from '../../model/types'
import type { SpriteDraft } from '../utils/spriteDefinition'

export async function fileToDataUrl(file: File) {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
        return
      }
      reject(new Error('Failed to read sprite image.'))
    }
    reader.onerror = () => reject(new Error('Failed to read sprite image.'))
    reader.readAsDataURL(file)
  })
}

/** Length of the result of `fileToDataUrl`, without reading the file. */
export function dataUrlLength({ type, size }: File) {
  return `data:${type || 'application/octet-stream'};base64,`.length + 4 * Math.ceil(size / 3)
}

/** The image of the sprite. A chosen file replaces it only after it was loaded, so a damaged file is never used. */
export function useSpriteImage(
  open: boolean,
  editingSprite: Tileset | null,
  draft: SpriteDraft | null,
  setError: (message: string | null) => void,
) {
  const [file, setFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState('')
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })
  const [isLoading, setIsLoading] = useState(false)

  const imageUrlRef = useRef('')

  /** Changes with every choice, so that only the latest file is used. */
  const requestRef = useRef(0)

  const showStoredImage = useCallback(() => {
    requestRef.current += 1
    if (imageUrlRef.current.startsWith('blob:')) URL.revokeObjectURL(imageUrlRef.current)
    setIsLoading(false)
    setFile(null)
    const url = editingSprite?.imageUrl ?? ''
    imageUrlRef.current = url
    setImageUrl(url)
    // The columns and rows count only complete frames, so this is not exact. It is replaced as soon as the image is loaded.
    setImageSize(editingSprite && draft
      ? { width: editingSprite.columns * draft.baseFrameWidth, height: editingSprite.rows * draft.baseFrameHeight }
      : { width: 0, height: 0 })
    if (!url) return
    const image = new Image()
    image.onload = () => {
      if (imageUrlRef.current === url) setImageSize({ width: image.naturalWidth, height: image.naturalHeight })
    }
    image.src = url
  }, [draft, editingSprite])

  useEffect(() => {
    showStoredImage()
    return () => { requestRef.current += 1 }
  }, [open, showStoredImage])

  const chooseImage = (source: File | string) => {
    setError(null)
    requestRef.current += 1
    const request = requestRef.current
    const chosen = typeof source === 'string' ? null : source
    const url = typeof source === 'string' ? source : URL.createObjectURL(source)
    const image = new Image()
    setIsLoading(true)
    image.onload = () => {
      if (request !== requestRef.current) {
        if (chosen) URL.revokeObjectURL(url)
        return
      }
      if (imageUrlRef.current.startsWith('blob:')) { URL.revokeObjectURL(imageUrlRef.current) }
      setIsLoading(false)
      setFile(chosen)
      setImageSize({ width: image.naturalWidth, height: image.naturalHeight })
      imageUrlRef.current = url
      setImageUrl(url)
    }
    image.onerror = () => {
      if (chosen) URL.revokeObjectURL(url)
      if (request !== requestRef.current) return
      setIsLoading(false)
      setError('Failed to load image. Make sure it is a valid PNG.')
    }
    image.src = url
  }

  return { file, chooseImage, imageUrl, imageSize, isLoading }
}
