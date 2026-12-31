# Tessera

Tessera lets game creators build a 2D tile world in the browser and play it in the same project.
The editor defines the world and its rules. The preview lets creators try those rules with a player.

## From project to preview

1. Create a project and import [tilesets](features/tilesets.md) for environments and objects.
2. Paint [maps](features/maps.md). A map group arranges neighboring maps on a grid.
3. Place [objects](features/objects.md). A tile defines the available states. Each placement can have its own rules for moving between them.
4. Import a [sprite](features/sprites.md), configure the [player](features/player.md) and choose an entry point.
5. Define [enemy types](features/enemies.md): how they move, notice the player and attack. Place them on the maps.
   Place [NPCs](features/npcs.md), characters that stand on the map, straight from a sprite. Signs, NPCs and chests can open [dialogs](features/dialogs.md).
6. Define [items and actions](features/items.md), then configure the [HUD and menus](features/hud-and-menus.md).
7. Play the project, check movement and interactions, then return to the editor to adjust the configuration.

## Shared concepts

A project owns the maps, assets and player setup. A tileset supplies reusable art and tile settings.
A sprite supplies frames for an actor. An item gives the player an action, and a binding selects how the actor performs it.
The HUD shows information during play. The item menu changes equipment during a preview.

The [practice room](practice-room/README.md) walks through a complete example with items and enemies.
The [village adventure](adventure/README.md) is a small game with portals, a checkpoint, a key, a boss and a victory.
[A village that changes](adventure/story.md) builds a story in three phases.
See [architecture](architecture.md) for how saved project data reaches the preview.

## Features

**Editor**
- Projects with create / load / delete
- Maps with configurable dimensions and tile layers (stored as JSON)
- Map groups — arrange maps on an overworld grid with neighbor traversal
- [Story phases](features/story.md): name the points of a linear story after the built-in Standard, and change NPCs, conversations, enemies and objects from one of them on
- Tile import: choose an image → select regions → assign them to tile groups → edit pixels, collision and animation
- Tileset group organizer for categorizing tiles
- Object types with custom sprites and collision data
- Map events placed on tiles (triggers, transitions)
- Player configurator: sprite selection, collision box, walking area, movement speed
- Player menu configurator: own icons and display options for the HUD
- Items with their own actions, contact areas and damage, and objects that react to them
- Enemy types with movement, senses, hit points and attack sequences, placed on maps. Their defeat can send a trigger
- NPCs from any character sprite, each with its own place, direction and conversation
- Dialogs with answers that can check, take and give items, and with gifts
- [Music and sound effects](features/audio.md): upload clips, choose the sounds of the project and play them in the preview

**In-browser game preview** (canvas, 160×144 viewport)
- Camera tracking, tile renderer, animated tile support
- Player entity with movement and collision
- Enemies that patrol, follow, attack and can be defeated
- NPCs that stand on the map, block the player and talk with the action key
- Object collision map
- HUD and menu renderer
- Screen transitions between connected maps
- Two item slots, an item menu and an optional view of all contacts
