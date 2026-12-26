package tessera.tile.backend.editor.model;

/** How an enemy notices the player. Ranges are in tiles, the speed is in tiles per second. */
public record EnemySensesData(
        int range,
        /** Not smaller than the range. */
        int giveUpRange,
        boolean needsClearView,
        EnemyReaction reaction,
        double followSpeed
) {
}
