import { useState } from 'react'
import type { AssetType, Tileset } from '../model/types'

/** The dialogs of the editor with the data they are opened with. */
type EditorDialogData = {
  createProject: null
  loadProject: null
  projectProperties: null
  createMap: { groupId: number | null }
  mapProperties: null
  deleteMap: null
  mapConflict: null
  createGroup: null
  /** Without a type, the last choice of the user stays. */
  createTileset: { type?: 'background' | 'object' }
  /** Edits the tileset, or imports tiles without one. A tile is selected with the states of its object. */
  tileset: { editing: Tileset | null; tileIndex?: number }
  /** Edits the sprite, or imports a new one. */
  sprite: { editing: Tileset | null }
  assetChooser: { assetType: AssetType }
  /** With the sprite that was imported from this dialog, and whether the preview starts after saving. */
  playerConfig: { startsPreview: boolean; importedSpriteId?: number }
  playerMenu: null
  audioLibrary: null
  sounds: null
  story: null
  /** With the enemy type to show, and the sprite that was imported from this dialog. */
  enemies: { enemyTypeId?: string; importedSpriteId?: number }
}

type EditorDialogName = keyof EditorDialogData
type DialogArguments<Name extends EditorDialogName> = EditorDialogData[Name] extends null ? [] : [data: EditorDialogData[Name]]

/** Holds the open dialogs. More than one can be open, e.g. "Delete map?" above the map properties. */
export function useEditorDialogs() {
  const [openDialogs, setOpenDialogs] = useState<Partial<EditorDialogData>>({})

  return {
    data: openDialogs,
    isOpen: (name: EditorDialogName) => name in openDialogs,
    open: <Name extends EditorDialogName>(name: Name, ...[data]: DialogArguments<Name>) => {
      setOpenDialogs((current) => ({ ...current, [name]: data ?? null }))
    },
    close: (name: EditorDialogName) => {
      setOpenDialogs((current) => {
        const next = { ...current }
        delete next[name]
        return next
      })
    },
  }
}

export type EditorDialogsState = ReturnType<typeof useEditorDialogs>
