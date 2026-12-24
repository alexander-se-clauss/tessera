package tessera.tile.backend.editor;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapObjectData;
import tessera.tile.backend.editor.model.ObjectTypeEntity;
import tessera.tile.backend.editor.model.TilesetEntity;

/** Protects placed objects. They are stored as JSON in the maps, so the database does not check their type. */
@Component
class ObjectTypeUsage {
    private static final int LISTED_MAPS = 5;

    private final GameMapRepository maps;
    private final ObjectTypeRepository types;

    ObjectTypeUsage(GameMapRepository maps, ObjectTypeRepository types) {
        this.maps = maps;
        this.types = types;
    }

    /** A map with an object of a missing type could not be saved anymore. */
    void requireUnused(ObjectTypeEntity type) {
        requireNoObject(type.getProject().getId(), object -> type.getId().equals(object.objectTypeId()),
                "Object type \"%s\" is still used".formatted(type.getName()),
                "Remove these objects first.");
    }

    /** The states of a tile apply to all objects of its type, so a change of the groups must not remove a used one. */
    void requireNoRemovedTileStateInUse(TilesetEntity tileset, List<Map<String, Object>> newGroups) {
        Map<String, Set<String>> before = stateKeysBySlot(tileset.getEditorGroups(), tileset.getColumns());
        if (before.isEmpty()) return;
        Map<String, Set<String>> after = stateKeysBySlot(newGroups, tileset.getColumns());
        for (ObjectTypeEntity type : types.findByTilesetIdOrderByCreatedAtAsc(tileset.getId())) {
            String slot = slotOf(type, tileset.getColumns());
            requireNoReference(type, before.getOrDefault(slot, Set.of()), after.getOrDefault(slot, Set.of()));
        }
    }

    private static String slotOf(ObjectTypeEntity type, int columns) {
        return type.getConfig() != null && type.getConfig().get("visual") instanceof Map<?, ?> visual
                && visual.get("tileIndex") instanceof Number index ? slot(index.intValue(), columns) : null;
    }

    private static String slot(int tileIndex, int columns) {
        return tileIndex % Math.max(1, columns) + "," + tileIndex / Math.max(1, columns);
    }

    /** The settings of a tile are stored by its ID, which is connected to the slot by its position in the group. */
    private static Map<String, Set<String>> stateKeysBySlot(List<Map<String, Object>> groups, int columns) {
        Map<String, Set<String>> keys = new HashMap<>();
        if (groups == null) return keys;
        for (Map<String, Object> group : groups) {
            if (!(group.get("metadata") instanceof Map<?, ?> metadata)
                    || !(metadata.get("tileOverrides") instanceof Map<?, ?> settings)
                    || !(group.get("tiles") instanceof List<?> slots)) continue;
            List<?> refSlots = group.get("tileRefSlots") instanceof List<?> saved ? saved : slots;
            List<?> refs = group.get("tileRefs") instanceof List<?> saved ? saved : List.of();
            for (Object value : slots) {
                int position = refSlots.indexOf(value);
                Object tileId = position >= 0 && position < refs.size() && refs.get(position) instanceof Map<?, ?> ref
                        ? ref.get("tileId") : null;
                settings.forEach((id, tile) -> {
                    boolean isTile = tileId != null ? id.equals(String.valueOf(tileId))
                            : id instanceof String text && text.matches("[1-9]\\d{0,8}")
                                    && slot(Integer.parseInt(text) - 1, columns).equals(value);
                    Set<String> found = isTile ? stateKeys(tile) : Set.of();
                    if (!found.isEmpty()) keys.computeIfAbsent(String.valueOf(value), key -> new HashSet<>()).addAll(found);
                });
            }
        }
        return keys;
    }

    /** The preview cannot show an object whose state is missing. Renaming a state is fine if its ID stays. */
    void requireNoRemovedStateInUse(ObjectTypeEntity type, Map<String, Object> newConfig) {
        requireNoReference(type, stateKeys(type.getConfig()), stateKeys(newConfig));
    }

    private void requireNoReference(ObjectTypeEntity type, Set<String> before, Set<String> after) {
        Set<String> removed = new HashSet<>(before);
        removed.removeAll(after);
        if (removed.isEmpty()) return;
        requireNoObject(type.getProject().getId(),
                object -> type.getId().equals(object.objectTypeId())
                        && stateReferences(object.properties()).anyMatch(removed::contains),
                "Removed states of object type \"%s\" are still used".formatted(type.getName()),
                "Choose another state for these objects first.");
    }

    /** Objects refer to a state by its ID. The editor and the preview also accept the name, which older types use. */
    private static Set<String> stateKeys(Object settings) {
        Set<String> keys = new HashSet<>();
        if (!(settings instanceof Map<?, ?> config)) return keys;
        for (String list : List.of("stateDefs", "states")) {
            if (!(config.get(list) instanceof List<?> states)) continue;
            for (Object state : states) {
                if (!(state instanceof Map<?, ?> values)) continue;
                if (values.get("id") instanceof String id) keys.add(id);
                if (values.get("name") instanceof String name) keys.add(name);
            }
        }
        return keys;
    }

    private static Stream<Object> stateReferences(Map<String, Object> properties) {
        if (properties == null) return Stream.empty();
        Object target = properties.get("listener") instanceof Map<?, ?> listener ? listener.get("targetStateId") : null;
        return Stream.of(properties.get("currentState"), properties.get("initialStateId"), target).filter(Objects::nonNull);
    }

    private void requireNoObject(Long projectId, Predicate<MapObjectData> isAffected, String problem, String solution) {
        List<String> names = maps.findByProjectIdOrderByUpdatedAtDesc(projectId).stream()
                .filter(map -> map.getObjects() != null && map.getObjects().stream().anyMatch(isAffected))
                .map(GameMapEntity::getName)
                .sorted()
                .toList();
        if (names.isEmpty()) return;
        String listed = names.stream().limit(LISTED_MAPS).collect(Collectors.joining(", "));
        if (names.size() > LISTED_MAPS) listed += " and %d more".formatted(names.size() - LISTED_MAPS);
        throw new ResponseStatusException(
                HttpStatus.CONFLICT, "%s on these maps: %s. %s".formatted(problem, listed, solution));
    }
}
