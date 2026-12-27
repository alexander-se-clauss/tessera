package tessera.tile.backend.editor.tileset;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetGroupRequest;

/**
 * Changes the tile groups that a tileset stores as JSON. The input is never modified, and a missing list counts as
 * empty.
 *
 * <p>{@code tiles} lists the slots of a group. The references in {@code tileRefs} belong to the slots at the same
 * position of {@code tileRefSlots}, or of {@code tiles} without that key. The settings in
 * {@code metadata.tileOverrides} use the {@code tileId} of the reference as key.
 */
public final class TilesetGroups {

    private TilesetGroups() {
    }

    public static Optional<Map<String, Object>> find(List<Map<String, Object>> groups, String groupId) {
        return orEmpty(groups).stream().filter(group -> hasId(group, groupId)).findFirst();
    }

    public static boolean containsSlot(Map<String, Object> group, String slot) {
        return group.get("tiles") instanceof List<?> tiles && tiles.contains(slot);
    }

    /** Appends an empty group. */
    public static List<Map<String, Object>> create(List<Map<String, Object>> groups, String groupId, TilesetGroupRequest request) {
        List<Map<String, Object>> next = new ArrayList<>(orEmpty(groups));
        next.add(fromRequest(groupId, request, next.size()));
        return next;
    }

    /** Values that are missing in the request stay as they are. */
    public static List<Map<String, Object>> update(List<Map<String, Object>> groups, String groupId, TilesetGroupRequest request) {
        return orEmpty(groups).stream().map(group -> hasId(group, groupId) ? merge(group, request) : group).toList();
    }

    public static List<Map<String, Object>> delete(List<Map<String, Object>> groups, String groupId) {
        return orEmpty(groups).stream().filter(group -> !hasId(group, groupId)).toList();
    }

    public static List<Map<String, Object>> addSlot(List<Map<String, Object>> groups, String groupId, String slot) {
        return orEmpty(groups).stream().map(group -> hasId(group, groupId) ? withSlot(group, slot) : group).toList();
    }

    /**
     * Removes a freed slot from every group. It can be reused before the next editor save, so its reference and
     * settings must not stay in any group that pointed at those pixels.
     */
    public static List<Map<String, Object>> removeSlot(List<Map<String, Object>> groups, String slot) {
        return orEmpty(groups).stream().map(group -> withoutSlot(group, slot)).toList();
    }

    /** Other groups that contain the slot keep it. */
    public static List<Map<String, Object>> moveSlot(
            List<Map<String, Object>> groups, String sourceGroupId, String targetGroupId, String slot) {
        return orEmpty(groups).stream().map(group -> {
            if (hasId(group, targetGroupId)) return withSlot(group, slot);
            return hasId(group, sourceGroupId) ? withoutSlot(group, slot) : group;
        }).toList();
    }

    private static List<Map<String, Object>> orEmpty(List<Map<String, Object>> groups) {
        return groups == null ? List.of() : groups;
    }

    private static boolean hasId(Map<String, Object> group, String groupId) {
        return groupId.equals(String.valueOf(group.get("id")));
    }

    private static Map<String, Object> fromRequest(String id, TilesetGroupRequest request, int orderIndex) {
        String type = isBlank(request.type()) ? "floor" : request.type();
        Map<String, Object> metadata = new LinkedHashMap<>(request.metadata() == null ? Map.of() : request.metadata());
        metadata.put("width", request.width() == null ? 1 : Math.max(1, request.width()));
        metadata.put("height", request.height() == null ? 1 : Math.max(1, request.height()));
        metadata.put("tileType", type);
        Map<String, Object> group = new LinkedHashMap<>();
        group.put("id", id);
        group.put("name", isBlank(request.name()) ? "Group" : request.name().trim());
        group.put("type", type);
        group.put("orderIndex", request.orderIndex() == null ? orderIndex : request.orderIndex());
        group.put("metadata", metadata);
        group.put("tiles", List.of());
        return group;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> merge(Map<String, Object> group, TilesetGroupRequest request) {
        Map<String, Object> next = new LinkedHashMap<>(group);
        if (!isBlank(request.name())) next.put("name", request.name().trim());
        if (!isBlank(request.type())) next.put("type", request.type());
        if (request.orderIndex() != null) next.put("orderIndex", request.orderIndex());
        Map<String, Object> metadata = new LinkedHashMap<>((Map<String, Object>) next.getOrDefault("metadata", Map.of()));
        if (request.metadata() != null) metadata.putAll(request.metadata());
        if (request.width() != null) metadata.put("width", Math.max(1, request.width()));
        if (request.height() != null) metadata.put("height", Math.max(1, request.height()));
        if (!isBlank(request.type())) metadata.put("tileType", request.type());
        next.put("metadata", metadata);
        return next;
    }

    private static boolean isBlank(String text) {
        return text == null || text.isBlank();
    }

    private static Map<String, Object> withSlot(Map<String, Object> group, String slot) {
        Map<String, Object> next = new LinkedHashMap<>(group);
        List<String> tiles = new ArrayList<>(((List<?>) next.getOrDefault("tiles", List.of())).stream().map(String::valueOf).toList());
        // Appending a slot does not create an editor layout reference. Keep the
        // original pairing until the editor saves a complete layout again.
        if (group.get("tileRefs") instanceof List<?> refs && refs.size() == tiles.size()) {
            next.putIfAbsent("tileRefSlots", List.copyOf(tiles));
        }
        if (!tiles.contains(slot)) tiles.add(slot);
        next.put("tiles", tiles);
        return next;
    }

    private static Map<String, Object> withoutSlot(Map<String, Object> group, String slot) {
        if (!(group.get("tiles") instanceof List<?> slots) || !slots.contains(slot)) return group;
        List<?> refSlots = group.get("tileRefSlots") instanceof List<?> saved ? saved : slots;
        int index = refSlots.indexOf(slot);
        Map<String, Object> next = new LinkedHashMap<>(group);
        next.put("tiles", without(slots, slot));
        if (index < 0) return next;
        if (group.containsKey("tileRefSlots")) next.put("tileRefSlots", without(refSlots, slot));
        String removedId = null;
        if (group.get("tileRefs") instanceof List<?> refs && refs.size() == refSlots.size()) {
            var remaining = new ArrayList<>(refs);
            if (remaining.remove(index) instanceof Map<?, ?> ref) removedId = String.valueOf(ref.get("tileId"));
            next.put("tileRefs", remaining);
        }
        if (group.get("metadata") instanceof Map<?, ?> metadata
                && metadata.get("tileOverrides") instanceof Map<?, ?> overrides && !overrides.isEmpty()) {
            next.put("metadata", retireOverrides(metadata, overrides, removedId));
        }
        return next;
    }

    /** Without a known tile, any of the settings can belong to the slot. They are all kept as unresolved. */
    private static Map<Object, Object> retireOverrides(Map<?, ?> metadata, Map<?, ?> overrides, String tileId) {
        Map<Object, Object> next = new LinkedHashMap<>(metadata);
        Map<Object, Object> active = new LinkedHashMap<>(overrides);
        if (tileId != null) {
            active.remove(tileId);
        } else {
            Map<Object, Object> unresolved = new LinkedHashMap<>();
            if (metadata.get("unresolvedTileOverrides") instanceof Map<?, ?> prior) unresolved.putAll(prior);
            unresolved.putAll(active);
            next.put("unresolvedTileOverrides", unresolved);
            active.clear();
        }
        next.put("tileOverrides", active);
        return next;
    }

    private static List<?> without(List<?> slots, String slot) {
        return slots.stream().filter(value -> !slot.equals(value)).toList();
    }
}
