package tessera.tile.backend.editor.tileset;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Blocked colors and deleted pixels of a tile. They are stored with its slot in the tile map and applied when the tile
 * is drawn. The image keeps the original pixels, so that they can be restored.
 */
final class TilePixelSettings {

    private static final List<String> KEYS = List.of("blockedColors", "deletedPixels");

    private TilePixelSettings() {
    }

    static void write(Map<String, Object> slot, List<String> blockedColors, List<String> deletedPixels) {
        write(slot, KEYS.getFirst(), blockedColors);
        write(slot, KEYS.getLast(), deletedPixels);
    }

    static void copy(Object sourceSlot, Map<String, Object> targetSlot) {
        if (sourceSlot instanceof Map<?, ?> source) KEYS.forEach(key -> write(targetSlot, key, source.get(key)));
    }

    /**
     * Returns the tile map with the settings that the editor saved in the groups. Tiles without such settings in their
     * group keep those of the slot, for example after they were moved here from another tileset.
     */
    static Map<String, Object> fromGroups(List<Map<String, Object>> groups, Map<String, Object> tileMap) {
        if (tileMap == null) return null;
        Map<String, Object> next = new LinkedHashMap<>(tileMap);
        for (Map<String, Object> group : groups) {
            if (!(group.get("metadata") instanceof Map<?, ?> metadata)
                    || !(metadata.get("tileOverrides") instanceof Map<?, ?> overrides)
                    || !(group.get("tileRefs") instanceof List<?> refs)) continue;
            Object slots = group.get("tileRefSlots") instanceof List<?> saved ? saved : group.get("tiles");
            if (!(slots instanceof List<?> refSlots) || refSlots.size() != refs.size()) continue;
            for (int index = 0; index < refs.size(); index += 1) {
                String slot = String.valueOf(refSlots.get(index));
                if (!(refs.get(index) instanceof Map<?, ?> ref)
                        || !(overrides.get(String.valueOf(ref.get("tileId"))) instanceof Map<?, ?> override)
                        || !(next.get(slot) instanceof Map<?, ?> current)) continue;
                Map<String, Object> updated = new LinkedHashMap<>();
                current.forEach((key, value) -> updated.put(String.valueOf(key), value));
                for (String key : KEYS) {
                    if (override.containsKey(key)) write(updated, key, override.get(key));
                }
                next.put(slot, updated);
            }
        }
        return next;
    }

    private static void write(Map<String, Object> slot, String key, Object values) {
        if (values instanceof List<?> list && !list.isEmpty()) slot.put(key, List.copyOf(list));
        else slot.remove(key);
    }
}
