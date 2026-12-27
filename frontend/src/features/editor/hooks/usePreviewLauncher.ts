import { useEffect, useMemo, useState } from 'react'
import { useAppDispatch } from '../../../app/hooks'
import { setActiveGroupId, setActiveMapId } from '../model/editorSlice'
import { tilesetToSpriteDefinition } from '../model/sprite'
import { buildTileHitboxMap } from '../preview/collisionMetadata'
import { findStartProblem, type StartProblem } from '../preview/gameFlow'
import type { ListState } from './useEditorSession'
import type { EntryPoint, GameMap, PlayerConfig, Project, Tileset } from '../model/types'

/** How long the message stays that says why the preview did not start. */
export const PLAY_MESSAGE_DURATION = 6000

type UsePreviewLauncherParams = {
  mapListState: ListState
  maps: GameMap[]
  activeMapId: number | null
  mapLoadFailed: boolean
  project: Project | null
  draftMap: GameMap | null
  sprites: Tileset[]
  environmentTilesets: Tileset[]
  playerConfig: PlayerConfig | null
  /** Called instead of starting when the player configuration or its sprite is missing. */
  onPlayerConfigMissing: () => void
  /** Called instead of starting when the project has no environment tileset. */
  onTilesetMissing: () => void
}

const START_REASONS: Record<StartProblem, string> = {
  missing_map: 'is on a map that no longer exists.',
  outside: 'is outside of its map.',
  stuck: 'is in solid terrain, so the player would be stuck.',
  npc: 'is on an NPC, so the player would be stuck.',
}

/** Any dialog, also one that does not belong to `useEditorDialogs`, such as the ones of the group editor. */
function isDialogOpen(): boolean {
  return document.querySelector('[role="dialog"]') !== null
}

