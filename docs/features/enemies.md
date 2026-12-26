# Enemies

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

An enemy type belongs to the project. It has a name, a sprite, a movement with a speed, settings for the fight, and a collision box. Create and change enemy types in **Enemies → Configure Enemies…**.

## Configuring enemy types

- One enemy type is edited at a time. **Save Changes** stores it and the dialog stays open. A new or duplicated enemy exists only in the dialog until it is saved. The dialog asks before unsaved changes are lost.
- The preview shows the walk animation of each direction with the same rules as the engine (`walkFrames` in `model/spriteAnimation.ts`), so mirrored directions and replacements for missing ones look as in the game.
- **Movement** is what an enemy does on its own. The speed is shown only if it walks. Enemy types that were stored before this setting existed stand.
- Directions without a walk animation are only a hint. They do not keep the enemy from being saved.
- An enemy type that is placed on a map cannot be deleted. The dialog names these maps. A sprite that an enemy type uses cannot be deleted either.
- Without a sprite in the project, the dialog leads to the sprite import.

`components/configure-enemies` holds the dialog. It shares the controls for sprite, speed, collision box and preview with the [player dialog](player.md) in `components/actor-settings`.

## Movement

All lengths are measured from the place of the enemy on the map, in tiles.

| Movement | Behavior |
|---|---|
| Stand | Keeps the place and the start direction |
| Wander | Pauses for 0.5 to 2 seconds, then walks 1 to 3 tiles in a random direction. Stays within the radius |
| Patrol | Walks the distance and back without pauses, first in the start direction if it fits, otherwise to the right or down. Turns around at an obstacle, and stands while there is no room on either side |

- Terrain, solid objects and the border of the map block enemies. An enemy never changes the map.
- A pushed block does not slide into a cell that an enemy covers, and enemies stay out of the way of a sliding block.
- Enemies stand still while a dialogue or the menu is open, and while the next map is loaded or shown. They go on during an action of the player and while a block slides.
- They start again at their place when the player enters the map or respawns, with all hit points.

`enemyMovement.ts` in the preview engine holds these rules without drawing or collisions. `EnemyEntity` is the enemy in the game, see [Preview engine](../architecture/preview-engine.md).

## Fight

| Setting | Effect |
|---|---|
| Damage on touch | Half hearts that the player loses, 0 to 40. With 0, the enemy only blocks |
| Hit points | 1 to 999, for each placed enemy. An item takes its damage from them |
| Immune to | Contact tags of items without effect. All other tags hurt |
| Returns | When a defeated enemy is back: never, on leaving the map or on respawn. The words are those of the [reset behavior of objects](objects.md) |

Enemy types that were stored before these settings existed have no damage on touch, one hit point and return on leaving the map.

- The player and the enemies block each other with their collision boxes. Enemies do not block one another. Two that overlap do not block until they are apart.
- It is a touch when one walks against the other, or when both stand side by side without a visible gap. Two corners that meet do not touch.
- An item reaches an enemy by its collision box, once per use, and can reach several. Walls and solid objects cover enemies, but enemies cover nothing. An item without effect shows the cue for "blocked".
- A defeated enemy no longer moves, blocks or hurts. It plays the sprite state with the tag `die` once, if there is one, and disappears.
- The player does not start, respawn or enter a map inside of an enemy. See [Respawning](player.md#respawning).

What happens to the player is described in [Player setup and movement](player.md#damage).

## Placing enemies

The tab **Enemies** shows the enemy types of the project. The brush places the chosen type, and the other tools work as for objects. A placed enemy has a type, a cell and a start direction. Everything else belongs to its type.

- The upper left corner of the collision box is in the upper left corner of the cell, as for the player. So the sprite can reach over the cell.
- A cell has at most one enemy. Placing another one replaces it. An enemy cannot be moved to the cell of another one.
- Drag an enemy with the select tool to move it, or enter its position in the inspector.
- The map and the inspector warn about an enemy whose collision box overlaps something solid or leaves the map. It is stored anyway. Solid is what the Collision tab shows.
- A map cannot be stored with a size that leaves an enemy outside.

Enemies are part of the map and are saved with it, see [Map editing and autosave](maps.md). `model/enemies.ts` holds the changes and the check for solid places, `enemies` the palette, the map layer and the inspector.
