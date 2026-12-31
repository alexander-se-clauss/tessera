# Preview engine

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

The engine is in `editor:preview/engine`. It is plain TypeScript and does not use React.

## Start and data from the editor

`usePreviewLauncher` starts the preview when there is an entry point, a player configuration with a sprite and at least one environment tileset. The spawn point of the open map ("Test from here") has priority over the project entry point until it is cleared in the context menu of the map. Play decides this before it opens the map of the entry point, so a spawn point there does not count. The preview does not start at an [invalid position](../features/objects.md#problems). Restart is not offered while the project entry point is invalid.

`GameOverlay` then loads the images and creates the `GameEngine`. `runtimeTiles.ts` decides where each tile image comes from and which tile size the map has, and `collisionMetadata.ts` creates the hitboxes and finds the water tiles. Both are pure functions. The engine uses only `editor:model` and its own files, nothing from the dialogs (`editor:assets`, `editor:sprites`). The sprite types and the reading of a sprite from its tileset are therefore in `model/sprite.ts`:

| Data | Source |
|---|---|
| Map | Current `draftMap`, including unsaved changes |
| Events, object types, tilesets, map groups, places of all maps | RTK Query |
| Tile images | Cut out of the composed image without blocked colors and deleted pixels |
| Tile hitboxes | Group settings and tile overrides of each tileset (`buildTileHitboxMap`) |
| Player sprite | Sprite image after removing the blocked colors |
| Player configuration | Speed, swim skill, collision box, walking area, invincible time, push duration for all blocks of the project |
| Enemy types | Sprite image like the one of the player, speed, collision box, movement, senses, attacks and settings for the fight of all types of the project, because neighboring maps are loaded later |
| Events of all other maps | Loaded with `fetch` before the start (`loadEventsOfMaps`), for the return routes of [bidirectional warps](../features/objects.md#bidirectional-warps). They exist even if the map of the warp was never loaded |
| Story phases | Names and order of the project. The phase that the editor shows is not used |
| Token | For loading neighboring maps |

If the sprite of the player or an enemy or the composed image of a tileset cannot be loaded, `GameOverlay` shows an error with "Try again" instead of the game. Single tile images that fail are not drawn, and neither are items, NPCs and [visual effects](#visual-effects) whose sprite fails. It shows the same error if the events of the other maps cannot be loaded, because return routes would be missing.

These values are read once. Later editor changes do not affect a running preview. The engine works on a copy of the map, so gameplay never changes editor data.

If the first tileset has a different tile size than the map, `GameOverlay` uses the tileset's size. **Gap:** Neighboring maps loaded later keep their own size.

`standingPosition` in `editor:model/walkingArea.ts` decides where the player stands on a cell. Start, warps, checkpoints, respawns and the check of `gameFlow.ts` all use it. See [collision box and walking area](../features/player.md#collision-box-and-walking-area).

## Ending a run

`GameEngine.finishRun` freezes simulation, cancels pending travel and reports the first outcome to `GameOverlay`. After a death, only the `die` state of the player goes on (`PlayerEntity.playOnce`), and the outcome is reported after its last frame. Without frames, it is reported at once. A `game_end` event passes its plain-text `properties.victoryMessage` to the victory outcome. After death, Respawn resumes the same engine and applies [respawn rules](../features/player.md#respawning). Restart after death or victory disposes the engine and creates a new one from the project entry, loading the start map and its events if the test began on a different map. The editor keeps its test override.

## Main loop

`GameEngine.loop` runs once per `requestAnimationFrame`. It calls `update(dt)` and then `render()`. `dt` is limited to 0.1 s. While paused, only rendering continues.

`update` handles the first matching case:

1. **Dialogue open:** the `DialogueSession` gets all presses until its last text is closed. Everything else stands still. A text that opens during a tick ends this tick and drops its presses. The tick that closes it does not go on with the game either. A key that has selected an answer moves the player only when it is pressed again.
2. **Menu open:** the menu gets all presses. Nothing moves, also no screen transition. Only a player who has not walked yet is animated.
3. **Screen transition active:** advance it.
4. **Pushed block sliding:** move the block and the player behind it by the same distance, also when the key is released. The player shows the push animation, or walks without one. The way is divided into steps of at most 20 ms. Enemies go on. In each step, collectibles, touched objects and hazards are checked. A player who respawns, or who meets something that became solid since the start, no longer follows. The block goes on to its target alone, unless it is reset.
5. **Neighboring map loading:** only animate the player and the enemies.
6. **An action runs** (`ActionRunner`): the player keeps the position and the direction, and all presses are dropped. The time of the action goes on, and collectibles, touched objects and hazards are checked.
7. **An enemy shifts the player:** move the player on, and drop all presses. Collectibles, touched objects and hazards are checked. This comes before a running action, which the damage has ended.
8. **Otherwise:** move the player, then check map borders, collectibles, touched objects, the interaction key, the slot buttons and hazards. A press of a slot button in any other case is dropped.

In cases 4, 6, 7 and 8, the enemies move after the player. A touch is checked before and after that, because both can walk against each other. A shift also goes on in case 4.

`render` draws the background, objects, player with enemies and foreground, [visual effects](#visual-effects) and contact cues, followed by the menu, the dialogue, the HUD and the pause overlay. During a screen transition, it draws both maps in the same way. The canvas is 160×144 px, with the top 16 px used by the HUD. `GameOverlay` scales it by whole numbers. The dialog frame stays on this canvas. `DialogueBox` measures and draws the text on a transparent canvas at device resolution, using the same logical coordinates at every scale. Resizing leaves the session and its page boundaries intact.

See [dialogs](../features/dialogs.md), [item execution](../features/items.md), [player controls](../features/player.md) and [object triggers](../features/objects.md).

## Observing a game

Tests and tools play and watch a game from the outside, without the private members of the engine. The contract is in `observation.ts`:

- **Time.** `GameEngine.step(seconds)` advances the game by one frame. The loop calls it, too, so there is only one way through the rules. An engine that was not started is advanced by nothing else. With the same steps, keys and answers of the server, and a fixed `random` where chance matters, a game always goes the same way.
- **Input.** The keyboard, as for the player. What a scenario needs besides that is placed on the map: a lever, a hazard, a warp.
- **State.** `GameEngine.observe()` returns what can be seen right now. It is a copy, so nobody can change the game with it. Add a field when a scenario or tool needs one, for something the player could notice and not for how the engine keeps it.
- **Events.** `GameEngineApi.onEvent` reports what happens in the order of the rules. The preview does not use it.

`startScenario` in `engine/__tests__/harness/scenario.ts` puts this together for tests. Its frame moves the player by exactly one pixel. A player who walks against the border leaves the map, so keep the outer cells of a scenario free. `createEngine` still hands out internals for the tests that have not been moved.

## Classes

| Class | Responsibility |
|---|---|
| `GameEngine` | Loop and order of the steps in a tick, owner of the current map and its objects, sends triggers to the objects and events of the current map, loads the next map and changes to it |
| `interactions` | What the action key does with the object in front of the player, or else that it uses the event there |
| `EventActivations` | Which event runs with the action key, when the player enters its cell or after a trigger, its effect, and which one-time events are used up |
| `ObjectLifecycle` | How the placed objects of the loaded maps begin, change with a story phase, are removed and come back, and which maps reset when the player leaves one. Changes only the objects. `GameEngine.resetMaps` ends what a reset object was doing and reports the reset |
| `ObjectTriggers`, `StateRuns` | How objects react to triggers and to being touched, used or pushed: state changes, spawning and the triggers that they send |
| `ReceivedTriggers` | Which triggers an object or event has received while it waits for others |
| `hurtReaction` | Shared shift settings after damage. `GameEngine.hurt` is the only way to hurt the player, with a direction for a shift |
| `hazards`, `collectibles` | Which hazard hurts the player or which object is collected in a tick, and the effect on health and inventory |
| `touchContacts` | Which objects the player touches, and which of these contacts are new |
| `mapObjects` | Type, presence and cells of placed objects, shared by the rules |
| `Actor` | Something with a sprite that walks on the map: position, movement up to an obstacle, collision with the map, walk and idle animation (`editor:model/spriteAnimation.ts` finds the state) or the step of an action (`actionStep`). Its position is the upper left corner of its walking area, which stops at terrain, solid objects and the border. For enemies, it is the same as the collision box. `tileX` and `tileY` are the cell of its center. Its `blockers` are other actors that it cannot walk through, compared by the pixels of the collision boxes (`boxes`). It knows neither keys nor the player configuration. The idle animation plays only until the first movement. After that, a standing actor keeps the last frame |
| `PlayerEntity` | The `Actor` that the keyboard moves, with invincibility, pushing and swimming. `playOnce` replaces every animation by `die` or `drown`. While the player walks against a solid object, a cell of the collision layer or a tile with a hitbox, the `push` state of the direction plays. Without one, the walk animation plays. A player who stops pushing stands on the first walk frame of the direction. The border of the map does not count as an obstacle |
| `EnemyEntity` | An enemy on the current map, an `Actor` that the border of the map blocks, with its hit points and the end after the defeat. The engine creates it from the placed enemy with every visit and every respawn. Enemies and the player are drawn by the lower edge of their collision boxes |
| `NpcFigure` | The picture of an NPC: the idle pose of its direction, drawn in order with the player and the enemies. The engine creates the figures once per loaded map, and again when a story phase changes the map. An NPC without a usable image is not drawn, but still blocks |
| `EnemyBehavior` | Decides between the own movement of an enemy, the reaction to the player and the way back. It knows the player only as a `Quarry`: distance, view and touch. `Approach` goes to a place in four directions, `clearView` finds out what hides the player |
| `EnemyAttacks` | Chooses the attack of an enemy and runs its sequence of actions and pauses, with the cooldowns. It knows the player only as an `Attacker` sees them: side and distance. The engine decides in `strikePlayer` what a step reaches |
| `enemyMovement` | What an enemy without another goal does: stand, wander or patrol. It asks a `Walker` for room and steps and gets the random numbers from the engine |
| `DefeatedEnemies` | Which placed enemies stay away, and until when. The map itself does not change |
| `PlayerState` | Health and inventory. Keys, dungeon maps and compasses belong to a map group, equipment and custom items to the player. `ownedItems` decides what the player has, also for requirements. `equipment` only says which of them are in the slots. Custom items are told apart by their ID |
| `StoryProgress` | The current [story phase](../features/story.md#in-the-game) of the run, for all maps. `GameEngine.advanceStory` is the only way to the next one: the caller names the phase that it expects, and nothing happens if the story is in another one. `GameEngine.followStory` brings the maps to it at the end of the tick, so no rule sees a part of the change |
| `phaseChange` | The difference between two phases of a map: changes the objects of the game in place and lists what happens to the enemies |
| `ActionRunner` | Runs one resolved action on the time of the simulation and reports every step that was active in a tick, also in a long frame, and the time that is left after the end. It knows neither keys nor items nor the player, so items and attacks of enemies use it |
| `Strike`, `actionReach` | What a running action reaches, and each target only once. Objects stand on cells and can cover, actors have a box in pixels and never cover |
| `ContactResponses` | What an object does when it is reached, found by contact tag. Keeps the hit points of the placed objects, which start with those of the tile and exist only while the preview runs. A reset restores them. It destroys an object by damage or at once, and reports that once until the reset. An object in its outcome state cannot be destroyed |
| `LootDrops` | The pickups that destroyed objects and defeated enemies have left on the current map, and where they lie. `GameEngine.dropLoot` rolls once per destruction or defeat, with the [chances](data-model.md#drops) of the placement. They are not placed objects, so they do not block, and no reset touches them. `enterMap` removes them. `GameEngine.collectLoot` takes them away before it gives the reward, so each one counts once |
| `ContactCues` | Short pictures for a hit with an effect and for something solid that does not react, and object blinking and timed color inversion for damaged actors. Without influence on the game |
| `VisualEffects` | The [visual effects](#visual-effects) that are shown at the moment. Without influence on the game |
| `CombatOverlay` | Optional view for creators ("Show contacts" in the preview): both boxes of the player, the boxes of objects and enemies, the ranges of enemies, the authored area of the last strike of the player and of each enemy with its reachable and covered parts, and its outcome. Only reads `Strike` and the outcomes, and is not saved |
| `equipmentSlots`, `ItemMenu` | Owned items and the two slots: start, pickup, assignment, use, and what the button of a slot does right now. `ItemMenu` has the selection in the menu, without drawing. In a project without items, it shows demo items (`demoItems`) with slots of their own until the player picks up a real one. They never get into the inventory |
| `InputHandler`, `controls` | Keyboard state, and all keys |
| `PreviewMapLoader` | Loads neighboring maps and caches them, as they are saved and as they are in the game. `ObjectLifecycle` prepares their objects. `enterPhase` brings all of them to a [story phase](../features/story.md#changes-in-play), with `resolveMap` like the editor. Maps that are loaded later start in it. Closing the preview cancels its requests |
| `Camera` | Follows the player within the map borders |
| `CollisionMap` | Hitboxes from tiles and the collision layer, and the cells of the NPCs. Movement, map entry, respawn places and pushed blocks use all of it. Strikes and the view of enemies use `getTerrain`, without the NPCs. An NPC that a story phase places where somebody stands is left out until its cell is free |
| `WaterCells` | The cells of each loaded map with painted water. `GameEngine.checkWater` compares them with the current tile after every movement and starts the [drowning](../features/player.md#water). The enemies and objects go on meanwhile |
| `ObjectCollisionMap` | Cells blocked by solid objects, rebuilt when objects change. An object that becomes solid where the player stands does not block until the player has left it (`Actor.move`). The Collision tab uses the same rules from `editor:model/objectSolidity.ts` |
| `planBlockSlide` | Decides where a pushed block slides to and how long it takes. The block moves only as many cells as the player can follow. The time per tile is `pushDuration` of the player configuration |
| `TileRenderer`, `AnimatedTileTracker` | Draw tile layers and select animation frames |
| HUD and menu modules | [Display and input responsibilities](../features/hud-and-menus.md#preview) |
| `DialogueSession` | The conversation of an object with "Talk" or of message events: pages, selected answer, branches of a [dialog](data-model.md#dialogs), when its gifts are given, and the dialogs that wait. `dialogChecks.ts` and `inventory.ts` check, take and give the items |
| `DialogueBox` | Breaks the texts of the session into lines and draws the visible ones |
| `mapCrossing` | When the player leaves the map, and where and whether the next map can be entered |
| `screenTransition` | Start, progress, camera and player position of the slide between two maps |

## Drawing sprites

`editor:model/actionDrawing.ts` draws the steps of actions and frames with parts for the editor and the game, and the other frames of sprites in the game.

- **Places.** `resolveSpriteAction` and `placeFrame` have already reflected everything, including the parts (`placePart`). A `PlacedFrame` says where a frame is relative to the base frame and how it is flipped.
- **One frame.** `drawPlacedFrame` draws it on whole pixels.
- **Several frames.** `drawParts` draws a list of placed frames with their images, from back to front. `drawFrame` builds this list from a frame and its [parts](../features/sprites.md#frames-with-parts), and `drawActionStep` from the pose and the held art of a step. Parts without a usable image are left out. The [rules for actions](../features/sprites.md#actions) say what a step shows.

## Visual effects

A visual effect shows a state of a project sprite once at a place in the world. `VisualEffect` in `editor:model/visualEffects.ts` refers to it by sprite ID and state ID, with an offset in pixels. `GameEngine.playEffect` starts it.

- **Art.** `effectFrames` takes exactly the state with the ID, or the frames of its valid mirror source. Unlike for actors, no other state replaces a missing one: the effect is left out. The sheets are shared with items and NPCs (`loadSpriteImages`), including the ones that only parts are cut from (`withPartSprites`).
- **Place.** The origin plus the offset is the upper left corner of the base frame. Both are copied at the start, so nothing that happens later moves the effect.
- **Destroyed objects.** `ContactResponses` takes the bounds of all cells before the object changes and passes them to `onDestroyed`, which runs once until the reset. `VisualEffects.playOn` centers the base frame on them (`effectOrigin`, also used by the editor). The drops use the same bounds. `GameOverlay` loads the sheets for the tiles of all object types, so the effects of later maps are ready.
- **Time.** Every effect has its own time and ends after the duration of its last frame. The time stands still in dialogs, the menu, a pause, a warp fade and after the end of a run.
- **Layer.** Above the foreground, below the contact cues and the HUD, clipped to the playfield. The latest effect is in front.
- **End.** All effects are gone when a slide to another map starts, on the arrival on another map, after a respawn and when the engine stops. A warp within the map keeps them.

## Sound

`GameAudio` in `editor:preview/audio` plays the sound of one run with Web Audio. `GameOverlay` creates it with each start and disposes it with the engine. It gets references of clips and knows neither React nor the rules of the game. None of its methods waits or throws, and without Web Audio it does nothing.

- There is one `AudioContext` per run, with one volume for the music and one for the effects. Pause and hidden tabs suspend it, so everything goes on where it was. Every key and click tries to resume it, because browsers block sound before the first one.
- The engine only reports what happens (`GameSounds` in `engine/types.ts`): what can have a sound (`play` with a cue), which enemies fight, which sound event runs, and when a run ends or begins again. `GameSoundtrack` decides [what plays](../features/audio.md#fights-and-sound-events).
- `GameOverlay` tells it the music of the area at the start and in `onMapChange`, and loads the effects of the sound events on that map. All other effects are loaded at the start, because an effect that is not ready within `MAX_EFFECT_DELAY` is dropped.
- `playMusic` does nothing for the song that is already requested. Another one fades out for `MUSIC_FADE` and continues if it is requested again before it ends. A song that is loaded after another one was requested is dropped.
- `playEffect` drops an effect that takes longer than `MAX_EFFECT_DELAY` to load. `preloadEffects` avoids this. At most `MAX_EFFECTS` play at once.
- Files are loaded with `fetch` and the asset cookie. A failed one is not requested again in this run. Only the last few songs stay decoded, because they need much memory.

## Changing maps

When the player walks over a border, the engine asks `/api/map-groups/{id}/neighbors` for the next map. It loads that map and its events with `fetch`, not RTK Query, so it sees the last saved state. Loaded maps are cached with their runtime changes until the preview closes. The border blocks the player without a group, a grid position or a neighbor, and when the entry position on the next map is outside of it, solid or inside of an enemy. If the player dies or is shifted by an enemy while the next map is loading, the crossing is cancelled.

A warp stores `properties.destination` as `{ mapId, x, y }` in tile coordinates. The preview loads the target map and events by ID and checks the arrival with the same collision rules as a border crossing. Simulation pauses during loading and the fade. At full black, travel to another map uses the same exit resets, inventory scope and respawn entrance as a border crossing. Travel within a map moves the player and camera without resetting the map or changing its entrance.

Checkpoint activation records a reference to the cached runtime map and a pixel position in the current engine. Respawn checks the destination after restoring objects and enemies. The checkpoint never changes editor data or the project entry point. See [respawning](../features/player.md#respawning).
