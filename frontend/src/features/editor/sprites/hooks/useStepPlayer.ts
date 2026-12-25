import { useEffect, useState } from 'react'

/** Shows the steps in a loop, each for its duration. `index` is the shown step while it plays. */
export function useStepPlayer(steps: ReadonlyArray<{ duration: number }>) {
  const [index, setIndex] = useState<number | null>(null)
  const isPlaying = index !== null && steps.length > 1
  const current = isPlaying ? index % steps.length : 0
  const duration = steps[current]?.duration ?? 0

  useEffect(() => {
    if (!isPlaying) return
    const timer = setTimeout(() => setIndex(current + 1), duration)
    return () => clearTimeout(timer)
  }, [current, duration, isPlaying])

  return { isPlaying, index: isPlaying ? current : null, play: () => setIndex(0), stop: () => setIndex(null) }
}
