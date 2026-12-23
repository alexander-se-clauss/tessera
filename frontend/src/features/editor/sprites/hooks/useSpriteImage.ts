import { useEffect, useRef, useState } from 'react'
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

export function useSpriteImage(
  open: boolean,
  editingSprite: Tileset | null,
  draft: SpriteDraft | null,
  setError: (message: string) => void,
) {
  const [file, setFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState('')
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })

  const imageUrlRef = useRef('')
  useEffect(() => {
    imageUrlRef.current = imageUrl
  }, [imageUrl])

  useEffect(() => {
    if (!open) {
      if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current)
      setFile(null)
      setImageUrl('')
      setImageSize({ width: 0, height: 0 })
    } else if (editingSprite && draft) {
      setFile(null)
      setImageUrl(editingSprite.imageUrl)
      setImageSize({
        width: editingSprite.columns * draft.baseFrameWidth,
        height: editingSprite.rows * draft.baseFrameHeight,
      })
    }
  }, [draft, editingSprite, open])

  useEffect(() => {
    if (!open) { return }
    if (!file) {
      if (!editingSprite || imageUrlRef.current !== editingSprite.imageUrl) {
        if (imageUrlRef.current) { URL.revokeObjectURL(imageUrlRef.current) }
        setImageUrl(editingSprite?.imageUrl ?? '')
        if (!editingSprite) {
          setImageSize({ width: 0, height: 0 })
        }
      }
      return
    }
    let cancelled = false
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      if (cancelled) { URL.revokeObjectURL(objectUrl); return }
      if (imageUrlRef.current) { URL.revokeObjectURL(imageUrlRef.current) }
      setImageSize({ width: image.naturalWidth, height: image.naturalHeight })
      setImageUrl(objectUrl)
    }
    image.onerror = () => {
      if (!cancelled) { URL.revokeObjectURL(objectUrl); setError('Failed to load image. Make sure it is a valid PNG.') }
    }
    image.src = objectUrl
    return () => { cancelled = true }
  }, [editingSprite, file, open, setError])

  return { file, setFile, imageUrl, imageSize }
}
