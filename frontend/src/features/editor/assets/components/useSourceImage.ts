import { useRef, useState } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { useStoreSourceImageMutation } from '../../api/editorApi'
import type { SourceImage } from '../../model/types'

type SourceImageOptions = {
  projectId: number
  setError: (message: string | null) => void
  /** The current image is dropped, before another one is loaded. */
  onClear: () => void
}

/** The image from which tiles are cut. */
export function useSourceImage({ projectId, setError, onClear }: SourceImageOptions) {
  const { getMessage, isAuthFailure } = useAuthErrorMessage()
  const [storeSourceImage] = useStoreSourceImageMutation()
  const [image, setImage] = useState<SourceImage | null>(null)
  /** Name of the file while it is uploaded. */
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null)
  const latestRequest = useRef(0)

  /** Drops the current image, and an upload that is still running. */
  const clear = () => {
    onClear()
    setImage(null)
    setUploadingFileName(null)
    return ++latestRequest.current
  }

  /** The image is stored first, because the tiles refer to it. */
  const upload = async (file: File) => {
    const request = clear()
    setError(null)
    setUploadingFileName(file.name)
    try {
      const stored = await storeSourceImage({ projectId, file }).unwrap()
      if (request === latestRequest.current) setImage(stored)
    } catch (reason) {
      if (request === latestRequest.current && !isAuthFailure(reason)) setError(getMessage(reason))
    } finally {
      if (request === latestRequest.current) setUploadingFileName(null)
    }
  }

  return {
    image,
    uploadingFileName,
    upload,
    /** Uses an image that is stored already. */
    select: (stored: SourceImage) => {
      if (stored.id === image?.id) return
      clear()
      setError(null)
      setImage(stored)
    },
    clear,
  }
}
