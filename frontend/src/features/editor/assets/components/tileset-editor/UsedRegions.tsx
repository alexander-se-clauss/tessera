import { memo } from 'react'
import type { UsedRegion } from '../usedRegions'

const MARK_STYLES = {
  other: { stroke: 'rgba(240,245,255,0.45)', strokeWidth: 1 },
  active: { stroke: '#5d9eff', strokeWidth: 1.5 },
  selected: { stroke: '#ffffff', strokeWidth: 2.5 },
}

type UsedRegionsProps = { regions: UsedRegion[]; imageWidth: number; imageHeight: number; zoom: number }

/** Marks used regions with a frame, so that the image stays visible. Memoized, because the pointer renders the image again. */
export const UsedRegions = memo(function UsedRegions({ regions, imageWidth, imageHeight, zoom }: UsedRegionsProps) {
  return (
    <svg width={imageWidth} height={imageHeight} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {regions.map(({ tileId, x, y, width, height, kind }) => {
        // The lines have the same width at every zoom, and stay inside of the region.
        const { stroke, strokeWidth } = MARK_STYLES[kind]
        const line = strokeWidth / zoom
        return (
          <rect
            key={`${kind}-${tileId}`}
            data-used={`${kind} ${x},${y}`}
            x={x + line / 2}
            y={y + line / 2}
            width={Math.max(0, width - line)}
            height={Math.max(0, height - line)}
            fill="none"
            stroke={stroke}
            strokeWidth={line}
          />
        )
      })}
    </svg>
  )
})
