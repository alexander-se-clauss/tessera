import { useState } from 'react'

export const COLLAPSED_PANELS_KEY = 'tessera.collapsedPanels'

export type PanelSide = 'left' | 'right'

function load(): PanelSide[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(COLLAPSED_PANELS_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter((side): side is PanelSide => side === 'left' || side === 'right') : []
  } catch {
    return []
  }
}

/** Which side panels of the editor are collapsed. Remembered in the browser if possible. */
export function useCollapsedPanels() {
  const [collapsed, setCollapsed] = useState(load)

  const toggle = (side: PanelSide) => {
    const next = collapsed.includes(side) ? collapsed.filter((other) => other !== side) : [...collapsed, side]
    setCollapsed(next)
    try {
      window.localStorage.setItem(COLLAPSED_PANELS_KEY, JSON.stringify(next))
    } catch {
      // Without storage, the state is kept until the page is left.
    }
  }

  return { isCollapsed: (side: PanelSide) => collapsed.includes(side), toggle }
}
