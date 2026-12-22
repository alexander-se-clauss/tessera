package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.InstanceOfAssertFactories.type;
import static org.mockito.Mockito.*;
import static org.springframework.test.util.ReflectionTestUtils.setField;

import java.util.List;
import java.util.Optional;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.server.ResponseStatusException;
import tessera.tile.backend.editor.EditorDtos.*;
import tessera.tile.backend.editor.model.*;

class MapGroupServiceTest {
    private static final long GROUP_ID = 9L;
    private static final long OTHER_GROUP_ID = 10L;
    private static final String OVERWORLD_CONFLICT = "This project already has a group marked as overworld.";

    private final ProjectRepository projects = mock();
    private final GameMapRepository maps = mock();
    private final MapGroupRepository groups = mock();
    private final EditorAccessService access = mock();
    private final EditorService service =
            new EditorService(projects, maps, groups, null, null, null, null, null, access, null);
    private final ProjectEntity project = project(1L);
    private final MapGroupEntity group = group(GROUP_ID, project);
    private final GameMapEntity map = map(7L, "Town", null, null, null);

    @BeforeEach
    void setUp() {
        when(access.requireOwnedProject(1L, "alex")).thenReturn(project);
        when(access.requireOwnedMapGroup(GROUP_ID, "alex")).thenReturn(group);
        when(access.requireOwnedMap(7L, "alex")).thenReturn(map);
        when(groups.findById(GROUP_ID)).thenReturn(Optional.of(group));
        when(maps.save(any(GameMapEntity.class))).thenAnswer(call -> call.getArgument(0));
        when(groups.save(any(MapGroupEntity.class))).thenAnswer(call -> {
            MapGroupEntity saved = call.getArgument(0);
            if (saved.getId() == null) setField(saved, "id", 20L);
            return saved;
        });
    }

    @Test
    void listsAndGetsGroups() {
        when(groups.findByProjectIdOrderByCreatedAtAsc(1L)).thenReturn(List.of(group, group(OTHER_GROUP_ID, project)));

        assertThat(service.listMapGroups(1L, "alex")).extracting(MapGroupResponse::id)
                .containsExactly(GROUP_ID, OTHER_GROUP_ID);
        assertThat(service.getMapGroup(GROUP_ID, "alex"))
                .isEqualTo(new MapGroupResponse(GROUP_ID, 1L, "Group", "world", false, 4, 4, null, null));
    }

    @Test
    void propagatesDeniedAccessForEveryMethod() {
        var denied = new AccessDeniedException("Denied");
        when(access.requireOwnedProject(1L, "other")).thenThrow(denied);
        when(access.requireOwnedMapGroup(GROUP_ID, "other")).thenThrow(denied);
        when(access.requireOwnedMap(7L, "other")).thenThrow(denied);

        assertThatThrownBy(() -> service.listMapGroups(1L, "other")).isSameAs(denied);
        assertThatThrownBy(() -> service.createMapGroup(1L, "other", request(false))).isSameAs(denied);
        assertThatThrownBy(() -> service.getMapGroup(GROUP_ID, "other")).isSameAs(denied);
        assertThatThrownBy(() -> service.updateMapGroup(GROUP_ID, "other", request(false))).isSameAs(denied);
        assertThatThrownBy(() -> service.deleteMapGroup(GROUP_ID, "other")).isSameAs(denied);
        assertThatThrownBy(() -> service.assignMapToGroup(7L, "other", assign(GROUP_ID, 0, 0))).isSameAs(denied);
        assertThatThrownBy(() -> service.getGroupNeighbors(GROUP_ID, "other", 0, 0)).isSameAs(denied);
        verifyNoInteractions(projects, maps, groups);
    }

    // ── Create ──────────────────────────────────────────────────────────────

