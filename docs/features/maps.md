# Map editing and autosave

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

`useMapAutosave` loads the active map, holds it as `draftMap` and is the only place that saves it. `EditorPage` passes the draft through `usePhaseMap`, which shows it in the selected [story phase](story.md#editing-maps-in-a-phase), to `useMapPainter`, which changes it or hands it to the placement hooks. They get the functions for changing and saving as parameters and never send a map or an event themselves.

```text
getMap response ──▶ draftMap ◀── paint, erase, place object, enemy or NPC
                        │
                        │ 800 ms without a change
                        ▼
                 PUT /api/maps/{id} (whole map)
                        │
                        │ invalidates the Map tag
                        ▼
                 getMap and listMaps are refetched
```

1. `useMapAutosave` copies the `getMap` response into `draftMap` when the map ID or `updatedAt` changes.
2. Tiles, objects, enemies, NPCs and the map spawn point are changed in `draftMap` only.
3. Each change restarts an 800 ms timer. Then the whole map is sent, including all layers, objects, enemies and NPCs.
4. `MapService.updateMap` validates the map and replaces the stored one. If the map was changed since the version in the request, it answers 409 instead.
5. The refetch returns a new `updatedAt`. The response replaces `draftMap`, unless it is older than the draft: there are unsaved changes, a save is running, or the request was sent before the last save finished.

Only a draft with unsaved changes is sent. `useMapAutosave` remembers the version that was loaded or sent last. Every edit creates a new object, so comparing the two is enough.

Saves of one map never overlap. `saveQueue` keeps only the newest version while a save is running and sends it afterwards. If the map is opened again before that, the pending version is shown.

If saving fails, `saveQueue` keeps the version, also when another map is opened. It tries again after 2, 4, 8, … seconds, at most every 60 seconds. A 4xx answer is not repeated automatically. The top bar shows "Saving…", "Saved" or which map is not saved, with a button to save again. If the editor closes with such a version, for example because the session ended, there is one last attempt.

Every map has a `version`, which the server raises with each change of the content. `useMapAutosave` remembers the stored version that its content is based on, and sends it with each save. The position in a map group does not raise the version, and an update writes only changed columns, so moving a map in its group and saving it do not disturb each other.

After a 409, the draft stays in `saveQueue` and the top bar reports that the map was changed elsewhere. `MapConflictDialog` lets the user keep the own changes, which replaces the other version, or discard them. "Logout", "Close Project", the back button of the browser and opening another project show the dialog instead of leaving while a conflict is open. If the response to a successful save is lost, the repeated save also ends in this dialog, because the server cannot tell the two cases apart.

While the selected map is loading or could not be loaded, `draftMap` is `null`. The canvas shows a loading state or an error with a retry instead of the previous map. Edits that were started on another map, for example ones waiting for a new object type, are ignored.

The Collision tab only shows what is solid: tiles, hitboxes, solid objects and the marked cells of the `collision` layer. It has no drawing tools and changes nothing. Cells that were marked in older versions stay stored and solid in the preview.

## Neighboring maps

In the group editor, select a placed map and choose **Move map**. Activate an empty cell to move the map within its group, or choose **Cancel** to keep its position.

A map in a [map group](../product.md) shows the maps around it on the grid of the group, also the four diagonal ones (`findNeighborMaps`). An edge shows the nearest three rows or columns, a corner the nearest three of both. A click on one opens that map, and pending changes are saved as usual. Corners only help to find the way in the editor: in the game, the player crosses edges.

## Keyboard

The whole map is one stop of the Tab key (`MapCursor`).

| Key | Effect |
|---|---|
| Arrow keys | Move the cell cursor |
| Enter, Space | Use the active tool in the cell. "Rect" selects this one cell. |
| Context menu key, Shift+F10 | Open the menu of the cell. Unlike a right-click, this deletes nothing on any tab. |

The cursor is only visible while the keyboard is used, and continues at the last clicked cell. It is a picture that moves in an overlay of the size of the map. An element that moves itself would make the browser sort the layers of all tile canvases again, which takes about 100 ms on a map with 64 × 48 cells.

## What is saved separately

Not everything goes through the draft:

- **Events** are created, changed and deleted immediately through their own endpoints (`useEventSaves`). Property edits wait 500 ms. A pending edit is sent at once when the event is deselected or its map is left. Failed changes stay in their own `saveQueue`, and the top bar shows them together with the maps. A failed creation is repeated only with "Save again", because the server may have created the event although the response was lost.
- **Object types** are created on the server by `useObjectTypes` when a tile without a matching type is placed as an object.
- **Spawn point and map name** are saved immediately, together with the rest of the draft. A new name is applied to the draft only after the save succeeded. Save responses never replace the draft.

A pending save is sent early when the user leaves the map:

- Whenever `activeMapId` changes, and when the editor unmounts. Deleting a map drops the draft instead.
- Before the editor is left with "Logout" (saving needs the token), "Close Project" or the back and forward buttons of the browser (`useLeaveRequest`). The editor waits at most 5 seconds for the maps and then for the events. If something is still not stored, `LeaveEditorDialog` asks whether to stay or to leave without saving. The end of the session closes the editor without a question.
- When the tab is closed. The browser also asks for confirmation while a change is not stored yet.

The same applies to events.

**Gaps:**

- Undo does not exist.
- The `foreground` layer is saved and shown in the preview, but the editor has no tab to paint it and does not draw it.
