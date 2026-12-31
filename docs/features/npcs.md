# NPCs

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

An NPC is a character on a map that uses a [character sprite](sprites.md#characters-and-effects) of the project. It can say a [message](dialogs.md). Several NPCs can share a sprite, and each has its own cell and direction.

## Placing NPCs

1. Import a character with **Assets → Import Sprite…**. The tab **NPCs** offers the same while the project has no sprite.
2. Open the tab **NPCs**, choose a sprite and click a cell.
3. Set the direction in the inspector. Sprite and position can be changed there too.
4. Move an NPC by dragging it with the select tool. Remove it with the eraser or a right-click.
5. Choose under **Says** what the NPC says, or create a **New message**. It is edited like any other Message, also with answers.
6. Play the project.

- A cell has at most one NPC. Placing another one replaces it. An NPC cannot be moved to the cell of another one.
- The feet stand on the lower edge of the cell, in the middle. A sprite that is larger than a tile reaches over the cells above and next to it.
- The map and the game show the idle pose of the direction (`idlePose`). A sprite without one falls back as described under [drawing](sprites.md).
- A sprite cannot be deleted while an NPC uses it. The API names the maps.
- A map cannot be stored with a size that leaves an NPC outside.

NPCs are part of the map and are saved with it, see [Map editing and autosave](maps.md). `model/npcs.ts` holds their place on the map, `model/placements.ts` the changes that they share with enemies, and `npcs` the palette, the map layer and the inspector.

## NPCs through the story

In a project with [story phases](story.md#editing-maps-in-a-phase), the same tools work in the phase that is chosen above the map. A scout can stand at the gate in Standard and at the inn from Search on:

1. Choose **Search** and drag the scout to the inn. It stays the same NPC with the same message. Homecoming inherits the new place, and Standard keeps the old one.
2. To replace a character, erase it in the phase and place another one, or place it in the same cell. The new one is another NPC without a message. Earlier phases still have the old one.
3. The inspector lists what the phase changes and removes. **Revert changes** and **Restore** bring back what it inherits.

A cell has at most one NPC in each phase.

## In the game

- An NPC is stationary. It does not move, turn or play an animation.
- It blocks the player on its whole cell, whatever the size of the sprite. The cells around it are free. Enemies and pushed blocks stop at it too.
- The action key next to the NPC starts its conversation. See [conversations](#conversations).
- It takes no part in fights and triggers. Strikes pass it without an effect, and it does not hide the player from enemies.
- The game does not start with the player on an NPC. The editor also warns about a warp that arrives on one. A border or a warp does not let the player in there.
- If its image cannot be loaded, the game starts without the picture, but the cell stays blocked.

## Conversations

An NPC refers to a Message event of its map (`messageId`). Only messages that run with the action key can be chosen. A new one is placed on the cell of the NPC.

- The link stays when the NPC moves, turns or gets another sprite. The marker of the message stays where it is, which makes no difference to the conversation.
- While an NPC says a message, it cannot be read at its marker. Several NPCs can say the same one. **Only once** then counts for all of them together.
- The conversation goes before objects and events in the cell of the NPC. After a one-time message was used, the NPC is silent, and nothing else in its cell takes over.
- Choosing another message or **Nothing**, or removing the NPC, does not delete the message. Without a speaker in any phase, it is a sign at its marker again.
- If the message is deleted or does not run with the action key any more, the inspector tells about it. The NPC is then like one without a message.
- For an NPC without a message, a Message event in the same cell still works from the next cell.

### Conversations in story phases

An NPC can say something else from a [phase](story.md#editing-maps-in-a-phase) on. Each phase stores only its own choice under **Says**, and later phases inherit it.

- **As in …** uses the conversation of the phase before, and takes back a choice of this phase. **Nothing** makes the NPC silent from here on.
- **Edit in …** copies an inherited message, or one that is used elsewhere too, with its answers, requirements and rewards. The NPC then says the copy, and earlier phases and other NPCs keep their lines. A message that only this NPC says from this phase on is edited directly.
- In Standard, a change of a message applies to everyone who says it, and to later phases that inherit it.
- A message that an NPC says in any phase is never a sign, also while its speaker is gone or silent. A new message or copy of a named phase does not become a sign later either (`properties.onlySpoken`). It stays in the list of **Says**.
- **Only once** counts for each message. An inherited message stays used in the next phase. A copy can be heard again.
- A dialog that refers to a deleted item cannot be copied. Repair it in Standard first. The same is true for an older dialog with rewards at places that are no longer allowed.

`npcMessage` and `eventsWithoutSpeaker` in `model/npcs.ts` hold these rules for the editor and the game.

## Limitations

- Older projects can contain `npc` events. They work as before and have nothing to do with placed NPCs.
- The Collision tab does not mark the cells of NPCs, although they block.
