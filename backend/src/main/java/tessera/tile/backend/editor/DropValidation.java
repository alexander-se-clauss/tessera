package tessera.tile.backend.editor;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Checks the chances of the drops of tiles, enemy types and their placements. {@code editor:model/drops.ts} has the same
 * rules. The values are checked as they were sent, because binding them to whole numbers would cut off fractions.
 */
public final class DropValidation {
    private static final Set<String> KINDS = Set.of("heart", "rupee1", "rupee5", "rupee10");

    private DropValidation() {
    }

    /** The drops of all tiles, stored next to their states in {@code metadata.tileOverrides}. */
    public static void requireValidTiles(List<Map<String, Object>> groups) {
        if (groups == null) return;
        for (Map<String, Object> group : groups) {
            if (group.get("metadata") instanceof Map<?, ?> metadata && metadata.get("tileOverrides") instanceof Map<?, ?> tiles) {
                for (Object tile : tiles.values()) {
                    if (tile instanceof Map<?, ?> settings) requireValid(settings.get("drops"), "a tile");
                }
            }
        }
    }

    /** @param drops null if there are none, or if a placement inherits them */
    static void requireValid(Object drops, String owner) {
        if (drops == null) return;
        if (!(drops instanceof Map<?, ?> chances) || !chances.keySet().equals(KINDS)) {
            throw new IllegalArgumentException("The drops of %s need a chance for a heart, 1, 5 and 10 rupees, and nothing else.".formatted(owner));
        }
        int sum = 0;
        for (Object chance : chances.values()) {
            if (!(chance instanceof Integer percent) || percent < 0 || percent > 100) {
                throw new IllegalArgumentException("The chances of the drops of %s must be whole percentages from 0 to 100.".formatted(owner));
            }
            sum += percent;
        }
        if (sum > 100) throw new IllegalArgumentException("The chances of the drops of %s must not add up to more than 100%%.".formatted(owner));
    }
}