    @Test
    void createUsesTheDefaultSize() {
        var result = service.createMapGroup(1L, "alex", new MapGroupRequest(" Caves ", "dungeon", false, null, null));

        assertThat(result).isEqualTo(new MapGroupResponse(20L, 1L, "Caves", "dungeon", false, 4, 4, null, null));
        verifyNoInteractions(projects);
    }

    @ParameterizedTest
    @CsvSource({"world,world", "dungeon,dungeon", "area,area", "AREA,area", "castle,world", ",world"})
    void createStoresUnknownTypesAsWorld(String requested, String stored) {
        var result = service.createMapGroup(1L, "alex", new MapGroupRequest("Caves", requested, false, 2, 3));

        assertThat(result.type()).isEqualTo(stored);
        assertThat(List.of(result.minCols(), result.minRows())).containsExactly(2, 3);
    }

    @Test
    void createRequiresAName() {
        assertThatIllegalArgumentException()
                .isThrownBy(() -> service.createMapGroup(1L, "alex", new MapGroupRequest(" ", "world", false, null, null)))
                .withMessage("Name is required.");
        verify(groups, never()).save(any());
    }

    @Test
    void createStoresTheOverworldInTheProject() {
        assertThat(service.createMapGroup(1L, "alex", request(true)).isOverworld()).isTrue();

        assertThat(project.getOverworldGroupId()).isEqualTo(20L);
        verify(projects).save(project);
    }

    @Test
    void createRejectsASecondOverworld() {
        when(groups.existsByProjectIdAndIsOverworldTrue(1L)).thenReturn(true);

        assertConflict(() -> service.createMapGroup(1L, "alex", request(true)), OVERWORLD_CONFLICT);
        verify(groups, never()).save(any());
        assertThat(service.createMapGroup(1L, "alex", request(false)).isOverworld()).isFalse();
    }

    // ── Update ──────────────────────────────────────────────────────────────

    @Test
    void updateKeepsAnOmittedSize() {
        group.setMinCols(6);
        group.setMinRows(7);

        assertThat(service.updateMapGroup(GROUP_ID, "alex", new MapGroupRequest(" Caves ", "castle", false, null, null)))
                .isEqualTo(new MapGroupResponse(GROUP_ID, 1L, "Caves", "world", false, 6, 7, null, null));
        assertThat(service.updateMapGroup(GROUP_ID, "alex", new MapGroupRequest("Caves", "area", false, 2, null)))
                .isEqualTo(new MapGroupResponse(GROUP_ID, 1L, "Caves", "area", false, 2, 7, null, null));
        verifyNoInteractions(projects);
    }

    @Test
    void updateSetsTheOverworld() {
        assertThat(service.updateMapGroup(GROUP_ID, "alex", request(true)).isOverworld()).isTrue();

        assertThat(project.getOverworldGroupId()).isEqualTo(GROUP_ID);
        verify(projects).save(project);
    }

    @Test
    void updateRejectsASecondOverworldButKeepsTheCurrentOne() {
        when(groups.existsByProjectIdAndIsOverworldTrue(1L)).thenReturn(true);
        assertConflict(() -> service.updateMapGroup(GROUP_ID, "alex", request(true)), OVERWORLD_CONFLICT);
        verify(groups, never()).save(any());

        group.setOverworld(true);
        assertThat(service.updateMapGroup(GROUP_ID, "alex", request(true)).isOverworld()).isTrue();
        verifyNoInteractions(projects);
    }

    @Test
    void updateRemovesTheOverworldFromTheProject() {
        group.setOverworld(true);
        project.setOverworldGroupId(GROUP_ID);

        assertThat(service.updateMapGroup(GROUP_ID, "alex", request(false)).isOverworld()).isFalse();
        assertThat(project.getOverworldGroupId()).isNull();
        verify(projects).save(project);
    }

    @Test
    void updateKeepsAProjectReferenceToAnotherGroup() {
        group.setOverworld(true);
        project.setOverworldGroupId(OTHER_GROUP_ID);

        service.updateMapGroup(GROUP_ID, "alex", request(false));
        assertThat(project.getOverworldGroupId()).isEqualTo(OTHER_GROUP_ID);
        verifyNoInteractions(projects);
    }

