# Data model

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

```text
user_account
└── project
    ├── map_groups
    ├── game_map ············▶ map_groups (optional, with grid position)
    │   └── map_event
    ├── tileset ·············▶ asset_import (optional)
    │   ├── object_type        (also belongs to project)
    │   └── tileset_tile ····▶ extracted_tile
    ├── enemy_type ·········▶ tileset (its sprite)
    ├── source_image
    ├── audio_clip
    └── asset_import
        ├── extracted_tile
        └── tile_group
```

Solid lines are parents whose deletion also deletes the children in the database. Dotted arrows are other references.

- **`game_map`**: Contains its tile layers, placed objects, placed enemies and NPCs as JSON.
- **`map_groups`**: Arranges maps on a grid (`grid_col`, `grid_row` on the map). At most one group per project is the overworld, and each cell holds at most one map. The service checks both rules, and unique indexes stop simultaneous requests. Both answer 409. The only stored designation is `map_groups.is_overworld`. Project responses derive `overworldGroupId` from that flag. Project settings ignore the ID sent by older clients.
- **`map_event`**: Has its own table and endpoints, unlike placed objects.
- **`object_type`**: Template for placed objects. Its ID is a UUID.
- **`enemy_type`**: Template for placed enemies: a character sprite and a configuration with collision box and speed. Its ID is a UUID. Its [attacks](../features/enemies.md#attacks) refer to actions and steps of the sprite. Settings that were added after a type was stored are missing in its configuration.
- **`audio_clip`**: Uploaded music or a sound effect (`kind`). Its ID is a UUID. Settings refer to a clip as `custom:<id>`, or as `bundled:<id>` for one that the frontend ships. `AudioClipReferences` in `backend:editor/audio` finds the settings that use a clip. Everything that stores such a reference must implement it, because a clip in use cannot be deleted (409).
- **`tileset`**: Represents both environment tilesets and character sprites, distinguished by `asset_type`.

## Data stored as JSON

These columns are `jsonb`. The converters in `backend:editor/model` read and write them as a whole.

| Table | Columns |
|---|---|
| `project` | `entry_point`, `player_config`, `equipment`, `hud_settings`, `sounds`, `story` |
| `game_map` | `layers` (with all tile cells), `objects`, `enemies`, `npcs`, `phases`, `spawn_point` |
| `map_event` | `icon_tile`, `properties` |
| `object_type` | `config` |
| `enemy_type` | `config` |
| `tileset` | `metadata`, `tile_map`, `editor_groups` |
| `asset_import` | `metadata` |
| `extracted_tile` | `source_occurrences` |
| `tile_group` | `tile_refs`, `metadata` |
| `tileset_tile` | `metadata` |

The database does not check references inside JSON:

- A tile cell refers to `tilesetId` and `tileIndex`.
- A placed object refers to `objectTypeId`.
- A placed enemy refers to `enemyTypeId`. It stores its cell, start direction, optional trigger ID, when it returns after defeat (`returns`), and optionally its fight `music` and `isBoss`. A map that is saved without the list `enemies` keeps the stored ones.
- An NPC (`npcs`) refers to `spriteId`, a character sprite of the project. It also has a UUID that is unique on its map and stays the same when the NPC changes, a cell on the map, a direction (`facing`, down if it is missing), and optionally the ID of the event that it says (`messageId`). This has to be a `message` event of the same map. An ID without an event is accepted, because a deleted message must not prevent saving the map. Several NPCs can use the same sprite. A map that is saved without the list keeps the stored ones. NPCs are independent of events with the type `npc`.
- The project entry point refers to `mapId`, with a cell and an optional direction (`facing`), and the player configuration to `spriteId`.
- The editor saves the entry point and the player configuration through separate endpoints (`/api/projects/{id}/entry-point` and `/player-config`). Another tab with an older project therefore cannot reset the other setting. `PUT /api/projects/{id}` replaces all settings except the equipment and the HUD, and is not used by the frontend.
- The named [story phases](../features/story.md#storage) of the project are in `story`. The built-in phase Standard is not stored.
- An event or an answer that advances the story refers to its source phase, see [Advancing the story](../features/story.md#advancing-the-story).
- Items, action sets and the loadout of the player refer to each other and to sprites, see [Stored item actions](../features/items.md#stored-item-actions).

- The dialog of a message event refers to items of the project and to checkpoint events, see [Dialogs](#dialogs).

An object type cannot be deleted while a map contains such an object, neither directly nor together with its tileset. A state of a tile or of an object type cannot be removed while an object refers to it, neither directly nor together with the tile or its group. In all cases, the API answers 409 and names the maps (`ObjectTypeUsage`).

An enemy type cannot be deleted while it is placed on a map, and a sprite cannot be deleted while an enemy type uses it. The API answers 409 and names the maps or the enemy types (`EnemyTypeUsage`). A sprite can also not be deleted while an NPC uses it. The answer is 409 with the names of the maps (`NpcUsage`). The same applies while other sprites use its image in [parts](#parts-of-sprites) (`SpritePartUsage`).

**Gap:** Deleting an environment tileset through the API leaves the references of tile cells behind. Every later save of a map that uses it then fails with 404. The UI only offers [sprite deletion](../features/sprites.md).

`map_event.object_type_id` is no longer used, because objects are stored in the map. The API rejects a value with 400. Events from before that keep their stored value.

## Dialogs

A `message` event shows `properties.text`. With the optional `properties.dialog`, it shows this dialog instead. Older messages need no change.

```text
dialog  { entryId, nodes: [node] }
node    { id, text, choices?: [choice], exchange }
choice  { id, label, fromPhase?, exchange }
exchange: nextId?, failureId?, requests?: [item + { action }], rewards?: [item],
          requires?: { itemId?, checkpointId?, minRupees? }, cost?
item    { itemType, itemId?, amount }
```

- The values of `exchange` are stored directly in the choice or in a node without choices. A node with choices has none of them. Without a target (missing or `null`), the dialog ends.
- Node IDs are unique in the dialog and choice IDs in their node. They stay the same when the text or the order changes. The order of nodes and choices is the one of the author.
- `rewards` and `requests` are ordered, with up to 20 entries each. A request can `check` ownership or require a `handover`. Requests, `requires` and `cost` are conditions: if one is not met, the dialog goes on with `failureId`, or ends without it. The rewards of an answer or of a node with conditions can fail, too. A node that has only rewards cannot fail.
- A node together with its choices has either checks (`check` requests or `requires`) or `rewards`, and an exchange with `rewards` has no `nextId`. A `handover` and `cost` are payments and allowed next to both. Older dialogs can break these two rules. They are still played, and `MapEventService` accepts them as long as the stored dialog does not change.
- Amounts are whole numbers from 1 to 9999 for `rupee`, `small_key`, counted `custom` quest items and the reward-only `heart` and `heart_container`. For `equipment`, `map`, `compass` and `boss_key`, the amount is always 1. Only custom items and equipment take an ID, required for both. Equipment references follow the project item rules below.
- A positive legacy `cost` cannot accompany a rupee handover. Other legacy checks can coexist with requests.
- `requires` only checks, and all of its values must be met. `cost` is the number of rupees that the player pays and must have. The editor stores new ones as `requests`, except for the checkpoint.
- `itemId` is the ID of an item of the project, and `checkpointId` the ID of a `checkpoint` event on any map of the project. Deleting the item or the checkpoint is allowed. The event can still be saved with the reference it already had, but the requirement is never met. A new reference must exist.
- `fromPhase` is the phase from which a successful answer advances the story: the ID of a named phase, or `standard`. A new one needs a phase that follows it. Like other references, a stored one is accepted after it has lost its next phase.
- From every node, the player must be able to reach an end whatever the checks answer. A choice or node that can fail is only a way out if both of its targets are.

`DialogValidation` checks this when an event is saved and answers 400 with the step and the answer. `editor:model/dialog.ts` has the same rules for the editor and the preview, except for the references. `draftProblems` adds the rules for the places of checks and rewards, which the preview does not need. The preview ignores a stored dialog that breaks any other rule and shows the text (`PreviewMapLoader`).

## Drops

`drops` are the chances of what a destroyed object or a defeated enemy leaves. Chests and other collectibles have their own reward (`lootType` in the interaction), which has nothing to do with it.

```text
drops  { heart, rupee1, rupee5, rupee10 }
```

| Place | Meaning |
|---|---|
| `tileOverrides` of a tile group, next to the states of the tile | Default for all objects of the tile |
| `config` of an enemy type | Default for all enemies of the type |
| `properties` of a placed object, and a placed enemy | Replaces all four chances for this one. Missing or `null` follows the current default, and four zeros drop nothing |

- All four chances are required. They are whole percentages from 0 to 100 and add up to at most 100. The rest is the chance for nothing. Other amounts of rupees do not exist.
- Without any `drops`, nothing is left. Projects from before have none.
- `DropValidation` checks every place, also in each story phase, and answers 400. `dropProblem` in `editor:model/drops.ts` has the same rules for the editor.
- `effectiveDrops` finds the chances of a placement. `rollDrop` rolls once and returns one heart, one pickup of 1, 5 or 10 rupees, or nothing.

## Reset behavior of destructible objects

The values are `never`, `on_room_exit` (the map), `on_group_exit` and `on_respawn`. `ResetBehaviorValidation` checks the first two places, also in each story phase, and answers 400.

| Place | Meaning |
|---|---|
| `contactReactions.resetBehavior` in `tileOverrides` of a tile group | Default for all objects of the tile. Missing means `on_room_exit` |
| `resetOverride` in `properties` of a placed object | Replaces the default for this one. Missing or `null` follows the current default |
| `resetBehavior` in `properties` of a placed object | Only for objects that are not destructible. Missing means `never` |

Before the tile had a default, the inspector stored `resetBehavior` for every object that was changed, also without a choice. That value cannot be told apart from a deliberate one, so it is ignored for destructible objects. Older projects therefore follow the default without a migration, whatever is saved first. `effectiveResetBehavior` in `editor:model/resetBehavior.ts` is the only place that decides, for the inspector and the preview.

## Destruction effects

`contactReactions.destructionEffect` in `tileOverrides` of a tile group is `{ spriteId, stateId, offsetX, offsetY }`. Missing or `null` means no [effect](../features/objects.md#destruction-effect). Older tiles have none and need no migration.

The reference is inside JSON, so the database does not protect it. `DestructionEffects` in the backend does:

- When groups are saved, a new reference needs an [effect sprite](#categories-of-sprites) of the same project and a state with frames, its own or those of its mirror source. A reference that the tileset already has is accepted, also if it is broken. Otherwise, it would block all other changes. If it still uses a character sprite, the number of tiles with it cannot grow.
- Deleting a used sprite is a conflict (409). So is saving a sprite if a used state loses its frames, its mirror source or itself.

## Placements of story phases

`objects`, `enemies` and `npcs` of a map are the built-in [story phase](../features/story.md) Standard. `phases` has what the named ones change:

```text
[{ phaseId, objects: edits, enemies: edits, npcs: edits }]
edits: { added: [placement], changed: [{ id, fields }], removed: [id] }
```

- To get the map of a phase, apply the edits of all phases up to this one in the order of the story. `MapPlacements` does it in the backend and `resolveMap` in `editor:model/phases.ts` in the editor. Both must follow the same rules.
- `fields` has only the changed fields. `null` sets a field to nothing. `x` and `y` are always sent together. The keys of `properties` are changed one by one, and `null` removes one.
- IDs are unique for each kind on the map, over all phases. A map with phases needs them, although older maps can have duplicates.
- `PhaseValidation` checks every phase after each change of the map and answers 400 with the phase and, if known, the cell. `findPhaseConflicts` finds the same problems with places in the editor. Two placements that already share a cell in Standard are accepted.
- The phases are saved with the whole map, so the version of the map protects them from outdated tabs. A map that is saved without `phases` keeps the stored ones.
- The rules above for deleting object types, states, enemy types, sprites and audio clips also count what only a phase uses. `MapPlacements.everywhere` finds it.

## Map layers

A map has one layer per type: `background`, `object`, `foreground`, `collision` and `event`. `MapService` rejects duplicate types and adds a missing `object` layer. The other four are required. Placed objects are stored in `objects`, and events in `map_event`. The `object` and `event` layers are therefore normally empty. The `object` layer can still hold tiles, which the editor turns into objects when they are selected.

## Flyway

Migrations are in `backend/src/main/resources/db/migration`. Spring Boot's own Flyway integration is disabled (`spring.flyway.enabled=false`). `FlywayConfig` runs the migrations and makes JPA wait for them. Hibernate then only validates the schema (`ddl-auto=validate`).

Migrations are read from the source folder and the classpath. Identical copies count as one.

## Legacy tilesets

V3 used `environment` as the default asset type. The entity expects `ENVIRONMENT`. Compatibility with tilesets created before V3 is unverified.

## Categories of sprites

`category` in `tileset.metadata` of a sprite is `character` or `effect`. Missing means `character`, so sprites from before there were categories need no migration. The asset type is `character` for both.

- `SpriteReferences.requireCharacters` rejects an effect sprite for the player, enemy types and NPCs. `DestructionEffects` rejects a character sprite for new destruction effects.
- A sprite cannot become an effect while the player, an enemy type or an NPC uses it, or a character while a destruction effect uses it (409).
- Parts, held art and icons accept both categories.

## Parts of sprites

The states and actions in `tileset.metadata` of a sprite can combine pictures (`SpritePart` in `editor:model/spriteActions.ts`). A part is `{ spriteId, frame, offsetX, offsetY, order, flip, flipY }`. Without a `spriteId`, it is cut from the sheet of the sprite itself. `order` is `front` or `back`, and later parts are in front of earlier ones.

- A frame of a state has `parts`, and `placeX` and `placeY` for its own picture. All are optional.
- A step of an action has its first part in `held` and the others in `parts`. Metadata from before there were several parts is therefore still valid, and needs no migration.
- `SpritePartValidation` checks the number of parts, their offsets and that their sprites belong to the project. A reference that the sprite already has is accepted, also if it is broken.
