import { useEffect, useState } from 'react'
import type { SelectedCell } from '../model/types'

/** Whether a cell of the open map is in the visible part of the canvas. True until that is known, and without a cell. */
export function useIsCellInView(mapId: number | undefined, cell: SelectedCell | null): boolean {
  const key = mapId !== undefined && cell ? `${mapId}:${cell.x},${cell.y}` : null
  const [hidden, setHidden] = useState<string | null>(null)
  const { x, y } = cell ?? {}

  useEffect(() => {
    const element = key === null ? null : document.querySelector(`[data-cx="${x}"][data-cy="${y}"]`)
    if (!element) return
    const observer = new IntersectionObserver((entries) => setHidden(entries.at(-1)?.isIntersecting ? null : key))
    observer.observe(element)
    return () => observer.disconnect()
  }, [key, x, y])

  return key === null || hidden !== key
}
