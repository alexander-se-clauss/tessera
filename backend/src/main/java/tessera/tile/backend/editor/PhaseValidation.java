package tessera.tile.backend.editor;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import tessera.tile.backend.editor.model.MapObjectData;
import tessera.tile.backend.editor.model.MapPlacements;
import tessera.tile.backend.editor.model.PhaseEditsData;
import tessera.tile.backend.editor.model.PlacedEnemyData;
import tessera.tile.backend.editor.model.PlacedNpcData;
import tessera.tile.backend.editor.model.Placement;
import tessera.tile.backend.editor.model.PlacementEditsData;
import tessera.tile.backend.editor.model.PlacementEditsData.Change;
import tessera.tile.backend.editor.model.StoryData;

/** Checks what the story phases change on a map. What the placements refer to is checked by {@link MapService}. */
final class PhaseValidation {
    private static final int MAX_TRIGGER_ID_LENGTH = 120;

    private final int width;
    private final int height;
    private final MapPlacements standard;
    private final List<MapPlacements> stored;

    /** @param stored the placements before this change in all phases, to name the cell of something that is gone */
    PhaseValidation(int width, int height, MapPlacements standard, List<MapPlacements> stored) {
        this.width = width;
        this.height = height;
        this.standard = standard;
        this.stored = stored;
    }

    /** Returns the phases in the order of the story, without empty ones and without removals of what is already gone. */
    List<PhaseEditsData> normalize(List<PhaseEditsData> phases, StoryData story) {
        Map<String, PhaseEditsData> byId = new HashMap<>();
        Set<String> known = story.phases().stream().map(StoryData.Phase::id).collect(Collectors.toSet());
        for (PhaseEditsData phase : phases) {
            if (phase == null || !known.contains(phase.phaseId())) {
                throw new IllegalArgumentException("The map changes a story phase that the project does not have.");
            }
            if (byId.put(phase.phaseId(), phase) != null) throw new IllegalArgumentException("Each story phase can only be listed once.");
        }
        List<StoryData.Phase> order = story.phases().stream().filter(phase -> byId.containsKey(phase.id())).toList();
        var objects = normalize("object", order, byId, PhaseEditsData::objects, MapPlacements::objects);
        var enemies = normalize("enemy", order, byId, PhaseEditsData::enemies, MapPlacements::enemies);
        var npcs = normalize("NPC", order, byId, PhaseEditsData::npcs, MapPlacements::npcs);
        List<PhaseEditsData> result = new ArrayList<>();
        for (int index = 0; index < order.size(); index += 1) {
            var phase = new PhaseEditsData(order.get(index).id(), objects.get(index), enemies.get(index), npcs.get(index));
            if (!phase.objects().hasNone() || !phase.enemies().hasNone() || !phase.npcs().hasNone()) result.add(phase);
        }
        return result;
    }

    private <T extends Placement> List<PlacementEditsData<T>> normalize(
            String kind, List<StoryData.Phase> order, Map<String, PhaseEditsData> phases,
            Function<PhaseEditsData, PlacementEditsData<T>> editsOf, Function<MapPlacements, List<T>> placementsOf) {
        List<PlacementEditsData<T>> result = new ArrayList<>();
        List<T> current = placementsOf.apply(standard);
        Set<UUID> usedIds = new HashSet<>();
        boolean isUnique = current.stream().map(Placement::id).allMatch(usedIds::add);
        for (StoryData.Phase phase : order) {
            PlacementEditsData<T> edits = editsOf.apply(phases.get(phase.id()));
            if (edits.hasNone()) {
                result.add(edits);
                continue;
            }
            if (!isUnique) throw new IllegalArgumentException("The %s placements of the map must have unique IDs.".formatted(kind));
            Place place = new Place(phase.name(), kind);
            Map<UUID, T> before = byId(current);
            PlacementEditsData<T> normalized = normalize(edits, before, usedIds, place, placementsOf);
            List<T> after = resolve(before, normalized, place);
            after.forEach(placement -> requireComplete(placement, place));
            requireSeparateCells(before, after, place);
            result.add(normalized);
            current = after;
        }
        return result;
    }

    private <T extends Placement> PlacementEditsData<T> normalize(
            PlacementEditsData<T> edits, Map<UUID, T> before, Set<UUID> usedIds, Place place, Function<MapPlacements, List<T>> placementsOf) {
        Set<UUID> removed = new LinkedHashSet<>(edits.removed());
        removed.retainAll(before.keySet());
        Set<UUID> changed = new HashSet<>();
        List<Change> changes = new ArrayList<>();
        for (Change change : edits.changed()) {
            if (change == null || change.id() == null || !changed.add(change.id()) || removed.contains(change.id())) {
                throw place.problem("can only be changed or removed once");
            }
            if (change.fields() == null || change.fields().isEmpty()) continue;
            if (!before.containsKey(change.id())) {
                throw place.at(cellOfMissing(change, placementsOf)).problem("is changed, but earlier phases do not have it any more");
            }
            requireWholePosition(change.fields(), place);
            changes.add(change);
        }
        for (T added : edits.added()) {
            if (added == null || added.id() == null || !usedIds.add(added.id())) throw place.problem("needs an ID of its own");
        }
        return new PlacementEditsData<>(edits.added(), changes, List.copyOf(removed));
    }

