import { useEffect, useState } from 'react'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { selectTemporaryEntryPoint, setActiveGroupId, setActiveMapId } from '../model/editorSlice'
import type { GameMap, PlayerConfig, Project, Tileset } from '../model/types'
import { tilesetToSpriteDefinition } from '../sprites/utils/spriteDefinition'

type UsePreviewLauncherParams = {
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

/** Starts, pauses and stops the preview, also with F10. Opens the map with the entry point first if needed. */
export function usePreviewLauncher({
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
  const temporaryEntryPoint = useAppSelector(selectTemporaryEntryPoint)
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [pendingMapId, setPendingMapId] = useState<number | null>(null)

  const mapEntryPoint = project?.entryPoint && draftMap && project.entryPoint.mapId === draftMap.id
    ? { x: project.entryPoint.x, y: project.entryPoint.y }
    : null
  const mapTemporaryEntryPoint = draftMap?.spawnPoint
    ? { mapId: draftMap.id, x: draftMap.spawnPoint.x, y: draftMap.spawnPoint.y }
    : temporaryEntryPoint && draftMap && temporaryEntryPoint.mapId === draftMap.id
      ? temporaryEntryPoint
      : null
  const requestedEntryPoint = mapTemporaryEntryPoint ?? project?.entryPoint ?? null
  const isEntryMapOpen = requestedEntryPoint !== null && draftMap?.id === requestedEntryPoint.mapId

  const spriteTileset = playerConfig ? sprites.find((sprite) => sprite.id === playerConfig.spriteId) ?? null : null
  const sprite = spriteTileset ? tilesetToSpriteDefinition(spriteTileset) : null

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

  const playPause = () => {
    if (running) {
      setPaused((current) => !current)
      return
    }
    if (!requestedEntryPoint) return
    if (!isEntryMapOpen) {
      setPendingMapId(requestedEntryPoint.mapId)
      dispatch(setActiveGroupId(null))
      dispatch(setActiveMapId(requestedEntryPoint.mapId))
      return
    }
    start()
  }

  useEffect(() => {
    if (pendingMapId === null) return
    if (mapLoadFailed || activeMapId !== pendingMapId || requestedEntryPoint?.mapId !== pendingMapId) {
      setPendingMapId(null)
      return
    }
    if (!isEntryMapOpen) return
    setPendingMapId(null)
    start()
  }, [pendingMapId, activeMapId, mapLoadFailed, requestedEntryPoint?.mapId, isEntryMapOpen]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.key !== 'F10') return
      event.preventDefault()
      playPause()
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  })

  return {
    running,
    paused,
    canPlay: Boolean(requestedEntryPoint && project),
    /** Entry point of the project, if it is on the open map. */
    mapEntryPoint,
    /** "Test from here" cell of the open map. */
    mapTemporaryEntryPoint,
    /** Data for the overlay while the preview runs, otherwise null. */
    game: running && isEntryMapOpen && draftMap && playerConfig && sprite && environmentTilesets.length > 0
      ? { map: draftMap, playerConfig, sprite, spawnPoint: { x: requestedEntryPoint.x, y: requestedEntryPoint.y } }
      : null,
    playPause,
    stop,
  }
}
