package tessera.tile.backend.editor.model;

import java.util.UUID;

/** An enemy at the start of the game. The upper left corner of its collision box is in the corner of the cell. */
public record PlacedEnemyData(UUID id, UUID enemyTypeId, int x, int y, Facing facing) {
}
