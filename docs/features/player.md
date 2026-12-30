# Player setup and movement

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

Choose a sprite, movement speed, invincible time, collision box and walking area in **Configure player…**. Set the [Game Start](#game-start) on a map. See [items and controls](items.md#items-and-controls) for equipment and key assignments.

## Game Start

A project has one Game Start, on any of its maps: the tile where the player starts, and the direction in which the player looks. It is the entry point of the project (`entry_point`) and not an event of a map, so placing it again moves it.

- Choose **Game Start** in the Events tab and click a tile. The inspector shows its map and tile, sets the direction and removes it, while the tool is chosen or the marker is selected. An event on the same tile has priority and links to it. The marker "S" shows it in all tabs. The eraser does not remove it.
- `useEventSaves` saves it like an event. **Project Properties…** edits the same tile by its coordinates and keeps the direction.
- An entry point without a direction, for example from an older project, looks down.
- **Test from here** (marker "T") does not change it. This position has priority while its map is open, until it is cleared, and always looks down. When another map is open, Play starts at Game Start.
- The arrow beside Play tells where it starts now and where Restart begins. It clears the test position and leads to Game Start. A dot on Play marks an active test position.

## Collision box and walking area

The player has two boxes, both measured from the upper left corner of the sprite. **Show contacts** in the preview shows them.

| Box | Decides |
|---|---|
| Collision box: the body | Hits, damage by touch, blocking between player and enemies, collectibles |
| Walking area: the feet | Solid tiles, solid objects, pushing, the border of the map, the current tile |

- So the upper body can be in front of a wall, and the player fits through a path of one tile.
- Without its own value, the walking area is the lower half of the collision box and follows its changes (`model/walkingArea.ts`). As soon as it is changed in the dialog, it is saved as `walkingArea`.
- **Placement:** after a start, warp or respawn, the walking area is in the middle of the tile, with its lower edge on the lower edge of the tile. A sprite of 16×16 px with its feet at the bottom then covers a tile of the same size exactly, and a taller one reaches over the tile above. An area that is larger than the tile stays within the map.
- **Current tile:** the cell with the center of the walking area. It counts for touched objects, events, hazards, checkpoints and the target of the action key.

## Water

A cell with a painted [water tile](tilesets.md#water) that is not solid is water. The player is in water when its current tile is such a cell.

- **Skill:** the player can swim if **Can swim** is on in **Configure player…**, or while it owns an [item](items.md#items-and-controls) with **Grants swimming**. Both are off by default. An item counts as soon as it is collected.
- **Swimming:** the `swim` state of the direction replaces the normal animation. A player that stands in water shows its first frame. Without a state for the direction, the normal animation is shown.
- **Drowning:** without the skill, the `drown` state plays once. Meanwhile, the player has no input, cannot be hurt, and touches and collects nothing. Then it stands on the shore again, in the same direction and with the same health. Without a `drown` state, it returns at once. The same happens when the skill is lost in water, or after a shove into it.
- **Shore:** the last position outside of water. If it is not safe any more, the nearest safe cell. An event with "on enter" on this cell waits until the player has left it once.
- **Arriving:** a player without the skill never starts, respawns or arrives in water, but on the nearest safe cell.
- **No way out:** on a map without a safe cell outside of water, the player drowns once and then stays where it is.

## Starting play

`PauseMenu` handles the presses one after the other, and drops the ones before it opens and after it closes, so they never reach the game. While the preview is open, its canvas has the focus. Otherwise `Enter` would press the Play button behind it. All keys of the engine are in `controls.ts`. `F10` starts and pauses the preview (`usePreviewLauncher`). While a dialog is open, it does not start. If something is missing before it can start, `usePreviewLauncher` also decides the message, which is the same for Play and `F10`. Without a player or its sprite, Play opens the player dialog. If the project has no sprite, that dialog leads to the sprite import and selects the new sprite. The preview then starts after saving (`startsPreview` of the dialog `playerConfig`).

## Damage

Hazards and [enemies](enemies.md#fight) take half hearts. The reaction is the same for all damage: a running action ends, and the player cannot be hurt for the **Invincible** time of the player dialog (0.2 to 5 s, 0.8 s without a value). The sprite stays visible and flashes in inverted colors three times, alternating every 50 ms regardless of the invincible time.

An enemy also shifts the player away from it by half a tile in 0.1 s. The player keeps the facing and cannot act meanwhile. The shift stops at terrain, solid objects, enemies and the border of the map. It lets go of a pushed block and cancels a map change that has not started yet. Hazards do not shift the player.

## Respawning

When health reaches zero, play stops. If the player sprite has a [`die` state](sprites.md), it plays once, and a state for the direction of the player has priority. Then you choose **Respawn** or **Restart**. Respawn restores health and keeps inventory and progress subject to the configured reset rules. Restart begins a fresh run at the project's Game Start, including its facing direction, even if you launched with Test from here. It clears checkpoints and restores the initial inventory, objects, enemies and event uses. A test run without a project start still offers Respawn. Escape closes the preview.

Place a Checkpoint in Events to set a return location during play. New checkpoints activate when the player enters their tile. Choose the action key in the inspector to activate one from the neighboring tile instead. A brief message confirms activation. The most recently activated checkpoint applies until another is activated or a new run starts. The answers of a [dialog](dialogs.md#gifts-and-trades) can require any checkpoint that was activated in the run, also an earlier one.

After respawn resets, the player returns to that checkpoint, even in a different map group. A blocked or dangerous checkpoint uses the nearest safe cell. Crossing maps on respawn applies the usual room and group exit rules and keeps the inventory.

Without an active checkpoint or a safe cell on its map, the player respawns at the spawn point of the current map. Without one, it is the position where the player entered the map, or the entry point on the first map (`entrance`). If a hazard or a solid object is there, `respawn.ts` finds the nearest safe cell. An enemy at the position, also at a spawn point or at the start of the game, has the same effect. A position beside an enemy that hurts is not safe either.

See [solid tiles](tilesets.md#solid-tiles) and [map transitions](../architecture/preview-engine.md#changing-maps).
