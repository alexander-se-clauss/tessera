package tessera.tile.backend.editor.model;

/** Every value can be null, because enemy types that were stored before a setting existed do not have it. */
public record EnemyConfigData(
        /** In tiles per second. */
        Double moveSpeed,
        CollisionBoxData collisionBox,
        EnemyMovementData movement
) {
}
