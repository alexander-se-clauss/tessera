package tessera.tile.backend.editor.model;

/** How an enemy moves on its own. Values that do not belong to the type are null. Lengths are in tiles. */
public record EnemyMovementData(
        EnemyMovementType type,
        /** How far a wandering enemy goes from its start. */
        Integer radius,
        PatrolAxis axis,
        /** How far a patrolling enemy goes from its start before it turns around. */
        Integer distance
) {
}