    // ── Delete ──────────────────────────────────────────────────────────────

    @Test
    void deleteRemovesOnlyMapsOfTheGroupFromTheGrid() {
        var placed = map(1L, "Placed", GROUP_ID, 1, 2);
        var unplaced = map(2L, "Unplaced", GROUP_ID, null, null);
        var other = map(3L, "Other", OTHER_GROUP_ID, 3, 4);
        projectMaps(placed, unplaced, other, map);
        project.setOverworldGroupId(OTHER_GROUP_ID);

        service.deleteMapGroup(GROUP_ID, "alex");

        assertPosition(placed, null, null, null);
        assertPosition(unplaced, null, null, null);
        assertPosition(other, OTHER_GROUP_ID, 3, 4);
        verify(maps).save(placed);
        verify(maps).save(unplaced);
        verify(maps, times(2)).save(any());
        verify(groups).delete(group);
        assertThat(project.getOverworldGroupId()).isEqualTo(OTHER_GROUP_ID);
        verifyNoInteractions(projects);
    }

    @Test
    void deleteClearsTheOverworldOfTheProject() {
        group.setOverworld(true);
        project.setOverworldGroupId(GROUP_ID);

        service.deleteMapGroup(GROUP_ID, "alex");
        assertThat(project.getOverworldGroupId()).isNull();
        verify(projects).save(project);
        verify(groups).delete(group);
    }

    // ── Assign ──────────────────────────────────────────────────────────────

    @Test
    void assignPlacesTheMapInAFreeCell() {
        projectMaps(map, map(2L, "Same column", GROUP_ID, 1, 0), map(3L, "Same row", GROUP_ID, 0, 2),
                map(4L, "Other group", OTHER_GROUP_ID, 1, 2), map(5L, "Unplaced", GROUP_ID, null, null));

        var result = service.assignMapToGroup(7L, "alex", assign(GROUP_ID, 1, 2));
        assertThat(result.mapGroupId()).isEqualTo(GROUP_ID);
        assertThat(List.of(result.gridCol(), result.gridRow())).containsExactly(1, 2);
        verify(maps).save(map);
    }

    @Test
    void assignRejectsAnOccupiedCell() {
        projectMaps(map, map(2L, "Cave", GROUP_ID, 1, 2));

        assertConflict(() -> service.assignMapToGroup(7L, "alex", assign(GROUP_ID, 1, 2)),
                "Another map already occupies position (1, 2) in this group.");
        verify(maps, never()).save(any());
    }

    @Test
    void assignAcceptsTheCurrentCellOfTheMap() {
        setPosition(map, GROUP_ID, 1, 2);
        projectMaps(map);

        service.assignMapToGroup(7L, "alex", assign(GROUP_ID, 1, 2));
        assertPosition(map, GROUP_ID, 1, 2);
        verify(maps).save(map);
    }

    @Test
    void assignAcceptsOnlyGroupsOfTheSameProject() {
        var message = "Map group not found in this project.";
        when(groups.findById(OTHER_GROUP_ID)).thenReturn(Optional.of(group(OTHER_GROUP_ID, project(99L))));

        assertThatIllegalArgumentException()
                .isThrownBy(() -> service.assignMapToGroup(7L, "alex", assign(OTHER_GROUP_ID, 0, 0)))
                .withMessage(message);
        assertThatIllegalArgumentException()
                .isThrownBy(() -> service.assignMapToGroup(7L, "alex", assign(404L, 0, 0)))
                .withMessage(message);
        assertPosition(map, null, null, null);
        verifyNoInteractions(maps);
    }

