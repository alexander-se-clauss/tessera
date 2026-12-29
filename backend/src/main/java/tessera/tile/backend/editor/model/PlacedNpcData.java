package tessera.tile.backend.editor.model;

import java.util.UUID;

/**
 * A character that stands on a map.
 *
 * @param id stays the same when the NPC is moved or changed
 * @param spriteId a character sprite of the project
 * @param messageId the Message event of the map that the NPC says, or null. The event can be deleted in the meantime.
 */
public record PlacedNpcData(UUID id, Long spriteId, int x, int y, Facing facing, Long messageId) implements Placement {
    public PlacedNpcData {
        if (facing == null) facing = Facing.DOWN;
    }
}
