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
- Tiles and events are changed in all phases. The toolbar says so on their tabs. This includes the message that an NPC says: its text is the same wherever it is used.
- The eraser does not remove old tiles of the object layer in a named phase, because they would be gone everywhere. Selecting such a tile turns it into an object of all phases, unless a phase already has an object in the cell.
- "Story phase" in the inspector tells whether the selection is inherited, changed or added in this phase, and takes changes back. It also lists what the phase removes and restores it. This is not possible while another placement is in the cell, in this phase or a later one.
- An edit that does not fit to a later phase is not done, and a notice below the toolbar tells why. If a later phase has something else in the cell, choose another one. If later phases change what is removed, **Remove anyway** removes it together with those changes.
- The section "Problems" checks Standard. Opening a problem of an object goes there.

## In the game

Every run starts in Standard, whatever phase the editor shows, also with "Test from here". The story only goes forward, one phase at a time, and is the same on all maps. Two causes for the same step count once. Respawn keeps the phase. Restart and a new preview begin in Standard again. Progress is never stored in the project.

The game does not show the changes of a phase yet, and nothing in it leads to the next phase yet.

## Storage

`project.story` stores `{ revision, phases: [{ id, name }] }`, and nothing for Standard. `PUT /api/projects/{id}/story` replaces the list. `StoryValidation` checks the rules. The revision grows with every save, and a request with an older one gets 409, so that another tab cannot remove a new phase.

See [placements of story phases](../architecture/data-model.md#placements-of-story-phases) for the maps.

Everything that stores the ID of a phase must implement `StoryPhaseReferences`, because this decides whether a phase is in use.
