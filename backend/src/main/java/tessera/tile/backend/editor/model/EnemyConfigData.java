package tessera.tile.backend.editor.model;

import java.util.List;

/** Every value can be null, because enemy types that were stored before a setting existed do not have it. */
public record EnemyConfigData(
        /** In tiles per second. */
        Double moveSpeed,
        CollisionBoxData collisionBox,
        EnemyMovementData movement,
        /** Half hearts. */
        Integer touchDamage,
        Integer hitPoints,
        /** Contact tags that do not hurt the enemy. */
        List<String> immuneTags,
        EnemyReturn returns,
        /** Null if the enemy does not notice the player. */
        EnemySensesData senses,
        /** The first one that is possible is used. */
        List<EnemyAttackData> attacks
) {
}
