import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { RootState } from '../../../app/store'
import type { EditorTab, EventTool, SelectedCell } from './types'

/** Game Start as `selectedEventId`. It has no ID, because it belongs to the project. Events have positive ones, return routes negative ones. */
export const GAME_START_SELECTION = 0

type EditorState = {
  activeProjectId: number | null
  activeMapId: number | null
  /** The story phase in which maps are shown and edited. Null is the built-in one. It stays when another map is opened. */
  activePhaseId: string | null
  activeTilesetId: number | null
  /** The user chose "No tileset", so none is selected automatically. */
  tilesetCleared: boolean
  activeTab: EditorTab
  selectedTileIndex: number | null
  selectedCell: SelectedCell | null
  selectedEventId: number | null
  selectedObjectId: string | null
  selectedEnemyId: string | null
  selectedNpcId: string | null
  selectedEventTypeForPlacement: EventTool | null
  activeGroupId: number | null
}

const initialState: EditorState = {
  activeProjectId: null,
  activeMapId: null,
  activePhaseId: null,
  activeTilesetId: null,
  tilesetCleared: false,
  activeTab: 'background',
  selectedTileIndex: null,
  selectedCell: null,
  selectedEventId: null,
  selectedObjectId: null,
  selectedEnemyId: null,
  selectedNpcId: null,
  selectedEventTypeForPlacement: null,
  activeGroupId: null,
}

const editorSlice = createSlice({
  name: 'editor',
  initialState,
  reducers: {
    setActiveProjectId(state, action: PayloadAction<number | null>) {
      state.activeProjectId = action.payload
      state.activeMapId = null
      state.activePhaseId = null
      state.activeTilesetId = null
      state.tilesetCleared = false
      state.selectedTileIndex = null
      state.selectedCell = null
      state.selectedEventId = null
      state.selectedObjectId = null
      state.selectedEnemyId = null
      state.selectedNpcId = null
      state.activeGroupId = null
    },
    setActiveMapId(state, action: PayloadAction<number | null>) {
      state.activeMapId = action.payload
      state.selectedCell = null
      state.selectedEventId = null
      state.selectedObjectId = null
      state.selectedEnemyId = null
      state.selectedNpcId = null
    },
    /** The selection stays, because most placements are in all phases. */
    setActivePhaseId(state, action: PayloadAction<string | null>) {
      state.activePhaseId = action.payload
    },
    setActiveTilesetId(state, action: PayloadAction<number | null>) {
      state.activeTilesetId = action.payload
      state.tilesetCleared = false
      state.selectedTileIndex = null
    },
    clearActiveTileset(state) {
      state.activeTilesetId = null
      state.tilesetCleared = true
      state.selectedTileIndex = null
    },
    setActiveTab(state, action: PayloadAction<EditorTab>) {
      if (action.payload !== state.activeTab) state.tilesetCleared = false
      state.activeTab = action.payload
      state.selectedEventId = action.payload === 'events' ? state.selectedEventId : null
      state.selectedObjectId = action.payload === 'objects' ? state.selectedObjectId : null
      state.selectedEnemyId = action.payload === 'enemies' ? state.selectedEnemyId : null
      state.selectedNpcId = action.payload === 'npcs' ? state.selectedNpcId : null
    },
    setSelectedTileIndex(state, action: PayloadAction<number | null>) {
      state.selectedTileIndex = action.payload
    },
    setSelectedCell(state, action: PayloadAction<SelectedCell | null>) {
      state.selectedCell = action.payload
    },
    setSelectedEventId(state, action: PayloadAction<number | null>) {
      state.selectedEventId = action.payload
    },
    setSelectedObjectId(state, action: PayloadAction<string | null>) {
      state.selectedObjectId = action.payload
    },
    setSelectedEnemyId(state, action: PayloadAction<string | null>) {
      state.selectedEnemyId = action.payload
    },
    setSelectedNpcId(state, action: PayloadAction<string | null>) {
      state.selectedNpcId = action.payload
    },
    setSelectedEventTypeForPlacement(state, action: PayloadAction<EventTool | null>) {
      state.selectedEventTypeForPlacement = action.payload
    },
    setActiveGroupId(state, action: PayloadAction<number | null>) {
      state.activeGroupId = action.payload
      state.selectedCell = null
      state.selectedEventId = null
      state.selectedObjectId = null
      state.selectedEnemyId = null
      state.selectedNpcId = null
    },
    clearProjectSelection(state) {
      state.activeProjectId = null
      state.activeMapId = null
      state.activePhaseId = null
      state.activeTilesetId = null
      state.tilesetCleared = false
      state.selectedTileIndex = null
      state.selectedCell = null
      state.selectedEventId = null
      state.selectedObjectId = null
      state.selectedEnemyId = null
      state.selectedNpcId = null
      state.selectedEventTypeForPlacement = null
      state.activeGroupId = null
    },
  },
})

export const {
  setActiveProjectId,
  setActiveMapId,
  setActivePhaseId,
  setActiveTilesetId,
  clearActiveTileset,
  setActiveTab,
  setSelectedTileIndex,
  setSelectedCell,
  setSelectedEventId,
  setSelectedObjectId,
  setSelectedEnemyId,
  setSelectedNpcId,
  setSelectedEventTypeForPlacement,
  setActiveGroupId,
  clearProjectSelection,
} = editorSlice.actions

export const editorReducer = editorSlice.reducer

export const selectActiveProjectId = (state: RootState) => state.editor.activeProjectId
export const selectActiveMapId = (state: RootState) => state.editor.activeMapId
export const selectActivePhaseId = (state: RootState) => state.editor.activePhaseId
export const selectActiveTilesetId = (state: RootState) => state.editor.activeTilesetId
export const selectTilesetCleared = (state: RootState) => state.editor.tilesetCleared
export const selectActiveTab = (state: RootState) => state.editor.activeTab
export const selectSelectedTileIndex = (state: RootState) => state.editor.selectedTileIndex
export const selectSelectedCell = (state: RootState) => state.editor.selectedCell
export const selectSelectedEventId = (state: RootState) => state.editor.selectedEventId
export const selectSelectedObjectId = (state: RootState) => state.editor.selectedObjectId
export const selectSelectedEnemyId = (state: RootState) => state.editor.selectedEnemyId
export const selectSelectedNpcId = (state: RootState) => state.editor.selectedNpcId
export const selectSelectedEventTypeForPlacement = (state: RootState) => state.editor.selectedEventTypeForPlacement
export const selectActiveGroupId = (state: RootState) => state.editor.activeGroupId
