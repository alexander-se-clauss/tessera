# Enemies

[Product and features](../product.md) · [Architecture and path prefixes](../architecture.md)

An enemy type belongs to the project. It has a name, a sprite, a speed and a collision box. Create and change enemy types in **Enemies → Configure Enemies…**.

## Configuring enemy types

- One enemy type is edited at a time. **Save Changes** stores it and the dialog stays open. A new or duplicated enemy exists only in the dialog until it is saved. The dialog asks before unsaved changes are lost.
- The preview shows the walk animation of each direction with the same rules as the engine (`walkFrames` in `model/spriteAnimation.ts`), so mirrored directions and replacements for missing ones look as in the game.
- Directions without a walk animation are only a hint. They do not keep the enemy from being saved.
- An enemy type that is placed on a map cannot be deleted. The dialog names these maps. A sprite that an enemy type uses cannot be deleted either.
- Without a sprite in the project, the dialog leads to the sprite import.

`components/configure-enemies` holds the dialog. It shares the controls for sprite, speed, collision box and preview with the [player dialog](player.md) in `components/actor-settings`.
