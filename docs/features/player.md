# Player setup and movement

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

Choose a sprite, movement speed and collision box in **Configure player…**. Set the entry point on a map. See [items and controls](items.md#items-and-controls) for equipment and key assignments.

## Starting play

`PauseMenu` handles the presses one after the other, and drops the ones before it opens and after it closes, so they never reach the game. While the preview is open, its canvas has the focus. Otherwise `Enter` would press the Play button behind it. All keys of the engine are in `controls.ts`. `F10` starts and pauses the preview (`usePreviewLauncher`). While a dialog is open, it does not start. If something is missing before it can start, `usePreviewLauncher` also decides the message, which is the same for Play and `F10`. Without a player or its sprite, Play opens the player dialog. If the project has no sprite, that dialog leads to the sprite import and selects the new sprite. The preview then starts after saving (`startsPreview` of the dialog `playerConfig`).

## Respawning

The player respawns at the spawn point of the current map. Without one, it is the position where the player entered the map, or the entry point on the first map (`entrance`). If a hazard or a solid object is there, `respawn.ts` finds the nearest safe cell.

See [solid tiles](tilesets.md#solid-tiles) and [map transitions](../architecture/preview-engine.md#changing-maps).
