import { useEffect } from 'react'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { tilesetsForTab } from '../components/palette/tiles'
import { selectActiveProjectId, selectActiveTab, selectActiveTilesetId, selectTilesetCleared, setActiveTilesetId } from '../model/editorSlice'
import type { GameMap, Tileset } from '../model/types'

/**
 * Selects another tileset when the active one does not fit the open tab, preferably one that the map uses.
 * Must stay the only place that selects a tileset automatically, because two of them can undo each other forever.
 */
export function useActiveTileset(environmentTilesets: Tileset[], isFetchingTilesets: boolean, map: GameMap | null) {
  const dispatch = useAppDispatch()
  const activeProjectId = useAppSelector(selectActiveProjectId)
  const activeTab = useAppSelector(selectActiveTab)
  const activeTilesetId = useAppSelector(selectActiveTilesetId)
  const tilesetCleared = useAppSelector(selectTilesetCleared)

  useEffect(() => {
    if (!activeProjectId || tilesetCleared) return
    // A tileset that was just created can be missing in the list until it is reloaded.
    if (isFetchingTilesets && activeTilesetId !== null && !environmentTilesets.some((tileset) => tileset.id === activeTilesetId)) return
    const options = tilesetsForTab(environmentTilesets, activeTab) ?? environmentTilesets
    if (options.some((tileset) => tileset.id === activeTilesetId)) return
    const usedIds = new Set(map?.layers.flatMap((layer) => layer.tiles.map((tile) => tile.tilesetId)))
    const next = options.find((tileset) => usedIds.has(tileset.id)) ?? options[0]
    const nextId = next?.id ?? null
    if (nextId !== activeTilesetId) dispatch(setActiveTilesetId(nextId))
  }, [activeProjectId, activeTab, activeTilesetId, dispatch, environmentTilesets, isFetchingTilesets, map, tilesetCleared])
}
