# Enemies

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

An enemy type belongs to the project. It has a name, a sprite, a movement with a speed, senses, settings for the fight, attacks, and a collision box. Create and change enemy types in **Enemies → Configure Enemies…**.

## Configuring enemy types

- One enemy type is edited at a time. **Save Changes** stores it and the dialog stays open. A new or duplicated enemy exists only in the dialog until it is saved. The dialog asks before unsaved changes are lost.
- The preview shows the walk animation of each direction with the same rules as the engine (`walkFrames` in `model/spriteAnimation.ts`), so mirrored directions and replacements for missing ones look as in the game.
- **Movement** is what an enemy does on its own. The speed is shown only if it walks. Enemy types that were stored before this setting existed stand.
- Directions without a walk animation are only a hint. They do not keep the enemy from being saved.
- An enemy type that is placed on a map cannot be deleted. The dialog names these maps. A sprite that an enemy type uses cannot be deleted either.
- Without a sprite in the project, the dialog leads to the sprite import.
- The tab **Character** has everything but the attacks, which have a tab of their own, see [Attacks](#attacks).

`components/configure-enemies` holds the dialog. It shares the controls for sprite, speed, collision box and preview with the [player dialog](player.md) in `components/actor-settings`.

## Movement

All lengths are measured from the place of the enemy on the map, in tiles.

| Movement | Behavior |
|---|---|
| Stand | Keeps the place and the start direction |
| Wander | Pauses for 0.5 to 2 seconds, then walks 1 to 3 tiles in a random direction. Stays within the radius |
| Patrol | Walks the distance and back without pauses, first in the start direction if it fits, otherwise to the right or down. Turns around at an obstacle, and stands while there is no room on either side |

- Terrain, solid objects, NPCs and the border of the map block enemies. An enemy never changes the map.
- A pushed block does not slide into a cell that an enemy covers, and enemies stay out of the way of a sliding block.
- Enemies stand still while a dialogue or the menu is open, and while the next map is loaded or shown. They go on during an action of the player and while a block slides.
- Surviving enemies start again at their place when the player enters the map or respawns, with all hit points.

`enemyMovement.ts` in the preview engine holds the rules of the table without drawing or collisions. `EnemyEntity` is the enemy in the game, see [Preview engine](../architecture/preview-engine.md).

## Senses

With **Notices the player**, an enemy reacts to a player in its range. It is off for new enemy types. All ranges are between the centers of the collision boxes, in tiles. A clear view goes to the feet of the player ([walking area](player.md#collision-box-and-walking-area)), because the body can be in front of a wall.

| Setting | Effect |
|---|---|
| Range | The enemy notices the player at this distance or closer, 1 to 20 |
| Gives up at | It loses the player beyond this distance. Not smaller than the range, so that it does not switch back and forth |
| Needs a clear view | Solid terrain and solid objects between the two centers hide the player. After noticing, the view must be lost for 1 s before the enemy gives up |
| Reaction | Turn to the player, or follow |
| Speed | While following and on the way back |

- A follower goes in four directions, first along the longer distance and along the other one if that is blocked. It changes the direction only for an advantage of half a tile. It does not look for a way around obstacles.
- It stops beside the player and faces them. It never pushes the player.
- After giving up, it walks back to its start and begins its own movement again. After 1 s without progress, the current place becomes the start.
- An enemy that only turned continues its own movement where it is.

The map shows both ranges around the selected enemy, the second one dashed. "Show contacts" in the preview shows the range that counts at the moment.

## Fight

| Setting | Effect |
|---|---|
| Damage on touch | Half hearts that the player loses, 0 to 40. With 0, the enemy only blocks |
| Hit points | 1 to 999, for each placed enemy. An item takes its damage from them |
| Immune to | Contact tags of items without effect. All other tags hurt |

Enemy types that were stored before these settings existed have no damage on touch and one hit point.

- The player and the enemies block each other with their collision boxes. Enemies do not block one another. Two that overlap do not block until they are apart.
- It is a touch when one walks against the other, or when both stand side by side without a visible gap. Two corners that meet do not touch.
- An item reaches an enemy by its collision box, once per use, and can reach several. Walls and solid objects cover enemies, but enemies cover nothing. An item without effect shows the cue for "blocked".
- A surviving enemy flashes like the [player](player.md#damage) and moves away from the player by up to half a tile in 0.1 s. Another strike can hurt it immediately.
- A defeated enemy no longer moves, blocks or hurts. It plays the sprite state with the tag `die` once, if there is one, and disappears.
- The player does not start, respawn or enter a map inside of an enemy. See [Respawning](player.md#respawning).

What happens to the player is described in [Player setup and movement](player.md#damage).

## Drops

An enemy type has the same chances as a destructible tile for what a defeated enemy leaves. A placed enemy can follow them, drop nothing or have its own, see [Drops](objects.md#drops). A new type drops nothing.

Each enemy drops for itself at the moment of its defeat, also if it shares a trigger with others. An enemy that [returns](#placing-enemies) can drop again.

## Attacks

An enemy type has an ordered list of attacks, which can be empty. Edit them in **Configure Enemies… → Attacks**.

| Value | Content |
|---|---|
| `range` | The largest free distance between the two collision boxes at which the attack starts, 0.1 to 20 tiles. Unlike the senses, it does not depend on the size of the boxes |
| `cooldown` | 0 to 60000 ms from the end of the sequence |
| `sequence` | Up to 50 entries, at least one of them an action |
| Action | A sprite action, the damage in half hearts (0 to 40) and the contact areas by step ID, as for [items](items.md#item-actions) |
| Pause | 1 to 10000 ms |

- An enemy attacks only while it has noticed the player, and only if both are lined up horizontally or vertically. The first attack in the list that is in range and has cooled down starts.
- The enemy does not walk during the sequence. It turns to the player before each action, but not during it.
- A strike reaches only the player, by the collision box, and at most once per action. Walls and solid objects cover the player. Objects and other enemies are not hit.
- The player is hurt as by a touch and shifted in the direction of the strike. A strike that reaches an invincible player is used up.
- Damage does not interrupt the sequence. The defeat of the enemy, a respawn and a change of the map end it. It waits while the dialogue or the menu is open, while the next map is loaded and while the preview is paused.
- An attack does not start if one of its actions is missing, has the contact area of a deleted step, has no steps for the direction to the player, or holds art that cannot be shown. If the player is on a side without steps before a later action, the sequence ends.

In the editor:

- The animations are made in the sprite. An attack only combines them, so without an action in the sprite, the dialog leads there. A new attack starts with one action, and the last action cannot be removed.
- The preview plays the whole sequence in the chosen direction. Meanwhile the inspector keeps the selected entry.
- Contact areas are edited as for items, and a mirrored side is read-only.
- Hints tell that an attack has no contact area and never hits, that the enemy does not notice the player, and in which direction an attack does not start. They do not keep the enemy from being saved.
- After choosing another animation, the areas of the old one stay until they are moved or removed. This has to be done before saving.
- Broken links are marked at the entry, the attack, the tab and the enemy. Before a sprite is saved, `attackLosses` finds what the attacks of its enemies would lose, and the sprite dialog asks as for items.

`EnemyAttackValidation` in the backend refuses new links to missing actions and steps. A link that the same attack already had stays valid, so that it does not block other changes. `newBrokenLink` in `attackDraft.ts` has the same rule. `attackProblem` in `model/enemyAttacks.ts` finds broken links.

## Triggers

With **Sends trigger**, the defeat of a placed enemy fires a trigger ID of its map, to which [objects and events](objects.md) can listen. Several enemies can share an ID. An object and an enemy cannot, and the inspectors of both report it.

- The trigger is sent once, at the moment when the last enemy of the map with this ID is defeated. It does not wait for the `die` animation.
- For a [listener](objects.md#listeners) that waits for several triggers, it counts as one, however many enemies share it. Enemies with different IDs can be combined there.
- It is sent again when enemies are back and all with the ID are defeated again. Those that stayed defeated count as defeated.
- Leaving the map and respawning send nothing. So a door or a spawned chest that [resets](objects.md#reset-behavior) stays closed or away if its enemies never return. Choose the same moment for both, or a door that never resets.

## Placing enemies

The tab **Enemies** shows the enemy types of the project. The brush places the chosen type, and the other tools work as for objects. A placed enemy has a type, a cell, a start direction, a return setting, its [fight music](audio.md#fights-and-sound-events), and optionally a [trigger](#triggers) and its own [drops](#drops). Everything else belongs to its type.

- Select an enemy and set **Returns** in the Inspector to choose when it comes back after defeat. **On leaving the map** is the default for new placements. **On respawn** brings it back when the player respawns. **Never** keeps it defeated for the rest of the run. Enemies of the same type can have different settings.
- The upper left corner of the collision box is in the upper left corner of the cell. The [player](player.md#collision-box-and-walking-area) stands in the middle instead. So the sprite can reach over the cell.
- A cell has at most one enemy. Placing another one replaces it. An enemy cannot be moved to the cell of another one.
- Drag an enemy with the select tool to move it, or enter its position in the inspector.
- In a [story phase](story.md#editing-maps-in-a-phase), enemies can be added, moved, changed and removed without changing earlier phases. Enemy types are the same in all phases.
- The map and the inspector warn about an enemy whose collision box overlaps something solid or an NPC, or leaves the map. It is stored anyway. Solid is what the Collision tab shows.
- A map cannot be stored with a size that leaves an enemy outside.

Enemies are part of the map and are saved with it, see [Map editing and autosave](maps.md). `model/enemies.ts` holds the changes and the check for solid places, `enemies` the palette, the map layer and the inspector.