    private static <T extends Placement> List<T> resolve(Map<UUID, T> before, PlacementEditsData<T> edits, Place place) {
        Map<UUID, T> after = new LinkedHashMap<>(before);
        edits.removed().forEach(after::remove);
        for (Change change : edits.changed()) {
            T inherited = after.get(change.id());
            try {
                after.put(change.id(), MapPlacements.change(inherited, change.fields()));
            } catch (IllegalArgumentException exception) {
                throw place.at(new Cell(inherited.x(), inherited.y())).problem("has a change that is not valid");
            }
        }
        edits.added().forEach(added -> after.put(added.id(), added));
        return new ArrayList<>(after.values());
    }

    /** Half of a position would give a cell that nobody has chosen when an earlier phase changes. */
    private static void requireWholePosition(Map<String, Object> fields, Place place) {
        if (fields.containsKey("id")) throw place.problem("cannot get another ID");
        if (!fields.containsKey("x") && !fields.containsKey("y")) return;
        if (!(fields.get("x") instanceof Integer) || !(fields.get("y") instanceof Integer)) throw place.problem("needs both coordinates to move");
    }

    private void requireComplete(Placement placement, Place place) {
        Place here = place.at(new Cell(placement.x(), placement.y()));
        if (placement.x() < 0 || placement.x() >= width || placement.y() < 0 || placement.y() >= height) throw here.problem("is outside of the map");
        if (placement instanceof PlacedEnemyData enemy && enemy.returns() == null) throw here.problem("needs a setting for when it returns");
        boolean isComplete = switch (placement) {
            case MapObjectData object -> object.objectTypeId() != null;
            case PlacedEnemyData enemy -> enemy.enemyTypeId() != null && enemy.facing() != null
                    && (enemy.triggerId() == null || enemy.triggerId().length() <= MAX_TRIGGER_ID_LENGTH);
            case PlacedNpcData npc -> npc.spriteId() != null;
            default -> throw new IllegalStateException("Unknown placement " + placement.getClass());
        };
        if (!isComplete) throw here.problem("has settings that are not valid");
    }

    /** Older maps can have more than one in a cell. The phases inherit that, but do not add to it. */
    private static <T extends Placement> void requireSeparateCells(Map<UUID, T> before, List<T> after, Place place) {
        Map<Cell, List<T>> cells = after.stream().collect(Collectors.groupingBy(
                placement -> new Cell(placement.x(), placement.y()), LinkedHashMap::new, Collectors.toList()));
        cells.forEach((cell, placements) -> {
            if (placements.size() == 1) return;
            Set<Cell> inherited = placements.stream().map(placement -> before.get(placement.id()))
                    .map(placement -> placement == null ? null : new Cell(placement.x(), placement.y())).collect(Collectors.toSet());
            if (inherited.size() > 1 || inherited.contains(null)) throw place.at(cell).problem("shares its cell with another one");
        });
    }

    private <T extends Placement> Cell cellOfMissing(Change change, Function<MapPlacements, List<T>> placementsOf) {
        if (change.fields().get("x") instanceof Integer x && change.fields().get("y") instanceof Integer y) return new Cell(x, y);
        return stored.stream().flatMap(phase -> placementsOf.apply(phase).stream())
                .filter(placement -> Objects.equals(placement.id(), change.id()))
                .map(placement -> new Cell(placement.x(), placement.y()))
                .reduce((first, last) -> last).orElse(null);
    }

    private static <T extends Placement> Map<UUID, T> byId(List<T> placements) {
        Map<UUID, T> result = new LinkedHashMap<>();
        placements.forEach(placement -> result.put(placement.id(), placement));
        return result;
    }

    private record Cell(int x, int y) {
    }

    /** Where a problem is. The editor shows the message. */
    private record Place(String phase, String kind, Cell cell) {
        Place(String phase, String kind) {
            this(phase, kind, null);
        }

        Place at(Cell cell) {
            return new Place(phase, kind, cell);
        }

        IllegalArgumentException problem(String problem) {
            String where = cell == null ? "" : " at (%d, %d)".formatted(cell.x(), cell.y());
            return new IllegalArgumentException("In the phase \"%s\", the %s%s %s.".formatted(phase, kind, where, problem));
        }
    }
}
