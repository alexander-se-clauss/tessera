package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tessera.tile.backend.editor.EditorDtos.EventRequest;
import tessera.tile.backend.editor.EditorDtos.IconTileRequest;
import tessera.tile.backend.editor.model.*;

class MapEventServiceTest {
    private final EditorAccessService access = mock(EditorAccessService.class);
    private final MapEventRepository events = mock(MapEventRepository.class);
    private final MapEventService service = new MapEventService(events, access, new SoundReferences(mock()), mock(), mock());
    private final GameMapEntity map = new GameMapEntity();
    private final MapEventEntity event = new MapEventEntity();

    @BeforeEach
    void setup() {
        var project = mock(ProjectEntity.class);
        when(project.getId()).thenReturn(1L);
        when(project.getEquipment()).thenReturn(EquipmentData.EMPTY);
        map.setProject(project);
        map.setWidth(5);
        map.setHeight(3);
        event.setMap(map);
        when(access.requireOwnedMap(2L, "owner")).thenReturn(map);
        when(access.requireOwnedEvent(3L, "owner")).thenReturn(event);
        when(events.save(any(MapEventEntity.class))).thenAnswer(call -> call.getArgument(0));
    }

    private EventRequest request(int x, int y, IconTileRequest icon) {
        return new EventRequest(" Door ", x, y, MapEventType.TRIGGER, icon, Map.of());
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "trigger | firesTriggerId | The field \"firesTriggerId\" of the event is not supported anymore. Reload the editor.",
            "warp | interaction | The field \"interaction\" of the warp is not supported anymore. Reload the editor.",
            "checkpoint | interaction | The field \"interaction\" of the checkpoint is not supported anymore. Reload the editor."
    })
    void rejectsFieldsOfOldEditorsWithoutChangingTheEvent(String type, String field, String message) {
        event.setName("Old");
        var request = new EventRequest("New", 0, 0, MapEventType.fromValue(type), null, Map.of(field, "door"));
        assertThatIllegalArgumentException().isThrownBy(() -> service.createEvent(2L, "owner", request)).withMessage(message);
        assertThatIllegalArgumentException().isThrownBy(() -> service.updateEvent(3L, "owner", request)).withMessage(message);
        assertThat(event.getName()).isEqualTo("Old");
        verifyNoInteractions(events);
    }

    @ParameterizedTest
    @ValueSource(strings = {"warp", "trigger", "checkpoint", "message", "sound"})
    void updateKeepsEverySavedType(String type) {
        Map<String, Object> properties = Map.of("note", "kept");
        var result = service.updateEvent(3L, "owner",
                new EventRequest("Old", 1, 2, MapEventType.fromValue(type), null, properties));
        assertThat(result.type().getValue()).isEqualTo(type);
        assertThat(result.properties()).isEqualTo(properties);
    }

    @ParameterizedTest
    @ValueSource(strings = {"npc", "door", "item", "teleport", "script", "custom", ""})
    void hasNoRetiredTypes(String type) {
        assertThatIllegalArgumentException().isThrownBy(() -> MapEventType.fromValue(type)).withMessage("Unknown event type: " + type);
    }

    @Test
    void savesGameEndWithVictoryMessage() {
        Map<String, Object> properties = Map.of("activation", "on_enter", "victoryMessage", "Village saved!");
        var result = service.createEvent(2L, "owner",
                new EventRequest("Game End", 1, 2, MapEventType.fromValue("game_end"), null, properties));
        assertThat(result.type().getValue()).isEqualTo("game_end");
        assertThat(result.properties()).isEqualTo(properties);
    }

    @Test
    void createAppliesDefaults() {
        var result = service.createEvent(2L, "owner", request(4, 2, null));
        assertThat(result.name()).isEqualTo("Door");
        assertThat(result.x()).isEqualTo(4);
        assertThat(result.y()).isEqualTo(2);
        assertThat(result.properties()).isEmpty();
    }

    @Test
    void updateStoresIcon() {
        var tileset = new TilesetEntity();
        tileset.setProject(map.getProject());
        when(access.requireOwnedTileset(4L, "owner")).thenReturn(tileset);
        var result = service.updateEvent(3L, "owner", new EventRequest("Exit", 1, 2, MapEventType.TRIGGER,
                new IconTileRequest(4L, 6), Map.of("open", true)));
        verify(events).save(event);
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

    private EventRequest shop() {
        return new EventRequest("Shop", 0, 0, MapEventType.MESSAGE, null, DialogValidationTest.properties(DialogValidationTest.SHOP));
    }

    private void addItem() {
        when(map.getProject().getEquipment()).thenReturn(new EquipmentData(1,
                List.of(new EquipmentData.Item("bottle", "Bottle", null, null, null)), List.of()));
    }

    private void addCheckpoint(ProjectEntity project, MapEventType type) {
        var otherMap = new GameMapEntity();
        otherMap.setProject(project);
        var checkpoint = new MapEventEntity();
        checkpoint.setMap(otherMap);
        checkpoint.setType(type);
        when(events.findById(7L)).thenReturn(Optional.of(checkpoint));
    }

    @Test
    void savesADialogWithAnItemAndACheckpointOfAnyMap() {
        addItem();
        addCheckpoint(map.getProject(), MapEventType.CHECKPOINT);
        assertThat(service.createEvent(2L, "owner", shop()).properties()).isEqualTo(shop().properties());
    }

    @Test
    void rejectsADialogWithAnUnknownItem() {
        addCheckpoint(map.getProject(), MapEventType.CHECKPOINT);
        assertThatIllegalArgumentException().isThrownBy(() -> service.createEvent(2L, "owner", shop()))
                .withMessage("Dialog step 2, answer 1, requests entry 1 requires an item that the project does not have.");
        verify(events, never()).save(any());
    }

    @Test
    void rejectsADialogWithAnUnknownCheckpoint() {
        addItem();
        String message = "Dialog step 2, answer 1 requires a checkpoint that the project does not have.";
        assertThatIllegalArgumentException().isThrownBy(() -> service.createEvent(2L, "owner", shop())).withMessage(message);
        addCheckpoint(map.getProject(), MapEventType.WARP);
        assertThatIllegalArgumentException().isThrownBy(() -> service.createEvent(2L, "owner", shop())).withMessage(message);
        var other = mock(ProjectEntity.class);
        when(other.getId()).thenReturn(9L);
        addCheckpoint(other, MapEventType.CHECKPOINT);
        assertThatIllegalArgumentException().isThrownBy(() -> service.createEvent(2L, "owner", shop())).withMessage(message);
    }

    @Test
    void keepsStoredReferencesThatWereDeleted() {
        event.setProperties(shop().properties());
        assertThat(service.updateEvent(3L, "owner", shop()).properties()).isEqualTo(shop().properties());
    }

    @Test
    void checksDialogsOnlyInMessages() {
        Map<String, Object> properties = Map.of("dialog", "old");
        assertThat(service.updateEvent(3L, "owner", new EventRequest("Old", 0, 0, MapEventType.TRIGGER, null, properties)).properties())
                .isEqualTo(properties);
        assertThatIllegalArgumentException().isThrownBy(() -> service.updateEvent(3L, "owner",
                new EventRequest("Old", 0, 0, MapEventType.MESSAGE, null, properties)));
    }

    @Test
    void storesOnlyCurrentItemTypes() {
        for (Map<String, Object> interaction : List.of(Map.<String, Object>of("type", "item"), Map.<String, Object>of("type", "item", "itemType", "custom", "itemId", "rubie"))) {
            Map<String, Object> properties = Map.of("interaction", interaction);
            var request = new EventRequest("Gate", 0, 0, MapEventType.TRIGGER, null, properties);
            assertThat(service.updateEvent(3L, "owner", request).properties()).isEqualTo(properties);
        }
        var request = new EventRequest("Gate", 0, 0, MapEventType.TRIGGER, null, Map.of("interaction", Map.of("type", "item", "itemType", "smallkey")));
        assertThatIllegalArgumentException().isThrownBy(() -> service.createEvent(2L, "owner", request))
                .withMessage("The type of the required item of the event is unknown.");
    }

    @Test
    void rejectsUnknownGiftEquipment() {
        var properties = DialogValidationTest.properties("""
                {"entryId":"a","nodes":[{"id":"a","text":"Gift","rewards":[{"itemType":"equipment","itemId":"missing","amount":1}]}]}
                """);
        var request = new EventRequest("Gift", 0, 0, MapEventType.MESSAGE, null, properties);
        assertThatIllegalArgumentException().isThrownBy(() -> service.createEvent(2L, "owner", request))
                .withMessageContaining("item that the project does not have");
    }

    @Test
    void rejectsAStoredDialogWithACheckAndAReward() {
        String invalid = """
                {"entryId":"a","nodes":[{"id":"a","text":"Key?","requests":[{"itemType":"small_key","amount":1,"action":"check"}],"rewards":[{"itemType":"rupee","amount":5}]}]}
                """;
        var request = new EventRequest("Moved", 1, 1, MapEventType.MESSAGE, null, DialogValidationTest.properties(invalid));
        event.setProperties(DialogValidationTest.properties(invalid));
        assertThatIllegalArgumentException().isThrownBy(() -> service.updateEvent(3L, "owner", request)).withMessageContaining("but not both");
    }
}
