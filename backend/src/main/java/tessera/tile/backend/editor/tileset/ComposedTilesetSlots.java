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
     * another tile in the meantime, and older moves kept the slots of the previous tileset. Such slots are left out.
     */
    static List<int[]> ownedSlots(Map<String, Object> tileMap, int col, int row, int columns) {
        List<int[]> owned = new ArrayList<>();
        owned.add(new int[] { col, row });
        if (!(tileMap.get(col + "," + row) instanceof Map<?, ?> base)) return owned;
        @SuppressWarnings("unchecked")
        List<int[]> frames = animationFrameSlots((Map<String, Object>) base, col, row, columns);
        for (int frame = 0; frame < frames.size(); frame += 1) {
            int[] slot = frames.get(frame);
            if (slot[0] == col && slot[1] == row) continue;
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

    private static List<int[]> animationFrameSlots(Map<String, Object> metadata, int baseCol, int baseRow, int columns) {
        Object rawFrameSlots = metadata.get("frameSlots");
        if (rawFrameSlots instanceof List<?> rawSlots && !rawSlots.isEmpty()) {
            List<int[]> slots = new ArrayList<>();
            for (Object rawSlot : rawSlots) {
                if (!(rawSlot instanceof Map<?, ?> slotMap)) continue;
                Object rawCol = slotMap.get("col");
                Object rawRow = slotMap.get("row");
                if (rawCol instanceof Number colNumber && rawRow instanceof Number rowNumber) {
                    slots.add(new int[] { colNumber.intValue(), rowNumber.intValue() });
                }
            }
            if (!slots.isEmpty()) return slots;
        }

        int frameCount = metadata.get("frameCount") instanceof Number number ? Math.max(1, number.intValue()) : 1;
        List<int[]> slots = new ArrayList<>();
        for (int frame = 0; frame < frameCount && baseCol + frame < columns; frame += 1) {
            slots.add(new int[] { baseCol + frame, baseRow });
        }
        return slots;
    }
}
