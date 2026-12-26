# Triggers and object states

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

An action can fire a trigger ID. Objects send theirs from the `emitter` when they are touched, used, pushed or change their state. Enemies send theirs when they are [defeated](enemies.md#triggers). The player touches an object by standing on it or by walking against a solid one. This counts once until the contact ends (`touchContacts.ts`). An object that is touched, used, pushed or triggered runs through its transitions with this condition, one step every 150 ms, until no new state follows (`StateRuns`). An object with "Collect" that starts a transition because of the action key, such as a chest, gives its loot once and stays on the map. Other collectibles disappear. The engine finds listeners on the current map and changes their state or makes them appear. A listener with a target state goes directly to it.

## Transition rules

Each placed object has its own rules for the transitions of its tile (`transitionRules` in its properties, by transition ID): the condition, and optionally an item of the current map group (`requirement`), which is used up once per run. Without it, nothing changes and no trigger is sent. An object changes only once because of the same event, so trigger cycles end.

## Reset behavior

Runs that are not finished when the map changes go to their last state. Depending on its reset behavior (`objectReset.ts`), an object goes back to how it was placed when the player leaves the map or its map group, or respawns: position, state, loot and all other properties, also if it was collected. Without a reset behavior, changes stay until the preview closes. Leaving a group resets the objects of all its visited maps. The inventory is not reset. **Gap:** Neighbors are always in the same group, so the player cannot leave a group yet.

## Tile definitions

States and transitions (only from which state to which) are defined per tile in the tileset dialog and stored only in the settings of the tile (`isStateful`, `stateDefs` and `stateTransitions` in `tileOverrides` of its group). `resolveObjectTypes` in `editor:model/objectSolidity.ts` adds them to the `config` of the object types in memory, so placed objects follow every change. The collision of an object with states is the one of its current state. In a state with `absent`, the object is not there: it is not drawn, not solid and cannot be used, but it still receives triggers. A door is an object with states.

## Editing rules

The object inspector (`ObjectInstanceEditor`) shows the states read-only, with a button that opens the tile in the tileset dialog (`tileIndex` of the dialog `tileset`), and edits the rules. A transition without a rule never starts (`ruledTransitions` in `editor:model/objectTransitions.ts`). It offers only options that have an effect in the preview: an object with states sends on every state change, other objects when they are touched, used or pushed. Saved values that are no longer offered are kept and shown until they are changed. Older objects use the properties `firesTriggerId` and `respondsToTriggerId`, which the engine still supports.

## Preview limitations

**Gap:** The editor offers settings that the engine does not use:

- Event types: only the interactions `item` and `trigger` have an effect. For example, `warp` and `npc` events do nothing.
- Movement patterns `patrol` and `bounce`, which are only shown if they were saved before
