package tessera.tile.backend.editor.model;

import java.util.List;
import java.util.Map;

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
        /** Null if the enemy does not notice the player. */
        EnemySensesData senses,
        /** The first one that is possible is used. */
        List<EnemyAttackData> attacks,
        /** Sounds that replace the ones of the project, by cue. */
        Map<String, String> sounds,
        /** The chances of what it leaves when it is defeated, see {@code DropValidation}. */
        Map<String, Object> drops
) {

    public EnemyConfigData(Double moveSpeed, CollisionBoxData collisionBox, EnemyMovementData movement, Integer touchDamage,
            Integer hitPoints, List<String> immuneTags, EnemySensesData senses, List<EnemyAttackData> attacks) {
        this(moveSpeed, collisionBox, movement, touchDamage, hitPoints, immuneTags, senses, attacks, null, null);
    }
}
