import { useMemo } from 'react'
import { resolveAttackAction, sequenceFrames } from '../../model/enemyAttacks'
import type { Facing } from '../../model/spriteActions'
import type { EnemyAttack } from '../../model/types'
import { useStepPlayer } from '../../sprites/hooks/useStepPlayer'
import { type SideStatus, sideStatus } from '../actor-settings/sideStatus'
import type { SpriteOption } from '../actor-settings/types'
import { useActionPreview } from '../actor-settings/useActionPreview'

type Options = {
  /** Null if the enemy has none. */
  attack: EnemyAttack | null
  /** The selected entry of the sequence. */
  entryIndex: number
  sprite: SpriteOption
  sprites: SpriteOption[]
}

/** The shown direction, entry and step of an attack. While the whole sequence plays, the selected entry stays the same. */
export function useAttackPreview({ attack, entryIndex, sprite, sprites }: Options) {
  const entry = attack?.sequence[entryIndex] ?? null
  const actionIds = useMemo(() => attack?.sequence.flatMap((item) => (item.type === 'action' ? [item.spriteActionId] : [])), [attack])
  const preview = useActionPreview({ action: entry?.type === 'action' ? entry : null, sprite, sprites, otherActionIds: actionIds })
  const { facing, baseFrame } = preview
  const { actions } = sprite.sprite

  const frames = useMemo(() => (attack ? sequenceFrames(attack, { actions, baseFrame }, facing) : null), [actions, attack, baseFrame, facing])
  const player = useStepPlayer(frames ?? [])
  const played = player.index === null ? null : frames?.[player.index] ?? null

  /** The step that stands for each action in the sequence: the first one that hits. Null for a pause and for an action without steps. */
  const thumbnails = useMemo(() => attack?.sequence.map((item) => {
    if (item.type === 'pause') return null
    const resolved = resolveAttackAction(item, { actions, baseFrame }, facing)
    return resolved.ok ? resolved.action.steps.find(({ contactArea }) => contactArea) ?? resolved.action.steps[0] : null
  }) ?? [], [actions, attack, baseFrame, facing])

  /** What the whole attack has for a direction. It starts only if all of its actions have steps. */
  const statusOf = (side: Facing): SideStatus => {
    const all = (actionIds ?? []).map((id) => sideStatus(actions.find((action) => action.id === id) ?? null, side))
    if (all.length === 0) return 'ready'
    return all.find((status) => status === 'invalid') ?? all.find((status) => status === 'empty') ?? (all.every((status) => status === 'linked') ? 'linked' : 'ready')
  }

  return {
    preview: {
      ...preview,
      togglePlay: () => {
        player.stop()
        preview.togglePlay()
      },
      showStep: (index: number) => {
        player.stop()
        preview.showStep(index)
      },
    },
    entry,
    thumbnails,
    statusOf,
    /** Whether all actions have steps for the shown direction. */
    canStart: frames !== null,
    sequence: {
      canPlay: (frames?.length ?? 0) > 1,
      isPlaying: player.isPlaying,
      /** Null while it does not play. */
      played,
      togglePlay: () => {
        preview.holdStep()
        if (player.isPlaying) player.stop()
        else player.play()
      },
    },
    /** Stops everything at the selected entry and the shown step, so that a change belongs to them. */
    hold: () => {
      player.stop()
      preview.holdStep()
    },
  }
}

export type AttackPreviewState = ReturnType<typeof useAttackPreview>
