package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tessera.tile.backend.editor.tileset.TilesetGroups;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetGroupRequest;

/** {@link TilesetGroupPersistenceTest} covers the exact JSON after each change of a tileset. */
class TilesetGroupsTest {
    /** Immutable, so every test also shows that the input is not modified. */
    private static final List<Map<String, Object>> GROUPS = List.of(
            Map.of("id", "ground", "tiles", List.of("0,0", "1,0"),
                    "tileRefs", List.of(Map.of("tileId", 1), Map.of("tileId", 2)),
                    "metadata", Map.of("tileOverrides", Map.of("1", Map.of("solid", true), "2", Map.of("solid", false)))),
            Map.of("id", 5, "tiles", List.of("0,0")),
            Map.of("id", "bare"));

    private static Map<String, Object> group(List<Map<String, Object>> groups, String id) {
        return TilesetGroups.find(groups, id).orElseThrow();
    }

    @Test
    void findsGroupsAndTheirSlots() {
        assertThat(TilesetGroups.find(GROUPS, "5")).contains(GROUPS.get(1));
        assertThat(TilesetGroups.find(GROUPS, "missing")).isEmpty();
        assertThat(TilesetGroups.containsSlot(GROUPS.getFirst(), "1,0")).isTrue();
        assertThat(TilesetGroups.containsSlot(GROUPS.getFirst(), "2,0")).isFalse();
        assertThat(TilesetGroups.containsSlot(group(GROUPS, "bare"), "0,0")).isFalse();
    }

    @Test
    void missingGroupsCountAsEmpty() {
        var request = new TilesetGroupRequest("Water", 2, 3, "water", null, null);
        assertThat(TilesetGroups.find(null, "a")).isEmpty();
        assertThat(TilesetGroups.update(null, "a", request)).isEmpty();
        assertThat(TilesetGroups.delete(null, "a")).isEmpty();
        assertThat(TilesetGroups.addSlot(null, "a", "0,0")).isEmpty();
        assertThat(TilesetGroups.removeSlot(null, "0,0")).isEmpty();
        assertThat(TilesetGroups.moveSlot(null, "a", "b", "0,0")).isEmpty();
        assertThat(TilesetGroups.create(null, "a", request)).containsExactly(Map.of(
                "id", "a", "name", "Water", "type", "water", "orderIndex", 0, "tiles", List.of(),
                "metadata", Map.of("width", 2, "height", 3, "tileType", "water")));
    }

    @Test
    void createsUpdatesAndDeletesOneGroup() {
        var created = TilesetGroups.create(GROUPS, "new", new TilesetGroupRequest(null, null, null, null, null, null));
        assertThat(created).hasSize(4).startsWith(GROUPS.toArray(Map[]::new));
        assertThat(created.getLast()).containsEntry("orderIndex", 3);

        var updated = TilesetGroups.update(GROUPS, "5", new TilesetGroupRequest("Five", 0, null, null, null, null));
        assertThat(updated.get(1)).isEqualTo(Map.of(
                "id", 5, "name", "Five", "tiles", List.of("0,0"), "metadata", Map.of("width", 1)));
        assertThat(List.of(updated.getFirst(), updated.getLast())).containsExactly(GROUPS.getFirst(), GROUPS.getLast());

        assertThat(TilesetGroups.delete(GROUPS, "5")).containsExactly(GROUPS.getFirst(), GROUPS.getLast());
    }

    @Test
    void addedSlotsKeepThePairingOfTheOthers() {
        var added = TilesetGroups.addSlot(GROUPS, "ground", "2,0");
        assertThat(added.getFirst()).containsEntry("tiles", List.of("0,0", "1,0", "2,0"))
                .containsEntry("tileRefSlots", List.of("0,0", "1,0"))
                .containsEntry("tileRefs", GROUPS.getFirst().get("tileRefs"));
        assertThat(added.subList(1, 3)).isEqualTo(GROUPS.subList(1, 3));
    }

    @Test
    void removedSlotsTakeTheirSettingsAlongInEveryGroup() {
        var removed = TilesetGroups.removeSlot(GROUPS, "0,0");
        assertThat(removed).containsExactly(
                Map.of("id", "ground", "tiles", List.of("1,0"), "tileRefs", List.of(Map.of("tileId", 2)),
                        "metadata", Map.of("tileOverrides", Map.of("2", Map.of("solid", false)))),
                Map.of("id", 5, "tiles", List.of()),
                GROUPS.getLast());
    }

    @Test
    void settingsWithoutAKnownTileBecomeUnresolved() {
        var settings = Map.of("1", Map.of("solid", true));
        List<Map<String, Object>> groups = List.of(
                Map.of("id", "a", "tiles", List.of("0,0"), "metadata", Map.of("tileOverrides", settings)));
        assertThat(TilesetGroups.removeSlot(groups, "0,0").getFirst()).containsEntry("metadata",
                Map.of("tileOverrides", Map.of(), "unresolvedTileOverrides", settings));
    }

    @Test
    void movedSlotsLeaveOnlyTheSourceGroup() {
        var moved = TilesetGroups.moveSlot(GROUPS, "ground", "bare", "0,0");
        assertThat(moved.getFirst()).containsEntry("tiles", List.of("1,0"));
        assertThat(moved.get(1)).isEqualTo(GROUPS.get(1));
        assertThat(moved.getLast()).isEqualTo(Map.of("id", "bare", "tiles", List.of("0,0")));
    }
}
