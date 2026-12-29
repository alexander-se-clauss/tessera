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

## Storage

`project.story` stores `{ revision, phases: [{ id, name }] }`, and nothing for Standard. `PUT /api/projects/{id}/story` replaces the list. `StoryValidation` checks the rules. The revision grows with every save, and a request with an older one gets 409, so that another tab cannot remove a new phase.

Everything that stores the ID of a phase must implement `StoryPhaseReferences`, because this decides whether a phase is in use.