    @ParameterizedTest
    @CsvSource({"3,", ",3", ","})
    void assignWithoutBothCoordinatesRemovesThePosition(Integer col, Integer row) {
        setPosition(map, OTHER_GROUP_ID, 1, 2);

        service.assignMapToGroup(7L, "alex", assign(GROUP_ID, col, row));
        assertPosition(map, GROUP_ID, null, null);
        verify(maps).save(map);
    }

    @Test
    void assignWithoutAGroupRemovesTheMapFromItsGroup() {
        setPosition(map, GROUP_ID, 1, 2);

        service.assignMapToGroup(7L, "alex", assign(null, 3, 4));
        assertPosition(map, null, null, null);
        verify(maps).save(map);
        verifyNoInteractions(groups);
    }

    // ── Neighbors ───────────────────────────────────────────────────────────

    @Test
    void findsNeighborsOnAllFourSides() {
        projectMaps(map(1L, "North", GROUP_ID, 5, 4), map(2L, "South", GROUP_ID, 5, 6),
                map(3L, "East", GROUP_ID, 6, 5), map(4L, "West", GROUP_ID, 4, 5), map(5L, "Center", GROUP_ID, 5, 5));

        assertThat(service.getGroupNeighbors(GROUP_ID, "alex", 5, 5)).isEqualTo(new GroupNeighborsResponse(
                new GroupNeighborCell(1L, "North", 5, 4),
                new GroupNeighborCell(2L, "South", 5, 6),
                new GroupNeighborCell(3L, "East", 6, 5),
                new GroupNeighborCell(4L, "West", 4, 5)));
    }

    @Test
    void ignoresUnplacedMapsAndMapsOutsideTheGroupAsNeighbors() {
        projectMaps(map(1L, "Unplaced", GROUP_ID, null, null), map(2L, "Half placed", GROUP_ID, 5, null),
                map(3L, "Other group", OTHER_GROUP_ID, 5, 4), map(4L, "No group", null, 5, 6),
                map(5L, "Diagonal", GROUP_ID, 6, 6));

        assertThat(service.getGroupNeighbors(GROUP_ID, "alex", 5, 5))
                .isEqualTo(new GroupNeighborsResponse(null, null, null, null));
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    private static void assertConflict(ThrowingCallable call, String reason) {
        assertThatThrownBy(call).asInstanceOf(type(ResponseStatusException.class)).satisfies(error -> {
            assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(error.getReason()).isEqualTo(reason);
        });
    }

    private static void assertPosition(GameMapEntity map, Long groupId, Integer col, Integer row) {
        assertThat(map.getMapGroupId()).isEqualTo(groupId);
        assertThat(map.getGridCol()).isEqualTo(col);
        assertThat(map.getGridRow()).isEqualTo(row);
    }

    private void projectMaps(GameMapEntity... entities) {
        when(maps.findByProjectIdOrderByUpdatedAtDesc(1L)).thenReturn(List.of(entities));
    }

    private static MapGroupRequest request(boolean overworld) {
        return new MapGroupRequest("Group", "world", overworld, null, null);
    }

    private static AssignMapToGroupRequest assign(Long groupId, Integer col, Integer row) {
        return new AssignMapToGroupRequest(groupId, col, row);
    }

    private static ProjectEntity project(Long id) {
        var project = new ProjectEntity();
        setField(project, "id", id);
        return project;
    }

    private static MapGroupEntity group(Long id, ProjectEntity parent) {
        var group = new MapGroupEntity();
        setField(group, "id", id);
        group.setProject(parent);
        group.setName("Group");
        return group;
    }

    private GameMapEntity map(Long id, String name, Long groupId, Integer col, Integer row) {
        var map = new GameMapEntity();
        setField(map, "id", id);
        map.setProject(project);
        map.setName(name);
        setPosition(map, groupId, col, row);
        return map;
    }

    private static void setPosition(GameMapEntity map, Long groupId, Integer col, Integer row) {
        map.setMapGroupId(groupId);
        map.setGridCol(col);
        map.setGridRow(row);
    }
}
