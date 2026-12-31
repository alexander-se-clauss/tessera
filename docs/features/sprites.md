# Sprites

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

To delete a sprite, open **Assets → Edit Sprite…**, select the trash button beside its name and confirm.
If the player uses it, choose and save another sprite in **Player → Configure player…** first.
If enemy types or NPCs use it, the dialog names the enemy types or maps and keeps the sprite.
The same applies to other sprites that use its image as held art or as a part.

Import a character sheet with **Assets → Import Sprite…**. Upload a PNG or choose a saved sheet by the name of a sprite that uses it. A new upload suggests the filename without the extension. Enter a sprite name, choose its [category](#characters-and-effects) and pick frames. Each import starts with one empty state of its own and no actions. **Edit Sprite…** changes only the selected sprite, even when others use the same image.

Use **Rename state** in the State inspector to change the selected animation name. Names must be unique and nonempty. The required `idle` state of a character keeps its name. Renaming preserves the tag, frames and mirror links. Direction groups follow the new name.

In a state, select a frame and press **+** at the end of the timeline to append a copy with the same timing and sheet region. Enable **Flip this frame horizontally** on the copy to alternate the same artwork with its reflection. A linked left or right direction reverses each frame again, so the two horizontal flips cancel.

The game plays the states `idle`, `walk` and `push`, `swim` in [water](player.md#water), and `die` and `drown` once. The other presets are not used yet. A [visual effect](../architecture/preview-engine.md#visual-effects) can play any state once, whatever its name is.

## Characters and effects

A sprite is a **Character** or an **Effect**. Choose the category under **Image** in the sprite dialog, for a new sprite or later. The list of **Edit Sprite…** shows it.

| | Character | Effect |
|---|---|---|
| Can be chosen for | The [player](player.md), [enemies](enemies.md) and [NPCs](npcs.md) | The [destruction effect](objects.md#destruction-effect) of a tile |
| States | Needs `idle` | At least one, with any name |
| Actions | Yes | None. The ones from before it became an effect are kept |

- Everything else is the same: sheets, frames, mirroring, sizes and parts. Sprites of both categories can use the same sheet, and parts, held art and icons can come from either.
- The category of a used sprite cannot change if its use would no longer be allowed. The message names what uses it.
- Sprites from before there were categories are characters. A destruction effect that uses one still works, and is marked in the **Reactions** tab. **Create effect copy** there makes an effect sprite with the same sheet and states and uses it, without changing the character. If only effects use the sprite, change its category instead.

## Frames with parts

A frame can show more pictures than its own. Choose **Parts** in the State inspector and pick a picture on the sheet of this or another sprite. **+** adds the next one.

- Each part has its own position, order and flips. Its offset starts at the upper left corner of the base frame and can be negative. **In front** and **Behind** refer to the frame. **Move forward** and **Move backward** change the order by one place, also past the frame.
- **Place** in the **Frame** tab moves the frame itself. It is available as soon as the frame has parts.
- All pictures of a frame appear for its duration. A frame can have up to 16 parts. A single picture can still be larger than the base frame, without parts.
- A linked direction reflects the whole composition about the base frame. A frame without parts is only flipped and keeps its upper left corner.
- A part of a deleted sprite is left out, and the inspector names the problem. A part outside of its own sheet blocks saving.
- Parts only change the picture. Collision boxes and contact areas stay as they are.

A step of an action has the same parts. They are listed under **Held art**.

## Actions

Define actions as timed steps for each facing. The actor binds the animation to an [item action](items.md).

- **Mirroring.** Each direction can link to the opposite one (`mirrorOf`): left and right are flipped horizontally, up and down vertically. The editor offers the link while the opposite direction has its own artwork, which means frames of a state, or a step with a pose or held art of an action. A direction that is linked cannot be mirrored itself. States and actions have separate links. `resolveSpriteAction` reflects the body pose, the held art with all parts and their offsets about the centerline of the base frame, and `resolveItemAction` the contact area. Timing and draw order stay. This happens once, and only here: drawing code follows `mirrorX` and `mirrorY` of the result. Mirrored states have no effect on actions.
- **Editing.** `ActionEditor` in `editor:sprites` edits the actions in the sprite dialog. `actionDraft.ts` has the rules. It and `StateDetail` build their inspectors from the same parts (`sprites/components/inspector`): direction picker, preview, timeline and duration, in this order and at the same place. Unlinking a side copies the steps with new IDs, so contact areas do not follow. A sheet pick fills the selected step’s empty pose or held art slot. When the slot is occupied, picking a different frame appends a step. With several pieces of held art, the pick replaces the selected one instead. The plus button inserts a blank step after the selected one. New steps inherit only the preceding duration. The unlinked copies look the same through `flipBody` and `flip`, or `flipBodyY` and `flipY` for up and down. Missing directions and missing art are only hints. An empty name or a link to a side without steps blocks saving.
- **Drawing.** `drawActionStep` in `editor:model/actionDrawing.ts` draws a step for the dialogs and the game (see [drawing sprites](../architecture/preview-engine.md#drawing-sprites)): the held art and other parts behind or in front of the pose, on whole pixels. The art can be larger than the base frame. The game clips it only to the playfield. A step without a pose shows a standing player that looks in the actual facing (`idlePose`): the idle state of the direction, then the first walk frame of the direction, then the plain `idle` state. For "down", the plain state comes before the walk frame, because it faces the front. A mirrored side counts as a state of the direction. Held art without a usable image is left out, and `heldArtProblem` says why.

See [image storage](../architecture/assets.md) for source sheets and [player setup](player.md) for preview requirements.
