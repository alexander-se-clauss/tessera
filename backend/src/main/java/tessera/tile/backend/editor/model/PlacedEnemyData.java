package tessera.tile.backend.editor.model;

import java.util.Map;
import java.util.UUID;

/**
 * An enemy at the start of the game. The upper left corner of its collision box is in the corner of the cell.
 *
 * @param triggerId sent when all enemies of the map with this ID are defeated, or null
 * @param music the music of the fight, see {@code SoundReferences}, or null for the one of the project
 * @param isBoss whether its music goes before the one of other enemies
 * @param drops replaces the chances of its type, see {@code DropValidation}, or null to inherit them
 */
public record PlacedEnemyData(
        UUID id, UUID enemyTypeId, int x, int y, Facing facing, String triggerId, EnemyReturn returns, String music, boolean isBoss,
        Map<String, Object> drops) implements Placement {
    public PlacedEnemyData {
        if (returns == null) returns = EnemyReturn.ON_ROOM_EXIT;
    }

    /** An enemy with the drops of its type. */
    public PlacedEnemyData(UUID id, UUID enemyTypeId, int x, int y, Facing facing, String triggerId, EnemyReturn returns, String music, boolean isBoss) {
        this(id, enemyTypeId, x, y, facing, triggerId, returns, music, isBoss, null);
    }

    /** An enemy with the usual music. */
    public PlacedEnemyData(UUID id, UUID enemyTypeId, int x, int y, Facing facing, String triggerId, EnemyReturn returns) {
        this(id, enemyTypeId, x, y, facing, triggerId, returns, null, false);
    }
}
