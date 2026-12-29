package tessera.tile.backend.editor.model;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

/** The placements of a map in one story phase. {@code editor:model/phases.ts} has the same rules. */
public record MapPlacements(List<MapObjectData> objects, List<PlacedEnemyData> enemies, List<PlacedNpcData> npcs) {

    /** What the map has in Standard, followed by each phase that changes something. */
    public static List<MapPlacements> ofAllPhases(GameMapEntity map) {
        return ofAllPhases(new MapPlacements(map.getObjects(), map.getEnemies(), map.getNpcs()), map.getPhases());
    }

    public static List<MapPlacements> ofAllPhases(MapPlacements standard, List<PhaseEditsData> phases) {
        List<MapPlacements> resolved = new ArrayList<>(List.of(standard));
        for (PhaseEditsData phase : phases) {
            MapPlacements before = resolved.getLast();
            resolved.add(new MapPlacements(
                    apply(before.objects, phase.objects()), apply(before.enemies, phase.enemies()), apply(before.npcs, phase.npcs())));
        }
        return resolved;
    }

    /** The placements of one kind in every phase, for checking what they refer to. The same one can occur more than once. */
    public static <T> List<T> everywhere(List<MapPlacements> phases, Function<MapPlacements, List<T>> kind) {
        return phases.stream().flatMap(phase -> kind.apply(phase).stream()).distinct().toList();
    }

    /** Changed placements keep their place in the list, and added ones come last. */
    private static <T extends Placement> List<T> apply(List<T> inherited, PlacementEditsData<T> edits) {
        if (edits.hasNone()) return inherited;
        Map<UUID, Map<String, Object>> changes = new LinkedHashMap<>();
        edits.changed().forEach(change -> changes.put(change.id(), change.fields()));
        List<T> result = new ArrayList<>();
        for (T placement : inherited) {
            if (edits.removed().contains(placement.id())) continue;
            Map<String, Object> fields = changes.get(placement.id());
            result.add(fields == null ? placement : change(placement, fields));
        }
        result.addAll(edits.added());
        return result;
    }

    /** Throws an {@link IllegalArgumentException} for unknown fields and values of the wrong type. */
    @SuppressWarnings("unchecked")
    public static <T extends Placement> T change(T placement, Map<String, Object> fields) {
        Map<String, Object> values = new LinkedHashMap<>(JsonSupport.OBJECT_MAPPER.convertValue(placement, JsonSupport.PROPERTIES_MAP));
        fields.forEach((field, value) -> {
            if (field.equals("properties") && value instanceof Map<?, ?> changes) {
                Map<Object, Object> properties = new LinkedHashMap<>();
                if (values.get(field) instanceof Map<?, ?> inherited) properties.putAll(inherited);
                changes.forEach((key, property) -> {
                    if (property == null) properties.remove(key);
                    else properties.put(key, property);
                });
                values.put(field, properties);
            } else {
                values.put(field, value);
            }
        });
        return (T) JsonSupport.OBJECT_MAPPER.convertValue(values, placement.getClass());
    }
}
