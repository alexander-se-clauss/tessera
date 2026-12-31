package tessera.tile.backend.editor.model;

import java.util.List;
import java.util.Map;

/** Only the senses can be null. */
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
}
