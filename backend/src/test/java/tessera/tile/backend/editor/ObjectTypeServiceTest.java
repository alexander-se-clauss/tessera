package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeRequest;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeResponse;
import tessera.tile.backend.editor.model.*;

class ObjectTypeServiceTest {
    private final EditorAccessService access = mock(EditorAccessService.class);
    private final ObjectTypeRepository types = mock(ObjectTypeRepository.class);
    private final GameMapRepository maps = mock(GameMapRepository.class);
    private final ObjectTypeService service = new ObjectTypeService(types, access, new ObjectTypeUsage(maps, types));
    private final UUID id = UUID.randomUUID();
    private final ObjectTypeEntity type = new ObjectTypeEntity();
    private final ObjectTypeRequest defaults = new ObjectTypeRequest(" Door ", " Exit ", 2L, null, null, null);

    @BeforeEach
    void setup() {
        var project = mock(ProjectEntity.class);
        when(project.getId()).thenReturn(1L);
        var tileset = new TilesetEntity();
        tileset.setProject(project);
        type.setProject(project);
        type.setTilesetId(2L);
        ReflectionTestUtils.setField(type, "id", id);
        when(access.requireOwnedProject(1L, "owner")).thenReturn(project);
        when(access.requireOwnedTileset(2L, "owner")).thenReturn(tileset);
        when(access.requireOwnedObjectType(id, "owner")).thenReturn(type);
        when(types.save(any(ObjectTypeEntity.class))).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void filtersByOptionalTileset() {
        var other = new ObjectTypeEntity();
        other.setProject(type.getProject());
        other.setTilesetId(3L);
        when(types.findByProjectIdOrderByCreatedAtAsc(1L)).thenReturn(List.of(other, type));
        assertThat(service.listObjectTypes(1L, null, "owner")).extracting(ObjectTypeResponse::tilesetId)
                .containsExactly(3L, 2L);
        assertThat(service.listObjectTypes(1L, 2L, "owner")).extracting(ObjectTypeResponse::id).containsExactly(id);
    }

    @Test
    void createDefaultsToOneSolidTile() {
        var result = service.createObjectType(1L, "owner", defaults);
        assertThat(result.name()).isEqualTo("Door");
        assertThat(result.category()).isEqualTo("Exit");
        assertThat(result.spanX()).isOne();
        assertThat(result.spanY()).isOne();
        assertThat(result.config()).isEqualTo(Map.of("defaultSolid", true,
                "visual", Map.of("tileIndex", 0, "spanX", 1, "spanY", 1)));
    }

    @Test
    void updateKeepsAllowedKeysAndOverridesVisualSize() {
        Map<String, Object> config = Map.of("visual", Map.of("tileIndex", 8, "spanX", 9, "extra", true),
                "defaultSolid", false, "objectKind", "door", "animation", List.of(1), "states", List.of("open"),
                "defaultState", "open", "isStateful", true, "stateDefs", List.of(), "stateTransitions", List.of(),
                "unknown", 42);
        var result = service.updateObjectType(id, "owner", new ObjectTypeRequest("Door", "Exit", 2L, 2, 3, config));
        assertThat(result.spanX()).isEqualTo(2);
        assertThat(result.spanY()).isEqualTo(3);
        assertThat(result.config()).containsExactlyInAnyOrderEntriesOf(Map.of(
                "visual", Map.of("tileIndex", 8, "spanX", 2, "spanY", 3, "extra", true),
                "defaultSolid", false, "objectKind", "door", "animation", List.of(1), "states", List.of("open"),
                "defaultState", "open", "isStateful", true, "stateDefs", List.of(), "stateTransitions", List.of()));
    }

    @Test
    void keepsTypesThatAreStillPlaced() {
        type.setName("Door");
        var used = java.util.stream.Stream.of("G", "B", "A", "F", "E", "D", "C").map(name -> map(name, id)).toList();
        when(maps.findByProjectIdOrderByUpdatedAtDesc(1L)).thenReturn(used);
        assertThatThrownBy(() -> service.deleteObjectType(id, "owner"))
                .isInstanceOfSatisfying(ResponseStatusException.class, error -> {
                    assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(error.getReason()).isEqualTo("Object type \"Door\" is still used on these maps: "
                            + "A, B, C, D, E and 2 more. Remove these objects first.");
                });
        verify(types, never()).delete(any());
    }

    @Test
    void deletesTypesThatNoMapUses() {
        when(maps.findByProjectIdOrderByUpdatedAtDesc(1L)).thenReturn(List.of(map("Town", UUID.randomUUID())));
        service.deleteObjectType(id, "owner");
        verify(types).delete(type);
    }

    @Test
    void keepsNamedStatesOfOlderTypesThatAreInUse() {
        type.setConfig(Map.of("states", List.of(Map.of("name", "lit"), Map.of("name", "dark"))));
        var map = map("Town", id);
        map.setObjects(List.of(new MapObjectData(UUID.randomUUID(), id, 0, 0, Map.of("currentState", "lit"))));
        when(maps.findByProjectIdOrderByUpdatedAtDesc(1L)).thenReturn(List.of(map));

        assertThatThrownBy(() -> service.updateObjectType(id, "owner", withStates("dark")))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("Town");
        verify(types, never()).save(any());
        assertThat(service.updateObjectType(id, "owner", withStates("lit")).config())
                .containsEntry("states", List.of(Map.of("name", "lit")));
    }

    private ObjectTypeRequest withStates(String name) {
        return new ObjectTypeRequest("Lamp", "decoration", 2L, null, null, Map.of("states", List.of(Map.of("name", name))));
    }

    private GameMapEntity map(String name, UUID typeId) {
        var map = new GameMapEntity();
        map.setName(name);
        map.setObjects(List.of(new MapObjectData(UUID.randomUUID(), typeId, 0, 0, Map.of())));
        return map;
    }

    @Test
    void deniesUnownedProjectsAndTypes() {
        var denied = new SecurityException();
        when(access.requireOwnedProject(1L, "other")).thenThrow(denied);
        when(access.requireOwnedObjectType(id, "other")).thenThrow(denied);
        assertThatThrownBy(() -> service.listObjectTypes(1L, null, "other")).isSameAs(denied);
        assertThatThrownBy(() -> service.createObjectType(1L, "other", defaults)).isSameAs(denied);
        assertThatThrownBy(() -> service.getObjectType(id, "other")).isSameAs(denied);
        assertThatThrownBy(() -> service.updateObjectType(id, "other", defaults)).isSameAs(denied);
        assertThatThrownBy(() -> service.deleteObjectType(id, "other")).isSameAs(denied);
        verifyNoInteractions(types);
    }
}
