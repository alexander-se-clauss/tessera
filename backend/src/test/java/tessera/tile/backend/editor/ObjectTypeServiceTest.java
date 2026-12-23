package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeRequest;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeResponse;
import tessera.tile.backend.editor.model.*;

class ObjectTypeServiceTest {
    private final EditorAccessService access = mock(EditorAccessService.class);
    private final ObjectTypeRepository types = mock(ObjectTypeRepository.class);
    private final EditorService service = new EditorService(mock(MapEventRepository.class), types, access);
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

    @Test // TESS-152
    void deletesTypeWithoutCheckingMapReferences() {
        var map = new GameMapEntity();
        map.setProject(type.getProject());
        map.setObjects(List.of(new MapObjectData(UUID.randomUUID(), id, 0, 0, Map.of())));
        service.deleteObjectType(id, "owner");
        verify(access).requireOwnedObjectType(id, "owner");
        verify(types).delete(type);
        verifyNoMoreInteractions(access, types);
        assertThat(map.getObjects()).extracting(MapObjectData::objectTypeId).containsExactly(id);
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
