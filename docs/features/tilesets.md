# Tilesets

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

## Import and editing

Blocked colors and deleted pixels are only settings (`blockedColors` and `deletedPixels` of a slot in `tile_map`). The image keeps the original pixels, and everything that draws a tile applies the settings (`editor:model/tilePixels.ts`), so pixels can be restored. The tileset dialog edits them in the tile overrides of a group, and `TilePixelSettings` copies them to the slot when the groups are saved. They stay with a tile that moves to another tileset. Tiles that were edited before TESS-237 have lost these pixels in the image.

"Import Tiles…" and "Edit Tileset…" open the same dialog (`TilesetDialog`). Only the first one starts with the source image, which can be opened and closed at any time. Groups, selection and layout are in `useTilesetWorkspace`, name and type in `useTilesetDetails`, and the source image in `useSourceImage`. `TilesetPersistence` sends all changes of a tileset one after the other, because each request changes the same groups and tiles on the server. It is a class without React that owns the queue, failed saves and the use of the responses. `useTilesetRequests` has the API calls for it, and `useTilesetDraft` connects it with the shown groups and tiles. The other hooks of the dialog only tell it what was changed. The groups are saved when nothing else is running, so a save always has the latest state and the final slots. Requests that are still waiting are sent after the dialog is closed. A new group is saved before a tile is assigned to it. Without any group, the selected regions create one in their arrangement. The header chooses the tileset and opens its name and type (`TilesetHeader`). The right column has exactly one inspector that follows the selection: `GroupForm` for the group that is chosen in `GroupList`, or `TileInspector` for the selected tile. While something is picked for a tile, its inspector stays. `LayoutPanel` has the layout of the group with the context menu of its tiles, and `useTileActions` makes the changes of a tile. An animation frame or a state sprite is picked from the source image or from a tile of the layout (`useTilePicker`). It is always a copy with its own slot, so it does not change when the original tile is moved or removed. `uploadedTile.ts` knows whether a tile has a slot already and which image it is drawn from: the source image after a tile was cut there, else the sheet. It is the only module that writes or reads the markers for this (`hash`, `sourceOccurrences`).

The position of a tile in its group is saved in `tileRefs`, parallel to `tileRefSlots` or else to `tiles`. `editor:model/tileSlots.ts` is the place that pairs these arrays. A tile without a position has the ID of its slot (tile index + 1). `findTileInGroups` in `editor:model/tileSettings.ts` returns the groups and settings of a tile for the map, the inspector, the objects and the preview. The backend only appends the slot of a new tile; the dialog saves its position with the next save of the groups. `editor:model/groupLayout.ts` gives tiles without a position, or on an occupied cell, the next free cell. When a group gets smaller, the tiles outside are marked as `unplaced` in `tileRefs` and keep their position. The dialog lists them below the layout and puts them back when the group is large enough again. The palettes do not show them. The dialog and the palettes use it, so they show the same layout.

## Tile animations

The first slot of an animated tile in `tile_map` describes the animation: `animated`, `frameDuration`, `frameCount` and `frameSlots`, the slots of all frames in their order. The first one is the tile itself. The others can be anywhere on the sheet. Without `frameSlots`, a tile has no further frames. `tileAnimations` in `editor:model/tileSlots.ts` reads them for the dialog and the preview, so both show the same frames.

While the dialog is open, `animationFrames` in the settings of the tile lists the tiles of the frames. They are saved with the group, but loading the tileset takes frames and duration from the slots again. A frame whose slot is missing is left out. Tiles without a known source image can still get or lose frames.

## Reactions

The **Reactions** tab of a tile in an object group decides [how its objects react to items](items.md#item-actions), whether they can be destroyed, [when they come back](objects.md#destructible-objects) and [what they drop](objects.md#drops). It is the same during import and editing. The settings are stored with the tile, so all placed objects follow a change.

## Solid tiles

`editor:model/tileCollision.ts` holds the rules for the editor and the preview: the setting of the tile comes before the one of its group, then the default of the group. It has one rule for painted tiles and one for tiles that are placed as objects, which are also solid by default if they come from an object tileset. It is also the only place that reads a collision mask and turns it into a hitbox, also for the tileset dialog. The dialog saves 16 rows with 16 cells each. A flat list is still accepted. A saved hitbox comes before the mask. It is saved in pixels of the tile. Older hitboxes of the dialog are in cells of the mask; `savedHitbox` recognizes and converts them when it reads them, so saved data stays as it is.

The Collision tab, the inspector and the preview use the same rules, also for unusual data:

- **A tile in several groups** is solid if any of the groups is solid. The last solid group sets the hitbox.
- **A composed tileset that also has single tiles:** their old solid flag is ignored.

## Water

A painted tile with the type "Water" that is not solid is [water for the player](player.md#water). The type of the tile comes before the one of its group (`terrainIsWater` in `editor:model/tileCollision.ts`). A tile in several groups is water if it is water in any of them, and solid in none. Solid water only blocks. The layer does not matter, and objects are never water and do not cover it.

See [image storage](../architecture/assets.md) and [object states](objects.md).
