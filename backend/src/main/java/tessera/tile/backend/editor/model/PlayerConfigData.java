package tessera.tile.backend.editor.model;

public record PlayerConfigData(
        Long spriteId,
        double moveSpeed,
        CollisionBoxData collisionBox,
        MirrorMovementsData mirrorMovements,
        /** Null until equipment is saved for the player. */
        LoadoutData loadout
) {
}