/** Starts, pauses and stops the preview, also with F10. Opens the map with the entry point first if needed. */
export function usePreviewLauncher({
  mapListState,
  maps,
  activeMapId,
  mapLoadFailed,
  project,
  draftMap,
  sprites,
  environmentTilesets,
  playerConfig,
  onPlayerConfigMissing,
  onTilesetMissing,
}: UsePreviewLauncherParams) {
  const dispatch = useAppDispatch()
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  // A new object for each attempt, so that the time starts again.
  const [notice, setNotice] = useState<{ text: string } | null>(null)
  const [pendingMapId, setPendingMapId] = useState<number | null>(null)
  // Decided by Play. The map of Game Start, which Play may open, can have a test position of its own.
  const [ignoresTestPosition, setIgnoresTestPosition] = useState(false)

  const mapEntryPoint = project?.entryPoint && draftMap && project.entryPoint.mapId === draftMap.id
    ? { x: project.entryPoint.x, y: project.entryPoint.y }
    : null
  const mapTemporaryEntryPoint = useMemo<EntryPoint | null>(() => (draftMap?.spawnPoint
    ? { mapId: draftMap.id, x: draftMap.spawnPoint.x, y: draftMap.spawnPoint.y }
    : null), [draftMap])
  const projectStart = project?.entryPoint ?? null
  /** Where Play would start now. */
  const requestedEntryPoint = mapTemporaryEntryPoint ?? projectStart
  /** The test position for the last use of Play. */
  const launchTestPosition = ignoresTestPosition ? null : mapTemporaryEntryPoint
  const launchEntryPoint = launchTestPosition ?? projectStart
  const isLaunchMapOpen = launchEntryPoint !== null && draftMap?.id === launchEntryPoint.mapId

  const tileHitboxes = useMemo(() => buildTileHitboxMap(environmentTilesets), [environmentTilesets])
  const [testProblem, projectStartProblem] = useMemo(() => {
    const check = (start: EntryPoint | null) => {
      if (!start) return null
      const map = draftMap?.id === start.mapId ? draftMap : maps.find(({ id }) => id === start.mapId)
      // The map can still be in a list that is not loaded.
      if (!map && mapListState !== 'ready') return null
      return findStartProblem(start, map, { tilesets: environmentTilesets, tileHitboxes, playerBoxes: playerConfig })
    }
    return [check(mapTemporaryEntryPoint), check(projectStart)]
  }, [draftMap, environmentTilesets, mapListState, mapTemporaryEntryPoint, maps, playerConfig, projectStart, tileHitboxes])

  const spriteTileset = playerConfig ? sprites.find((sprite) => sprite.id === playerConfig.spriteId) ?? null : null
  const sprite = spriteTileset ? tilesetToSpriteDefinition(spriteTileset) : null

  /** The first thing that is missing before the preview has a place to start, or null. */
  const findBlockedReason = (testPosition: EntryPoint | null) => {
    if (!project) return 'Open a project first.'
    const startProblem = testPosition ? testProblem : projectStartProblem
    if (startProblem) return `${testPosition ? 'The test position' : 'Game Start'} ${START_REASONS[startProblem]}`
    if (testPosition ?? projectStart) return null
    if (mapListState === 'loading') return 'The maps are still loading.'
    if (mapListState === 'failed') return 'The maps could not be loaded.'
    if (maps.length === 0) return 'Create a map first.'
    if (activeMapId === null) return 'Open a map first.'
    if (!draftMap) return mapLoadFailed ? 'The map could not be loaded.' : 'The map is still loading.'
    return 'Right-click a map cell and choose Test from here.'
  }
  const blockedReason = running ? null : findBlockedReason(mapTemporaryEntryPoint)
  const message = notice && notice.text === blockedReason ? notice.text : null

  const stop = () => {
    setRunning(false)
    setPaused(false)
  }

  const start = () => {
    if (!playerConfig || !sprite) {
      onPlayerConfigMissing()
      return
    }
    if (environmentTilesets.length === 0) {
      onTilesetMissing()
      return
    }
    setRunning(true)
    setPaused(false)
  }

  /** Starts with the player configuration of the next render, for example right after it was saved. */
  const startAfterRender = () => setPendingMapId(launchEntryPoint?.mapId ?? null)

  const playPause = () => {
    if (running) {
      setPaused((current) => !current)
      return
    }
    if (blockedReason) {
      setNotice({ text: blockedReason })
      return
    }
    if (!requestedEntryPoint) return
    setIgnoresTestPosition(!mapTemporaryEntryPoint)
    if (draftMap?.id !== requestedEntryPoint.mapId) {
      setPendingMapId(requestedEntryPoint.mapId)
      dispatch(setActiveGroupId(null))
      dispatch(setActiveMapId(requestedEntryPoint.mapId))
      return
    }
    start()
  }

  useEffect(() => {
    if (pendingMapId === null) return
    if (mapLoadFailed || activeMapId !== pendingMapId || launchEntryPoint?.mapId !== pendingMapId) {
      setPendingMapId(null)
      return
    }
    if (!isLaunchMapOpen) return
    setPendingMapId(null)
    // The map can have changed since the attempt, or the size of the player was not known.
    const reason = findBlockedReason(launchTestPosition)
    if (reason) {
      setNotice({ text: reason })
      return
    }
    start()
  }, [pendingMapId, activeMapId, mapLoadFailed, launchEntryPoint?.mapId, isLaunchMapOpen]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      // Shift+F10 opens a context menu.
      if (event.key !== 'F10' || event.shiftKey) return
      event.preventDefault()
      // The running preview covers all dialogs, for example one about a map conflict, so it can still be paused.
      if (!running && isDialogOpen()) return
      playPause()
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  })

  useEffect(() => {
    if (!notice) return
    if (!message) {
      setNotice(null)
      return
    }
    const hide = () => setNotice(null)
    const handleEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
    const timer = window.setTimeout(hide, PLAY_MESSAGE_DURATION)
    window.addEventListener('keydown', handleEscape)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [notice, message])

  return {
    running,
    paused,
    /** Why the preview cannot start, or null. */
    blockedReason,
    /** The reason, for a while after the user tried to start. */
    message,
    /** Where a new run can start, or null if Game Start is missing or invalid. */
    projectStart: projectStartProblem ? null : projectStart,
    /** Entry point of the project, if it is on the open map. */
    mapEntryPoint,
    /** "Test from here" cell of the open map. */
    mapTemporaryEntryPoint,
    /** Data for the overlay while the preview runs, otherwise null. */
    game: running && isLaunchMapOpen && draftMap && playerConfig && sprite && environmentTilesets.length > 0
      ? { map: draftMap, playerConfig, sprite, spawnPoint: { x: launchEntryPoint.x, y: launchEntryPoint.y, facing: launchEntryPoint.facing } }
      : null,
    playPause,
    startAfterRender,
    stop,
  }
}
