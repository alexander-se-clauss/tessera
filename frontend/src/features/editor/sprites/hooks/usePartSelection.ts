import { useState } from 'react'
import type { SpriteFrame } from '../../model/sprite'
import type { SpritePart } from '../../model/spritePlacement'

type Selection = { owner: string; index: number; /** Undefined follows the part. */ sheet?: number | null }

/**
 * Which part of a frame or a step is edited, and from which sheet the next picture comes. The place after the last part
 * is empty. `owner` is the frame or the step: another one starts at its first part.
 */
export function usePartSelection(parts: SpritePart[], owner: string) {
  const [stored, setStored] = useState<Selection>({ owner, index: 0 })
  const current = stored.owner === owner ? stored : { owner, index: 0 }
  const index = Math.min(current.index, parts.length)
  const part: SpritePart | undefined = parts[index]
  const sheetId = current.sheet === undefined ? part?.spriteId ?? null : current.sheet

  return {
    index, part, sheetId,
    select: (next: number) => setStored({ owner, index: Math.max(0, next) }),
    chooseSheet: (sheet: number | null) => setStored({ owner, index, sheet }),
    /** The parts with this picture at the selected place. A part keeps its position. */
    withPicture: (frame: SpriteFrame): SpritePart[] => {
      const picked: SpritePart = { ...(part ?? { offsetX: 0, offsetY: 0, order: 'front', flip: false }), spriteId: sheetId, frame }
      return parts.toSpliced(index, 1, picked)
    },
  }
}

export type PartSelection = ReturnType<typeof usePartSelection>
