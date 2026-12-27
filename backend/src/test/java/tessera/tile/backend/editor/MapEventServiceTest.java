package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tessera.tile.backend.editor.EditorDtos.EventRequest;
import tessera.tile.backend.editor.EditorDtos.IconTileRequest;
import tessera.tile.backend.editor.model.*;

class MapEventServiceTest {
    private final EditorAccessService access = mock(EditorAccessService.class);
    private final MapEventRepository events = mock(MapEventRepository.class);
    private final MapEventService service = new MapEventService(events, access);
    private final GameMapEntity map = new GameMapEntity();
    private final MapEventEntity event = new MapEventEntity();

    @BeforeEach
    void setup() {
        var project = mock(ProjectEntity.class);
        when(project.getId()).thenReturn(1L);
        map.setProject(project);
        map.setWidth(5);
        map.setHeight(3);
        event.setMap(map);
        when(access.requireOwnedMap(2L, "owner")).thenReturn(map);
        when(access.requireOwnedEvent(3L, "owner")).thenReturn(event);
        when(events.save(any(MapEventEntity.class))).thenAnswer(call -> call.getArgument(0));
    }

    private EventRequest request(int x, int y, IconTileRequest icon) {
        return new EventRequest(" Door ", x, y, null, icon, null, null);
    }

    @Test
    void rejectsObjectTypesWithoutChangingTheEvent() {
        var legacy = UUID.randomUUID();
        event.setName("Old");
        event.setObjectTypeId(legacy);
        var request = new EventRequest("New", 0, 0, null, null, null, legacy);
        assertThatIllegalArgumentException().isThrownBy(() -> service.createEvent(2L, "owner", request))
                .withMessageContaining("objectTypeId");
        assertThatIllegalArgumentException().isThrownBy(() -> service.updateEvent(3L, "owner", request))
                .withMessageContaining("objectTypeId");
        assertThat(event.getName()).isEqualTo("Old");
        verifyNoInteractions(events);
    }

    /** The editor no longer places all of these types, but saved events still have them. */
    @ParameterizedTest
    @ValueSource(strings = {"npc", "door", "warp", "teleport", "trigger", "checkpoint", "message", "item", "script", "custom"})
    void updateKeepsEverySavedType(String type) {
        Map<String, Object> properties = Map.of("note", "kept");
        var result = service.updateEvent(3L, "owner",
                new EventRequest("Old", 1, 2, MapEventType.fromValue(type), null, properties, null));
        assertThat(result.type().getValue()).isEqualTo(type);
        assertThat(result.properties()).isEqualTo(properties);
    }

    @Test
    void savesGameEndWithVictoryMessage() {
        Map<String, Object> properties = Map.of("activation", "on_enter", "victoryMessage", "Village saved!");
        var result = service.createEvent(2L, "owner",
                new EventRequest("Game End", 1, 2, MapEventType.fromValue("game_end"), null, properties, null));
        assertThat(result.type().getValue()).isEqualTo("game_end");
        assertThat(result.properties()).isEqualTo(properties);
    }

    @Test
    void createAppliesDefaults() {
        var result = service.createEvent(2L, "owner", request(4, 2, null));
        assertThat(result.name()).isEqualTo("Door");
        assertThat(result.x()).isEqualTo(4);
        assertThat(result.y()).isEqualTo(2);
        assertThat(result.type()).isEqualTo(MapEventType.TRIGGER);
        assertThat(result.properties()).isEmpty();
        assertThat(result.objectTypeId()).isNull();
    }

    @Test
    void updateKeepsLegacyObjectTypeAndStoresIcon() {
        var legacy = UUID.randomUUID();
        event.setObjectTypeId(legacy);
        var tileset = new TilesetEntity();
        tileset.setProject(map.getProject());
        when(access.requireOwnedTileset(4L, "owner")).thenReturn(tileset);
        var result = service.updateEvent(3L, "owner", new EventRequest("Exit", 1, 2, MapEventType.TRIGGER,
                new IconTileRequest(4L, 6), Map.of("open", true), null));
        verify(events).save(event);
        assertThat(result.objectTypeId()).isEqualTo(legacy);
        assertThat(result.iconTile().tilesetId()).isEqualTo(4L);
        assertThat(result.iconTile().tileIndex()).isEqualTo(6);
        assertThat(result.properties()).containsEntry("open", true);
    }

    @Test
    void rejectsIconFromAnotherProject() {
        var other = mock(ProjectEntity.class);
        when(other.getId()).thenReturn(9L);
        var tileset = new TilesetEntity();
        tileset.setProject(other);
        when(access.requireOwnedTileset(4L, "owner")).thenReturn(tileset);
        assertThatIllegalArgumentException().isThrownBy(() ->
                service.createEvent(2L, "owner", request(0, 0, new IconTileRequest(4L, 6))))
                .withMessage("Event icon tileset must belong to the same project.");
        verifyNoInteractions(events);
    }

    @Test
    void rejectsOutOfBoundsBeforeSaving() {
        assertThatIllegalArgumentException().isThrownBy(() -> service.createEvent(2L, "owner", request(5, 0, null)))
                .withMessage("Event coordinates are outside the map bounds.");
        assertThatIllegalArgumentException().isThrownBy(() -> service.updateEvent(3L, "owner", request(0, 3, null)))
                .withMessage("Event coordinates are outside the map bounds.");
        verifyNoInteractions(events);
    }

    @Test
    void deniesUnownedMapsAndEvents() {
        var denied = new SecurityException();
        when(access.requireOwnedMap(2L, "other")).thenThrow(denied);
        when(access.requireOwnedEvent(3L, "other")).thenThrow(denied);
        assertThatThrownBy(() -> service.listEvents(2L, "other")).isSameAs(denied);
        assertThatThrownBy(() -> service.createEvent(2L, "other", request(0, 0, null))).isSameAs(denied);
        assertThatThrownBy(() -> service.updateEvent(3L, "other", request(0, 0, null))).isSameAs(denied);
        assertThatThrownBy(() -> service.deleteEvent(3L, "other")).isSameAs(denied);
        verifyNoInteractions(events);
    }
}
