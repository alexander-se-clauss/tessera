package tessera.tile.backend.editor.model;

import java.util.UUID;

/**
 * An enemy at the start of the game. The upper left corner of its collision box is in the corner of the cell.
 *
 * @param triggerId sent when all enemies of the map with this ID are defeated, or null
 */
public record PlacedEnemyData(UUID id, UUID enemyTypeId, int x, int y, Facing facing, String triggerId, EnemyReturn returns) {
    public PlacedEnemyData {
        if (returns == null) returns = EnemyReturn.ON_ROOM_EXIT;
    }
}
