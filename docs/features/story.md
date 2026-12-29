# Story phases

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

A story is a fixed line of phases, such as Standard → Search → Homecoming. **Project → Story…** names them.

- **Standard** is built in and always the first phase. It cannot be renamed or deleted. A project without named phases has only this one, also a project from before.
- **Add phase** appends a phase at the end. The dialog shows which phase each one follows.
- **Names** are needed, have at most 60 characters and are unique without regard to case. "Standard" is reserved.
- **Rename.** Everything refers to the ID of a phase, so a new name breaks nothing.
- **Order.** Each phase builds on the one before. Another order would silently change what the later phases inherit and where milestones lead. So the order is fixed, and nothing can be inserted between two phases.
- **Delete.** Only a phase that nothing uses can be deleted. Otherwise it is kept, and the dialog names what uses it. The next phase then follows the one before the deleted phase.

There are no branches.

The guide [A village that changes](../adventure/story.md) builds and plays a story in three phases.

## Maps

A map has one content, which is the phase Standard. Each named phase stores only what it changes in the NPCs, enemies and objects that it inherits: added, changed and removed ones. Tiles and events are the same in all phases.

- A phase without changes is the same as the one before. A change also applies to all later phases, until one of them changes it again. It never applies to earlier ones.
- Only the changed settings are stored. If the scout moves in Search, another direction in Standard still shows in Search. The position counts as one setting, and each property of an object as one of its own.
- A placement keeps its ID through all phases. Removing it and placing a new one gives two different ones.
- Taking back a change shows the inherited placement again.
- An earlier phase cannot be changed so that a later one no longer works. This happens if two placements of a kind get the same cell, if one is outside of the map, or if a later change belongs to a placement that is gone. The map is then not saved, and the message names the phase and, if known, the cell. A removal of something that is already gone is dropped.

### Editing maps in a phase

In a project with named phases, a toolbar at the top of the map area chooses the phase.

- The editor starts in Standard, also after a reload. The chosen phase stays when another map or tab is opened. Choosing one saves nothing and does not affect the game, which starts with the map in Standard.
- The map area and the inspector show the map as it is in the phase. What is placed, moved, changed or erased there is stored in this phase. A setting that gets its inherited value back is no longer stored.
- A change belongs to the phase in which it was started, also if another one is chosen before it is saved.
- Tiles and events are changed in all phases. The toolbar says so on their tabs. What an NPC says can still differ, see [conversations in story phases](npcs.md#conversations-in-story-phases).
- The eraser does not remove old tiles of the object layer in a named phase, because they would be gone everywhere. Selecting such a tile turns it into an object of all phases, unless a phase already has an object in the cell.
- "Story phase" in the inspector tells whether the selection is inherited, changed or added in this phase, and takes changes back. It also lists what the phase removes and restores it. This is not possible while another placement is in the cell, in this phase or a later one.
- An edit that does not fit to a later phase is not done, and a notice below the toolbar tells why. If a later phase has something else in the cell, choose another one. If later phases change what is removed, **Remove anyway** removes it together with those changes.
- The section "Problems" checks Standard. Opening a problem of an object goes there. Only NPCs whose message is missing are found in all phases, and open in their phase.

## In the game

Every run starts in Standard, whatever phase the editor shows, also with "Test from here". The story only goes forward, one phase at a time, and is the same on all maps. Two causes for the same step count once. Respawn keeps the phase. Restart and a new preview begin in Standard again. Progress is never stored in the project.

### Changes in play

When the story goes on, all maps change to the new phase at the same moment, also the one on the screen and those that the player has visited. Only what the phase changes is touched. Everything else stays as it is: open chests, pushed blocks, collected loot and defeated enemies.

- **Changed** placements take over only the changed settings. An open chest that moves stays open and empty, until the phase gives it new loot. An object with another tile starts fresh. An enemy at another place, with another direction or of another type begins again there.
- **Collected objects and defeated enemies stay away**, also if the phase moves them. They come back only by their usual reset rules. To bring back a boss that never returns, place a new one.
- **Removed** placements disappear at once and stop blocking. They send no triggers. An enemy that is just being defeated still shows its last frames.
- **Added** placements appear once. A new NPC or solid object in the cell of the player does not block until the player has left. A new enemy appears when the player is out of its way.
- **Resets** go back to the placement in the current phase.

### Advancing the story

An event or [an answer in a dialog](dialogs.md#advancing-the-story) can do this.

The event Advance Story leads from one phase to the next. The Events tab offers it as **Story** in projects with named phases.

1. Choose the event and click a tile. It starts with the phase that the toolbar shows, or with the last possible one.
2. **From phase** is the phase in which the event works. The inspector shows where it leads. The last phase cannot be chosen, because nothing follows it.
3. **Runs** decides what reaches the milestone: the player enters the tile, or the event receives a trigger. For a boss, choose the trigger ID of the enemy. For a lever, choose the one that the object sends. Both must be on the map of the event, see [when an event runs](objects.md#when-an-event-runs).

- In any other phase, the event does nothing and is not used up. A player who comes too early can enter the tile again later. A trigger that is sent too early is lost, so a boss that never returns should not be reachable before the phase of its milestone.
- The phase changes at once, see [changes in play](#changes-in-play). The map is not loaded or reset.
- One trigger goes at most one phase further, also if several of these events wait for it.
- A phase that an event or an answer uses as its source cannot be deleted. If the phase after it is deleted, "Problems" shows a warning for the event.

The event has the type `advance_story` and stores its source in `properties.fromPhase`: the ID of the phase, or `standard`. `MapEventService` rejects a new source without a next phase, but accepts a stored one that has lost it.

## Storage

`project.story` stores `{ revision, phases: [{ id, name }] }`, and nothing for Standard. `PUT /api/projects/{id}/story` replaces the list. `StoryValidation` checks the rules. The revision grows with every save, and a request with an older one gets 409, so that another tab cannot remove a new phase.

See [placements of story phases](../architecture/data-model.md#placements-of-story-phases) for the maps.

Everything that stores the ID of a phase must implement `StoryPhaseReferences`, because this decides whether a phase is in use.
