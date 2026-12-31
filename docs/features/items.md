# Items and actions

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

## Items and controls

A new project has no items. You define them in the editor:

1. **Assets → Import Sprite…**: add your own action to the sprite, with steps for each direction and optional held art.
2. **Player → Configure player… → Items & Actions**: create an item, choose its action and animation, and set the contact areas, the contact tag and the damage.
3. **Starting Equipment**: choose the owned items and assign them to the slots J and L.
4. **Assets → Import Tiles…**: select a tile of an object tileset and set how it reacts to a contact tag.

| Key in the preview | Effect |
|---|---|
| W, A, S, D | Walk |
| J, L | Use the item in this slot |
| F10 | Start or pause the preview |
| Escape | Close the preview |
| K | Interact |
| Backspace | Open and close the menu |
| Q, E in the menu | Change the page: items, wearables, map |
| W, A, S, D or arrow keys in the menu | Select an item or a wearable |
| Enter in the menu | Wear the selected tunic or boots |
| 1, 2 in the menu | Put the selected item into slot J or L |

The [practice room](../practice-room/README.md) is a complete example with a sword and a hammer. You can build it step by step from an empty project.

**Grants swimming** lets the player cross [water](player.md#water) while it owns the item. The item needs no action, slot or key press.

## Menu icons

In **Items & Actions**, choose the menu icon and pick a frame on a sprite sheet. Adjust the X and Y offsets in pixels to move the crop within the sheet. Positive values move it right and down. The checkerboard shows transparency, including blocked colors inherited from Import Sprites. Switching sheets clears the selection. Choose **Use icon** to keep the crop in the player draft, then save the player setup.

## Item actions

An item action is what happens on a single press of a button: an animation of the actor, combined with a behavior. The types and rules are pure functions in `editor:model`, so the editor and the preview get the same result. **Gap:** The animation can be edited, but no item can use it yet, and nothing starts it.

```text
ActionSet ── binding of the actor ──▶ SpriteAction ── facing ──▶ timed steps
    └── behavior ── contact areas by step ID ───────────────────────┘
```

| Part | Owner | Content |
|---|---|---|
| `SpriteAction` (`spriteActions.ts`) | Sprite | Name and one sequence per facing. A step has a stable ID, a duration, an optional body pose and optional held art of one or [more parts](sprites.md#frames-with-parts), each with its offset and draw order |
| `ActionSet` (`itemActions.ts`) | Project | The behavior with its settings, and optionally its own [sounds](audio.md#combat-sounds). Several items can share a set |
| `ActionBinding` | Actor | Which animation of its sprite an actor uses for an action set |

`resolveItemAction` combines them for a facing. The part without the action set is `resolveAction`, which the [attacks of enemies](enemies.md#attacks) share. Rules:

- **IDs only.** Names, item identity and the old `attack` tag of sprite states have no meaning. A broken link gives a reason (`ItemActionProblem`) and is never replaced by something similar.
- **Origin.** All positions are pixels relative to the upper left corner of the unmirrored base frame of the actor, and can be negative. `contactWorldRect` adds the position of the actor. Areas that only touch at an edge do not overlap (`rectsOverlap`).
- **Art and reach are separate.** The offsets of the pose and the held art only move the picture. The offset of a flipped pose still has the direction that is shown. The contact area belongs to the action set and refers to the step by its ID.
- See [sprite editing and mirroring](sprites.md).
- **Steps.** A sequence can have any number of steps. There are no fixed phases. A step without a contact area hits nothing.

- **Reach.** `resolveReach` in `editor:preview` decides what an active area reaches, for any actor. It cuts the area into strips along the facing. A strip ends at the first solid tile or object between the front edge of the collision box and the end of the area. The solid object itself is still reached, and so is a passable object in the cell of a wall. Something solid that the actor stands in, which means its walking area for the player, covers nothing. A wall that only the body overlaps still covers everything behind it. The nearest object comes first. The result also has the contact points and the open and covered parts of the area.
- **Contacts.** `Strike` reports each object only once per use of the item, with contact tag, damage, direction and point. Solidity decides only what covers other objects. Whether an object reacts depends on its response and not on its collision, so a passable object can react and a solid one can be immune.
- **Reactions.** Each tile of an object group can have `contactReactions` (`editor:model/contactReactions.ts`), stored next to its states in `metadata.tileOverrides`. `resolveObjectTypeStates` adds them to the `ObjectTypeConfig`, so all objects of the tile share them. The tab "Reactions" of the tileset dialog edits them, and `ContactReactionValidation` checks them when the groups are saved.
  - **Destructible** (`destructible`) decides whether items can destroy the object. If it is off, the hit points, the outcome and the responses stay stored. Every tile with reactions stores the flag.
  - Each contact tag has one response: `ignore`, `damage`, `destroy` or `switch_state` with a state. `destroy` needs no damage, so an effect with damage 0 can use it. `damage` and `destroy` can only be chosen for a destructible tile. Tags are compared exactly. A tag that is not listed is ignored, so older objects do not react. Items, slots and names are never compared.
  - `hitPoints` and `defeatStateId` belong to the tile and not to a tag. All damage takes from the same hit points. `defeatStateId` is the outcome **When destroyed**, for `damage` and `destroy`: a state with its sprite and collision, or `null` for **Empty**, which leaves nothing and needs no states. The outcome must be stored for a destructible tile.
  - `destructionEffect` is the state of a sprite that is shown once [where the object was](objects.md#destruction-effect). Missing or `null` means no effect.
  - `resetBehavior` is when destructible objects of the tile [come back](objects.md#destructible-objects).
  - Deleting a state removes it from the reactions: a switch becomes `ignore`, and the outcome becomes Empty. While states are turned off, the references stay stored but have no effect.

The behavior decides how the actor may move meanwhile. `directional_contact` locks movement and facing until the last step is over. It is the only type.

To extend this:

- **Another behavior**, such as a hook, is a new member of the union `ActionBehavior` with its own settings. Code decides by `type`, never by item, name or slot.
- **Other activations**, such as hold, release, continuous use or toggling, belong next to `behavior` in the `ActionSet`, because the slot only names the item. Today every action starts with a single press, so there is no setting for it.

## Stored item actions

| Part | Location | Content |
|---|---|---|
| Items, action sets | `project.equipment` | An item has a stable ID, a name, an optional menu icon, an optional action set, optionally the swim skill (`grantsSwimming`) and optionally its own [sounds](audio.md#item-sounds). The `revision` grows with every save |
| Loadout | `loadout` in `project.player_config` | Action bindings of the player sprite, owned item IDs and two starting slots, which can be empty |
| Sprite actions | `actions` in `tileset.metadata` | As in the table above. A mirrored side is stored as a link, without copies of the frames |

- `PUT /api/projects/{id}/player-setup` saves the player configuration and the equipment in one transaction, because they refer to each other. It locks the project and answers 409 if the `revision` in the request is not the stored one.
- `PUT /api/projects/{id}/player-config` keeps the stored loadout if the request has none.
- `ConfigurePlayerDialog` has one draft for the character, the item bindings and the starting equipment (`usePlayerDraft`, rules in `playerDraft.ts`). It uses `player-config` if only values of the character changed, and `player-setup` otherwise. A stored binding may stay broken after a change of the sprite, a new one may not. `useItemPreview` has the shown direction and step, which the preview and the inspector share. The groups of the inspectors (`InspectorGroup`) stay open or closed while the dialog is open (`useGroups`), and a `DraftProblem` names the section, item and group of its field.
- `itemDraft.ts` has the changes of items and action sets in this draft, and `contactAreas.ts` in `editor:model` those of contact areas. Their controls and the preview of an action are in `components/actor-settings`, because the attacks of enemies use them too. Invalid input never gets into it (`useDraftText`). An area is stored for the side with the steps, so the mirrored side is read-only.
- A new project has no items, and nothing is created for it. `equipment` is `NULL` until the first save, and the API then returns empty lists.
- `EquipmentValidation` and `SpriteActionValidation` check IDs, ranges and references. Sprites must belong to the project (`SpriteReferences`). A mirrored side needs an opposite side with its own steps. Step IDs are unique in the whole sprite, because contact areas name only the step.
- A stored reference can break later, for example when an animation is deleted. It can still be saved unchanged, so that it does not block other edits, but a new one is rejected. Nothing replaces it.
- Contact areas of deleted steps stay stored. `deletedContactSteps` in `editor:model/equipment.ts` finds them for repair.
- `itemLinks.ts` in `editor:model` checks the links between items and the player sprite. `itemLosses` compares the sprite before and after a change, and `ImportSpriteDialog` asks before it saves a loss. `itemProblem` finds broken links on load: a missing animation, missing held art or contact areas without a step. They are marked in the menu and in `ConfigurePlayerDialog`. All repairs there are explicit. A missing menu icon is not a broken link, because the item still works.
- The item ID of a pickup does not have to exist in the equipment. Older pickups keep working for the inventory checks.
- Loot and requirements save the kind of an item and, for two kinds, an ID:
  - "Item" (`equipment`) is an item of the project. The player owns it once, sees it in the menu and can put it into a slot.
  - "Quest item (counted)" (`custom`) has an ID that the creator makes up. It is only counted for requirements and not shown in the menu.
  - The type alone decides which of the two is meant, whatever the ID is. A quest item can have the ID of a project item or a name such as `rupee` and is still only counted.
  - Only the types in `GAMEPLAY_ITEM_OPTIONS` (`editor:model/gameplayItems.ts`) exist, without other names for them. `ItemTypeValidation` rejects others in loot, transitions and item events, and `DialogValidation` in dialogs. A type or an ID that was not chosen yet can be saved.
  - The editor marks a missing ID (`ItemIdField`). In the game, a pickup without one gives nothing and disappears, and a requirement without one is never met.
- Deleting the player sprite removes the whole player configuration including the loadout. The items and action sets stay.

## Running an action

A press of `J` or `L` resolves slot, owned item, action set, binding and direction once. The action keeps this result until it ends, whatever happens to the slots. If a link or any part of the held art of a step is missing, nothing starts. If `K` is pressed in the same tick, only `K` counts. States with the tag "attack" are never used.

What happens to a running action:

| Event | Action |
|---|---|
| Menu, dialogue, sliding block, paused preview | Freezes and then continues as it was captured, also if the slot has another item now |
| Another press of any key | Goes on. The press is dropped |
| Damage that takes health | Ends. Damage while the player is invincible is ignored |
| The player no longer owns the item | Ends before the next tick of the action |
| Respawn, map change, closed preview | Ends |

An ended action has no more hits, and the player can move and use an item in the next tick. Effects that already happened stay. In a tick, the hits of the action come before the damage by hazards, so a target that was reached is hit even if the player is hurt in the same tick.

A reached object changes its state directly (`ObjectTriggers.switchState`), like a listener with a target state, and stops transitions that are still running. Its `emitter` sends the trigger for "On state change" once. A destroyed object whose outcome is Empty is removed like a collected one, without a trigger. Being hit is not a touch: it neither collects an object nor starts its interaction.

Each destruction by `damage` or `destroy` is reported once (`onObjectDestroyed` in `GameEngineApi`), with the object and the place where it was. What is left of it cannot be destroyed again. If a trigger or a transition brings the object back, it can be broken again, but only its [reset](objects.md#reset-behavior) makes the next destruction count. Switching or loading a state and collecting an object are never a destruction.
