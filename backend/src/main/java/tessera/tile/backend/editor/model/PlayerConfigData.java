package tessera.tile.backend.editor.model;

public record PlayerConfigData(
        Long spriteId,
        double moveSpeed,
        CollisionBoxData collisionBox,
        /** Null until equipment is saved for the player. */
        LoadoutData loadout
) {
}
