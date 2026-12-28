package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.EditorDtos.EventRequest;
import tessera.tile.backend.editor.model.MapEventType;

/** Events do not support object types, but old rows can have one. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class MapEventPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private MapEventService service;
    @Autowired private JdbcTemplate jdbc;

    private long mapId;
    private UUID ownType;
    private UUID foreignType;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void setUp() {
        jdbc.update("TRUNCATE user_account CASCADE");
        long userId = insert("INSERT INTO user_account (username, password_hash, role) VALUES ('alex', '-', 'USER') RETURNING id");
        long projectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", userId);
        long otherId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Other') RETURNING id", userId);
        mapId = insert("""
                INSERT INTO game_map (project_id, name, width, height, tile_width, tile_height, layers)
                VALUES (?, 'Map', 5, 4, 16, 16, '[]') RETURNING id
                """, projectId);
        ownType = createType(projectId);
        foreignType = createType(otherId);
    }

    @Test
    void rejectsEveryObjectTypeOnCreateAndUpdate() {
        long eventId = service.createEvent(mapId, "alex", request("Sign", null)).id();
        for (UUID typeId : new UUID[] {ownType, foreignType, UUID.randomUUID()}) {
            assertThatIllegalArgumentException().isThrownBy(
                    () -> service.createEvent(mapId, "alex", request("New", typeId)));
            assertThatIllegalArgumentException().isThrownBy(
                    () -> service.updateEvent(eventId, "alex", request("Changed", typeId)));
        }
        assertThat(service.listEvents(mapId, "alex")).singleElement().satisfies(event -> {
            assertThat(event.name()).isEqualTo("Sign");
            assertThat(event.objectTypeId()).isNull();
        });
    }

    @Test
    void updatesKeepTheTypeOfOldEvents() {
        long eventId = service.createEvent(mapId, "alex", request("Sign", null)).id();
        jdbc.update("UPDATE map_event SET object_type_id = ? WHERE id = ?", ownType, eventId);

        service.updateEvent(eventId, "alex", request("Renamed", null));
        assertThat(service.listEvents(mapId, "alex")).singleElement().satisfies(event -> {
            assertThat(event.name()).isEqualTo("Renamed");
            assertThat(event.objectTypeId()).isEqualTo(ownType);
        });
    }

    @Test
    void keepsTheTextOfAMessage() {
        Map<String, Object> properties = Map.of("text", "Beware!\n\n  <b>\"Turn back\"</b> …", "activation", "on_enter");
        service.createEvent(mapId, "alex", new EventRequest("message", 1, 2, MapEventType.MESSAGE, null, properties, null));
        assertThat(service.listEvents(mapId, "alex")).singleElement().satisfies(event -> {
            assertThat(event.type()).isEqualTo(MapEventType.MESSAGE);
            assertThat(event.properties()).isEqualTo(properties);
        });
    }

    @Test
    void keepsTheOrderAndLinksOfADialogAfterItsReferencesWereDeleted() {
        jdbc.update("""
                UPDATE project SET equipment = '{"revision": 1, "items": [{"id": "bottle", "name": "Bottle"}], "actionSets": []}'
                WHERE id = (SELECT project_id FROM game_map WHERE id = ?)
                """, mapId);
        long checkpointId = service.createEvent(mapId, "alex",
                new EventRequest("Checkpoint", 0, 0, MapEventType.CHECKPOINT, null, Map.of(), null)).id();
        String dialog = DialogValidationTest.SHOP.replace("\"checkpointId\": 7", "\"checkpointId\": " + checkpointId);
        Map<String, Object> properties = DialogValidationTest.properties(dialog);
        var request = new EventRequest("Shop", 1, 2, MapEventType.MESSAGE, null, properties, null);
        long eventId = service.createEvent(mapId, "alex", request).id();
        assertThat(service.listEvents(mapId, "alex")).filteredOn(event -> event.id() == eventId)
                .singleElement().satisfies(event -> assertThat(event.properties()).isEqualTo(properties));

        service.deleteEvent(checkpointId, "alex");
        jdbc.update("UPDATE project SET equipment = '{\"revision\": 2, \"items\": [], \"actionSets\": []}'");
        service.updateEvent(eventId, "alex", request);
        assertThatIllegalArgumentException().isThrownBy(() -> service.createEvent(mapId, "alex", request));
        assertThat(service.listEvents(mapId, "alex")).singleElement()
                .satisfies(event -> assertThat(event.properties()).isEqualTo(properties));
    }

    @Test
    void reloadsGiftsAndOrderedTrades() {
        jdbc.update("""
                UPDATE project SET equipment = '{"revision": 1, "items": [{"id": "sword", "name": "Sword"}], "actionSets": []}'
                WHERE id = (SELECT project_id FROM game_map WHERE id = ?)
                """, mapId);
        var properties = DialogValidationTest.properties("""
                {"entryId":"a","nodes":[
                  {"id":"a","text":"Gift","rewards":[{"itemType":"equipment","itemId":"sword","amount":1}]},
                  {"id":"c","text":"Your key?","nextId":"b","failureId":"a",
                    "requests":[{"action":"check","itemType":"small_key","amount":1}]},
                  {"id":"b","text":"Trade","choices":[{"id":"x","label":"Yes","failureId":"a",
                    "requests":[{"action":"handover","itemType":"rupee","amount":2},
                                {"action":"handover","itemType":"custom","itemId":"herb","amount":3}],
                    "rewards":[{"itemType":"equipment","itemId":"sword","amount":1},{"itemType":"heart","amount":2}]}]}]}
                """);
        var request = new EventRequest("Gift", 1, 2, MapEventType.MESSAGE, null, properties, null);
        service.createEvent(mapId, "alex", request);
        assertThat(service.listEvents(mapId, "alex")).singleElement()
                .satisfies(event -> assertThat(event.properties()).isEqualTo(properties));
    }

    /** Stored before checks and rewards were separated. */
    @Test
    void movesAnOlderDialogWithoutChangingItsEffects() {
        String older = """
                {"entryId": "a", "nodes": [{"id": "a", "text": "Key?", "nextId": "b", "rewards": [{"itemType": "rupee", "amount": 5}],
                  "requests": [{"itemType": "small_key", "amount": 1, "action": "check"}]}, {"id": "b", "text": "Welcome"}]}
                """;
        long eventId = service.createEvent(mapId, "alex", new EventRequest("Old", 1, 2, MapEventType.MESSAGE, null, Map.of(), null)).id();
        jdbc.update("UPDATE map_event SET properties = ?::jsonb WHERE id = ?", "{\"dialog\": %s}".formatted(older), eventId);
        var properties = DialogValidationTest.properties(older);
        service.updateEvent(eventId, "alex", new EventRequest("Old", 2, 2, MapEventType.MESSAGE, null, properties, null));
        assertThat(service.listEvents(mapId, "alex")).singleElement().satisfies(event -> {
            assertThat(event.x()).isEqualTo(2);
            assertThat(event.properties()).isEqualTo(properties);
        });
    }

    @Test
    void reloadsGameEndWithVictoryMessageAndTrigger() {
        Map<String, Object> properties = Map.of("activation", "on_trigger",
                "listener", Map.of("triggerId", "boss"), "victoryMessage", "Victory!\nVillage saved.");
        service.createEvent(mapId, "alex",
                new EventRequest("Game End", 1, 2, MapEventType.GAME_END, null, properties, null));
        assertThat(service.listEvents(mapId, "alex")).singleElement().satisfies(event -> {
            assertThat(event.type()).isEqualTo(MapEventType.GAME_END);
            assertThat(event.properties()).isEqualTo(properties);
        });
    }

    private EventRequest request(String name, UUID objectTypeId) {
        return new EventRequest(name, 1, 2, MapEventType.TRIGGER, null, Map.of(), objectTypeId);
    }

    private UUID createType(long projectId) {
        long tilesetId = insert("""
                INSERT INTO tileset (project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing, asset_type)
                VALUES (?, 'Props', '', 16, 16, 1, 1, 0, 0, 'ENVIRONMENT') RETURNING id
                """, projectId);
        return jdbc.queryForObject("""
                INSERT INTO object_type (project_id, tileset_id, name, category)
                VALUES (?, ?, 'Crate', 'decoration') RETURNING id
                """, UUID.class, projectId, tilesetId);
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
