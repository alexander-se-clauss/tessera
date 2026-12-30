# Triggers and object states

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

An action can fire a trigger ID. Objects send theirs from the `emitter` when they are touched, used, pushed, change their state or give their loot. Enemies send theirs when they are [defeated](enemies.md#triggers). The player touches an object by standing on it or by walking against a solid one. This counts once until the contact ends (`touchContacts.ts`). An object that is touched, used, pushed or triggered runs through its transitions with this condition, one step every 150 ms, until no new state follows (`StateRuns`). An object with "Collect" that starts a transition because of the action key, such as a chest, gives its loot once and stays on the map. Other collectibles disappear. The engine finds the listeners, which are objects and [events](#when-an-event-runs), on the current map.

## Listeners

A placed object listens to one or more trigger IDs of its map (`listener` in its properties: `triggerId` and `furtherTriggerIds`, read with `listenedTriggerIds`). It reacts when it has received all of them, in any order.

- Each object collects its triggers on its own. Repeated and other IDs do not count.
- A complete set is used up at once, also if the object cannot change at this moment. The next reaction needs all triggers again.
- A [reset](#reset-behavior) of the object also clears the triggers that it has received so far.
- Then one reaction follows: the object goes directly to a target state (`targetStateId`), follows its transitions "On trigger", or spawns (`spawns`).

An object that spawns is shown as usual in the editor. In the game, it is not there until then: it is not drawn, not solid and cannot be used. It appears at its place with its state, collision, interaction and loot. Later triggers do nothing, unless a reset has removed it again. An object without states can only spawn. An older listener of such an object makes it visible and passable, until its reaction is changed.

`isComplete` in `editor:preview/engine/completion.ts` is the only rule for "all are there". It also decides when a [group of enemies](enemies.md#triggers) sends its trigger. The callers decide who is a member and when this starts again.

## Transition rules

Each placed object has one rule for all transitions of its tile (`transitionRule` in its properties), also for those that the tile gets later: the condition, and optionally an item of the current map group (`requirement`), which is needed and, if chosen, used up once per run. If the player does not have it, nothing changes and no trigger is sent. The tile alone decides which state changes exist: a door that must not close again has no transition from Open to Closed. "On trigger" has no item, because the signal can arrive while the player is somewhere else. The object that sends the trigger can require it instead. An object or event reacts only once to the same cause (`TriggerChain`), so trigger cycles end.

Older objects have a rule for each transition instead (`transitionRules`, by transition ID), and possibly an item for "On trigger". These work as before until the rule of the object is changed, which replaces them.

## Reset behavior

Runs that are not finished when the map changes go to their last state. Depending on its reset behavior (`objectReset.ts`), an object goes back to how it was placed when the player leaves the map or its map group, or respawns: position, state, loot and all other properties, also if it was collected. Without a reset behavior, changes stay until the preview closes. Leaving a group resets the objects of all its visited maps. The inventory is not reset. Neighbors are always in the same group, so the player leaves a group only through a [warp](#warps) or by respawning at a checkpoint in another group.

Each placed object has its own setting, also if several share a tile. The default is **Never**, except for destructible objects.

### Destructible objects

The **Reactions** tab of a destructible tile has the reset behavior for all of its objects. It is **On leaving the map** unless another one is chosen, which includes walking to a neighboring map. After a reset, the object is intact, has all hit points and can be destroyed again.

The inspector starts with **Use tile default** and shows what that is at the moment. Such an object follows every later change of the tile. Any other choice, also the same one as the tile has, is kept for this object until **Use tile default** is chosen again. With **Never (destroyed only once)**, the object stays destroyed until the preview closes.

Objects that were placed before the tile had this setting follow the tile, whatever was chosen for them. The [data model](../architecture/data-model.md#reset-behavior-of-destructible-objects) explains why. A destructible object can come back on the cell where a [warp](#warps) arrives, which then blocks the arrival. Choose **Never** or **On respawn** for it.

### Destruction effect

A destructible tile can show a state of a sprite once when one of its objects is destroyed. **Destruction effect** in the **Reactions** tab chooses the sprite, the state and an offset of up to 512 px in each direction. Only states with frames are offered, also mirrored ones. Several tiles can use the same art with their own offsets. The preview shows the effect on the tile as in the game.

- The base frame of the sprite is in the middle of all cells that the object had, plus the offset. This is the same for every outcome, also if nothing is left.
- The effect changes nothing else. The outcome, the collision, the drops, triggers and sounds do not wait for it.
- It is shown for `damage` that uses up the hit points and for `destroy`, but not for a switch to the state of the outcome. It is shown again only after the object was reset.
- A sprite that is used cannot be deleted, and a used state must keep its frames. The message names the tilesets and tile groups. An effect whose art is missing anyway is left out in the game and marked in the tab.

## Drops

A destructible object can leave a heart or a pickup of 1, 5 or 10 rupees. The **Reactions** tab of its tile has a chance for each of them, in whole percent, and shows the rest as the chance for nothing. At most one of them is left. A field takes at most what the others leave of 100%.

**Drops** in the inspector changes this for one placed object. It is shown if the tile is destructible.

| Chances | Effect |
|---|---|
| Inherit | Follows the tile, also when the tile changes later |
| No drops | Never leaves anything |
| Custom | Replaces all chances of the tile. Starts with the current ones |

Drops have nothing to do with the loot of a chest, which belongs to its interaction **Collect**. The [data model](../architecture/data-model.md#drops) has the stored fields.

### In the game

- The pickup lies in the middle of what was destroyed. If something solid is left there, it lies in a cell beside it that the player can reach.
- It does not block, and it stays until the player leaves the map, also after a respawn on the same map. Coming back never brings it back.
- An object drops again only after its [reset](#reset-behavior).
- The player collects it by walking over it, without the action key. A heart restores one heart, up to the maximum. Rupees add their amount, up to the limit. The pickup is gone even if the player can take nothing of it.
- 1, 5 and 10 rupees look the same on the map.

## Tile definitions

States and transitions (only from which state to which) are defined per tile in the tileset dialog and stored only in the settings of the tile (`isStateful`, `stateDefs` and `stateTransitions` in `tileOverrides` of its group). `resolveObjectTypes` in `editor:model/objectSolidity.ts` adds them to the `config` of the object types in memory, so placed objects follow every change. The collision of an object with states is the one of its current state. In a state with `absent`, the object is not there: it is not drawn, not solid and cannot be used, but it still receives triggers. A door is an object with states.

## Editing rules

Drag an object with the select tool to move it with all its settings. It stays inside the map and does not move to a cell where another object starts. In a [story phase](story.md#editing-maps-in-a-phase), objects can be added, moved, changed and removed without changing earlier phases. The tile with its states is the same in all phases.

The object inspector (`ObjectInstanceEditor`) shows the states read-only, with a button that opens the tile in the tileset dialog (`tileIndex` of the dialog `tileset`), and edits the rules. Without a rule, the transitions never start (`ruledTransitions` in `editor:model/objectTransitions.ts`). Equal rules of an older object are shown as its single rule. Different ones, also "Never" for only some transitions, are read-only until **Use a single rule** replaces them with the first one. A saved item for "On trigger" is shown until it is removed. It offers only options that have an effect in the preview: an object with states sends on every state change, other objects when they are touched, used or pushed, and objects with "Collect" also when their loot is collected. Saved values that are no longer offered are kept and shown until they are changed. Loot and required items of objects and events use the same field (`ItemIdField`): items of the project are chosen by name, and an ID that the project does not define is marked as missing. See [the kinds of items](items.md#stored-item-actions). Older objects use the properties `firesTriggerId` and `respondsToTriggerId`, which the engine still supports.

## Events

The Events tab places only what has no other home: [Game Start](player.md#game-start), `warp`, `trigger`, `checkpoint`, `message`, [`sound`](audio.md#fights-and-sound-events), [Advance Story](story.md#advancing-the-story) and Game End (`EventsPalette`). Doors are objects with states, loot belongs to objects, and enemies have their own tab.

Older maps can contain events of the types `door`, `item`, `npc`, `custom`, `teleport` and `script`. They are still loaded, shown, edited and saved with their type. Without a warp destination, the inspector and the preview still use the saved `interaction`, so an old `door` or `item` event still checks its item and sends its trigger.

### When an event runs

The inspector offers this for Game End, checkpoints, messages, sounds, Advance Story (without the action key) and events with an interaction or a warp destination. It is stored in the properties of the event and read with `editor:model/eventActivation.ts`:

| Property | Meaning | Older events |
|---|---|---|
| `activation` | `on_interact`: one press of the action key in front of the event. `on_enter`: the player enters its cell, which counts once until the player leaves it. `on_trigger`: the event receives its triggers. `on_all_defeated`: the last enemy on the map is defeated, only offered for [sounds](audio.md#fights-and-sound-events) | `on_interact` |
| `listener` | The trigger IDs for `on_trigger`, in the same fields as for [objects](#listeners). With several IDs, the event waits for all of them | None |
| `oneTime` | The event runs only once | Every time |
| `resetBehavior` | When a used one-time event can run again, at the same moments as [objects](#reset-behavior) | `never` |

`EventActivations` runs all events of the preview and remembers the used ones. Only an action that succeeds uses up a one-time event. If the item is missing, the player can try again with the next press or after coming back. If several events are in a cell, the topmost one with this activation runs. The saved event never changes, so a new preview starts fresh.

An event with `on_trigger` runs wherever the player is, but only on the current map. Objects receive a trigger first, then the events. Every signal runs it again unless it runs only once. A warp that cannot start at this moment needs another signal.

### Checkpoints

See [respawning](player.md#respawning) for checkpoint behavior. Older checkpoint placements with an item or trigger interaction retain that behavior until the interaction is cleared.

### Messages

Place a Message for a sign, an instruction or an introduction, and write its plain text in the inspector (`properties.text`). A new message is a sign: the player reads it with the action key. For an introduction, let it run when the player enters the tile, for example the one of Game Start.

See [Dialogs](dialogs.md) for answers, gifts and trades, for messages of NPCs and chests, and for what the player can do while one is open.

### Game End

Place Game End on the goal tile and enter a victory message. An empty message shows “You won!” The event runs when the player enters the tile by default. To end the adventure after a boss fight, select “When it receives a trigger” and choose the enemy group's trigger ID on the same map.

The first victory stops play and shows the message. Restart begins a fresh run at [Game Start](player.md#game-start). Return to editor closes the preview.

### Warps

Place a Warp. The inspector shows its route (source, destination and direction) and when it runs. Choose **Edit destination** to open the current destination or start on the source map. Choose a map group (including **Ungrouped**) and a map, then click the arrival tile in the preview. Changing maps removes the previous tile selection. Choose **Save destination** to apply the selection or **Cancel** to discard it. To remove the destination, choose **Clear destination** and then **Save destination**.

A destination takes precedence over a legacy interaction. Clearing it restores that interaction. A newly configured warp defaults to activation on entry unless the event already has an activation setting.

The preview fades out and back in. Arriving on another automatic warp does not activate it until the player leaves the tile and comes back. Missing maps, failed loads and blocked destinations leave the player in place and allow another attempt.

#### Bidirectional warps

Turn on **Bidirectional** in **Edit destination** to travel both ways with one event. Warps are one-way by default.

Only the source event is stored, with `properties.bidirectional`. The return route is derived from it (`returnWarp` in `editor:model/warp.ts`), so it follows a new destination and is gone when the option is turned off, the destination is cleared or the event is deleted. It is never an event of its own.

In the Events tab, the destination map shows the return route on its arrival tile as a warp icon in a dashed frame, including unsaved changes. The Events list shows it as "Return to …". Selecting it in either place shows where it leads and how it is activated. It is read-only there. The map outlines a selected event, so the inspector tells its position only while that is scrolled out of view. **Open source warp** leads to the event that defines it. The brush, the eraser and the delete actions never change a return route.

If a placed event is on the same tile, the route is a small mark in the corner. The first click selects the event and the next one the return route. The inspector also links to the other one ("Also on this tile").

- The return route has the same activation as the source. If the source waits for a trigger, the player returns by entering the arrival tile, because a trigger only reaches events on its own map.
- After an arrival, a respawn or a start on one of its tiles, the way back runs only when the player has left the tile and enters it again.
- "Only once" and its reset behavior count for each direction.
- Placed events on the arrival tile stay as they are. A placed warp with the same activation replaces the return route. Any other placed event with the same activation runs first, and the return trip follows, after a message has been closed.
- If several return routes share a tile and an activation, the one of the oldest warp runs.

## Problems

The inspector of the Events tab lists what is broken in the whole project (`GameFlowSection`), including unsaved changes of the open map. A click opens the map and selects the event or object. The list follows from the current data, so a repaired entry disappears. The section is closed while there is nothing to repair, and opens with the first problem or if the events of a map could not be loaded.

| Group | Entries |
|---|---|
| Prevents Play | [Game Start](player.md#game-start) is missing, on a missing map, outside of its map, or in solid terrain |
| Warnings | A warp without a destination, or with one that is missing, outside of the map or blocked. A bidirectional warp whose return trip is blocked at the source or replaced by another warp. A Game Start on a solid object. An event or object that waits for a trigger that nothing on its map sends |

An arrival is reported as "depending on the game" if only an object or enemy is in the way, because they can move or disappear during play. `preview/gameFlow.ts` uses the collision code of the engine with the [placement and walking area](player.md#collision-box-and-walking-area) of the player. Without a player configuration, it does not report blocked cells. It does not check whether the player can reach a sender or solve a puzzle.

Play checks only the place where it would start. A valid "Test from here" position works although Game Start is broken, and an invalid one does not start.

## Preview limitations

**Gap:** The editor offers settings that the engine does not use:

- Movement patterns `patrol` and `bounce`, which are only shown if they were saved before
