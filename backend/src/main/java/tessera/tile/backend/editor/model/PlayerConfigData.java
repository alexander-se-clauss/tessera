package tessera.tile.backend.editor.model;

public record PlayerConfigData(
        Long spriteId,
        double moveSpeed,
        /** Seconds that a pushed block and the player need for one tile. Null means the default of the editor. */
        Double pushDuration,
        /** Seconds without further damage after a damage. Null means the default of the editor. */
        Double invincibleDuration,
        CollisionBoxData collisionBox,
        /** The area around the feet that walls stop. Null means the default of the editor. */
        CollisionBoxData walkingArea,
        /** Null means that the player cannot swim without an item. */
        Boolean canSwim,
        /** Null until equipment is saved for the player. */
        LoadoutData loadout
) {
}
