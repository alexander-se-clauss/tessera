import type { CSSProperties } from 'react'
import { OVERLAY_COLORS } from '../engine/CombatOverlay'

const { player, walkingArea, object, enemy, area, reachable, covered, hit, blocked } = OVERLAY_COLORS

const ENTRIES: Array<{ label: string; style: CSSProperties; symbol?: string }> = [
  { label: 'Player', style: { border: `1px solid ${player}` } },
  { label: 'Walking area', style: { border: `1px solid ${walkingArea}` } },
  { label: 'Object', style: { border: `1px solid ${object}` } },
  { label: 'Enemy', style: { border: `1px solid ${enemy}` } },
  { label: 'Enemy range', style: { border: `1px dotted ${enemy}`, borderRadius: '50%' } },
  { label: 'Contact area', style: { border: `1px dashed ${area}` } },
  { label: 'Reachable', style: { background: reachable } },
  { label: 'Covered', style: { background: covered } },
  { label: 'Hit', style: { color: hit }, symbol: '■' },
  { label: 'Blocked', style: { color: blocked }, symbol: '✕' },
]

/** Explains the marks of `CombatOverlay`. */
export function ContactLegend() {
  return (
    <ul aria-label="Legend" style={{ display: 'flex', gap: 12, margin: '0 16px', padding: 0, minWidth: 0, overflowX: 'auto', scrollbarWidth: 'none', listStyle: 'none', color: '#8b949e' }}>
      {ENTRIES.map(({ label, style, symbol }) => (
        <li key={label} style={{ display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
          <span aria-hidden style={{ boxSizing: 'border-box', width: 10, height: 10, lineHeight: '10px', textAlign: 'center', ...style }}>{symbol}</span>
          {label}
        </li>
      ))}
    </ul>
  )
}
