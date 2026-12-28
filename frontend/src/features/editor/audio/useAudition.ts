import { useCallback, useEffect, useRef, useState } from 'react'
import type { AudioReference, PlayableClip } from '../model/audioClips'

/** Only one clip is auditioned at a time, wherever it was started. */
let stopCurrent: (() => void) | null = null

/** Plays clips in the editor. The sound stops when the component is removed. */
export function useAudition() {
  const [playing, setPlaying] = useState<AudioReference | null>(null)
  const [failed, setFailed] = useState<AudioReference | null>(null)
  /** Stops the clip that this component started. */
  const ownStop = useRef<(() => void) | null>(null)

  const stop = useCallback(() => ownStop.current?.(), [])
  useEffect(() => stop, [stop])

  const play = (clip: PlayableClip) => {
    stopCurrent?.()
    setFailed(null)
    const audio = new Audio(clip.audioUrl)
    // Lets creators hear whether the end fits to the start.
    audio.loop = clip.kind === 'music'

    const finish = () => {
      if (ownStop.current !== finish) return
      ownStop.current = null
      if (stopCurrent === finish) stopCurrent = null
      audio.pause()
      setPlaying(null)
    }
    const fail = () => {
      // Stopping while the clip loads also rejects `play`.
      if (ownStop.current !== finish) return
      finish()
      setFailed(clip.reference)
    }
    audio.onended = finish
    audio.onerror = fail
    ownStop.current = finish
    stopCurrent = finish
    setPlaying(clip.reference)
    audio.play().catch(fail)
  }

  return {
    playing,
    /** The clip that could not be played, until the next attempt. */
    failed,
    stop,
    toggle: (clip: PlayableClip) => { if (playing === clip.reference) stop(); else play(clip) },
  }
}

export type Audition = ReturnType<typeof useAudition>
