package tessera.tile.backend.editor.model;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * What a story phase changes in the placements of one kind that it inherits.
 *
 * @param added new placements with IDs of their own
 * @param changed other values for inherited placements
 * @param removed IDs of inherited placements that are gone from this phase on
 */
public record PlacementEditsData<T extends Placement>(List<T> added, List<Change> changed, List<UUID> removed) {
    public PlacementEditsData {
        if (added == null) added = List.of();
        if (changed == null) changed = List.of();
        if (removed == null) removed = List.of();
    }

    /**
     * Fields that are missing still follow the earlier phases. The position is always changed as a whole.
     * The keys of {@code properties} are changed one by one, and null removes one.
     */
    public record Change(UUID id, Map<String, Object> fields) {
    }

    public static <T extends Placement> PlacementEditsData<T> none() {
        return new PlacementEditsData<>(null, null, null);
    }

    // Not named like a getter, which would be stored.
    public boolean hasNone() {
        return added.isEmpty() && changed.isEmpty() && removed.isEmpty();
    }
}
