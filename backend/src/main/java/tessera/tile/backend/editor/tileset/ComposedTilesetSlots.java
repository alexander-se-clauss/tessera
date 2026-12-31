package tessera.tile.backend.editor.tileset;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

final class ComposedTilesetSlots {
    private ComposedTilesetSlots() {}

    static List<int[]> reserveSlots(Map<String, Object> tileMap, int columns, int count) {
        List<int[]> slots = new ArrayList<>();
        int index = 0;
        while (slots.size() < count) {
            int col = index % columns;
            int row = index / columns;
            String key = col + "," + row;
            if (!tileMap.containsKey(key) && slots.stream().noneMatch(slot -> slot[0] == col && slot[1] == row)) {
                slots.add(new int[] { col, row });
            }
            index += 1;
        }
        return slots;
    }

    /**
     * The slot of a tile and the slots of its other animation frames. A frame slot can have been freed and used for
     * another tile in the meantime. Such a slot is left out.
     */
    static List<int[]> ownedSlots(Map<String, Object> tileMap, int col, int row) {
        List<int[]> owned = new ArrayList<>();
        owned.add(new int[] { col, row });
        if (!(tileMap.get(col + "," + row) instanceof Map<?, ?> base) || !(base.get("frameSlots") instanceof List<?> frames)) return owned;
        for (int frame = 1; frame < frames.size(); frame += 1) {
            Map<?, ?> position = (Map<?, ?>) frames.get(frame);
            int[] slot = { ((Number) position.get("col")).intValue(), ((Number) position.get("row")).intValue() };
            if (isFrameOf(base, frame, tileMap.get(slot[0] + "," + slot[1]))) owned.add(slot);
        }
        return owned;
    }

    /** All frames of a tile have the same source reference, followed by the number of the frame. */
    private static boolean isFrameOf(Map<?, ?> base, int frame, Object metadata) {
        if (!(metadata instanceof Map<?, ?> candidate) || Boolean.TRUE.equals(candidate.get("animated"))) return false;
        if (!(base.get("sourceRef") instanceof String baseRef)) return candidate.get("sourceRef") == null;
        return baseRef.endsWith("/0")
                && (baseRef.substring(0, baseRef.length() - 1) + frame).equals(candidate.get("sourceRef"));
    }
}
