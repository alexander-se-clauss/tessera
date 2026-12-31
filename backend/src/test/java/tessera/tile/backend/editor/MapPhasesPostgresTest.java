package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.json.JsonMapper;
import tessera.tile.backend.editor.EditorDtos.*;
import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.audio.AudioClipService;
import tessera.tile.backend.editor.audio.AudioFiles;
import tessera.tile.backend.editor.model.*;
import tessera.tile.backend.editor.model.PlacementEditsData.Change;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;
import tessera.tile.backend.editor.tileset.TilesetService;

/** Stores what the story phases change on a map. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class MapPhasesPostgresTest {
    private static final String SEARCH = "00000000-0000-4000-8000-000000000001";
    private static final String HOMECOMING = "00000000-0000-4000-8000-000000000002";

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private ProjectService projects;
    @Autowired private TilesetService tilesets;
    @Autowired private ObjectTypeService objectTypes;
    @Autowired private EnemyTypeService enemyTypes;
    @Autowired private AudioClipService clips;
    @Autowired private MapService maps;
    @Autowired private MapEventService events;
    @Autowired private JdbcTemplate jdbc;
    /** The one of the web layer. */
    @Autowired private JsonMapper json;

    private long projectId;
    private long otherProjectId;
    private long spriteId;
    private MapResponse town;
    /** Stands at (1, 1) in Standard. */
    private PlacedNpcData scout;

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
        projectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", userId);
        otherProjectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Other') RETURNING id", userId);
        projects.updateStory(projectId, "alex", new StoryData(0, List.of(new StoryData.Phase(SEARCH, "Search"), new StoryData.Phase(HOMECOMING, "Homecoming"))));
        spriteId = createTileset(projectId, AssetType.CHARACTER);
        town = maps.createMap(projectId, "alex", new MapCreateRequest("Town", 5, 4, 16, 16, null, null, null));
        scout = npc(1, 1);
    }

    // ── Storing and resolving ───────────────────────────────────────────────

    @Test
    void aMapFromBeforeHasNoChangesAndCanBeSaved() {
        assertThat(town.phases()).isEmpty();
        assertThat(save(List.of(scout), null).phases()).isEmpty();
        assertThat(npcsIn()).containsExactly(List.of(scout));
    }

    @Test
    void aMoveIsInheritedAndLeavesEarlierPhasesAlone() {
        save(List.of(scout), List.of(npcs(SEARCH, change(scout, Map.of("x", 3, "y", 2)))));
        assertThat(npcsIn()).containsExactly(List.of(scout), List.of(at(scout, 3, 2)));
        assertThat(jdbc.queryForObject("SELECT phases -> 0 -> 'npcs' -> 'changed' -> 0 -> 'fields' FROM game_map", String.class))
                .isEqualTo("{\"x\": 3, \"y\": 2}");
    }

    @Test
    void untouchedFieldsStillFollowEarlierPhases() {
        var phases = List.of(
                npcs(SEARCH, change(scout, Map.of("x", 3, "y", 2))),
                npcs(HOMECOMING, change(scout, Map.of("facing", "left"))));
        save(List.of(scout), phases);
        var turned = new PlacedNpcData(scout.id(), spriteId, 1, 1, Facing.UP, null);
        save(List.of(turned), phases);
        assertThat(npcsIn()).containsExactly(
                List.of(turned), List.of(at(turned, 3, 2)), List.of(new PlacedNpcData(scout.id(), spriteId, 3, 2, Facing.LEFT, null)));
    }

    @Test
    void aReplacementHasItsOwnIdentityAndCanChangeLater() {
        var guard = npc(1, 1);
        save(List.of(scout), List.of(
                npcs(SEARCH, new PlacementEditsData<>(List.of(guard), null, List.of(scout.id()))),
                npcs(HOMECOMING, change(guard, Map.of("x", 0, "y", 0)))));
        assertThat(npcsIn()).containsExactly(List.of(scout), List.of(guard), List.of(at(guard, 0, 0)));

        assertProblem(() -> save(List.of(scout), List.of(npcs(SEARCH, new PlacementEditsData<>(List.of(scout), null, List.of(scout.id()))))), "Search");
        // Reverting shows the inherited one again.
        save(List.of(scout), List.of());
        assertThat(npcsIn()).containsExactly(List.of(scout));
    }

    @Test
    void phasesAreStoredInTheOrderOfTheStoryAndWithoutEmptyOnes() {
        save(List.of(scout), List.of(npcs(HOMECOMING, change(scout, Map.of("facing", "up"))), npcs(SEARCH, change(scout, Map.of("facing", "left")))));
        assertThat(reload().phases()).extracting(PhaseEditsData::phaseId).containsExactly(SEARCH, HOMECOMING);
        assertThat(save(List.of(scout), List.of(npcs(SEARCH, change(scout, Map.of())))).phases()).isEmpty();
    }

    @Test
    void enemiesAndObjectsChangeInTheSameWay() {
        var type = objectType();
        var barricade = new MapObjectData(UUID.randomUUID(), type, 2, 2, Map.of("initialStateId", "closed", "solidOverride", true));
        var slime = enemy(0, 0, null);
        var boss = enemy(4, 3, "off");
        var fields = new HashMap<String, Object>();
        fields.put("properties", properties("initialStateId", "open", "solidOverride", null));
        town = maps.updateMap(town.id(), "alex", request(List.of(barricade), List.of(slime), List.of(), List.of(
                new PhaseEditsData(SEARCH, new PlacementEditsData<>(null, List.of(new Change(barricade.id(), fields)), null),
                        new PlacementEditsData<>(List.of(boss), List.of(new Change(slime.id(), Map.of("triggerId", "gate", "isBoss", true))), null), null),
                new PhaseEditsData(HOMECOMING, new PlacementEditsData<>(null, null, List.of(barricade.id())),
                        new PlacementEditsData<>(null, null, List.of(slime.id())), null))));

        var resolved = resolve();
        assertThat(resolved.get(1).objects()).containsExactly(new MapObjectData(barricade.id(), type, 2, 2, Map.of("initialStateId", "open")));
        assertThat(resolved.get(1).enemies()).containsExactly(
                new PlacedEnemyData(slime.id(), slime.enemyTypeId(), 0, 0, Facing.DOWN, "gate", EnemyReturn.NEVER, null, true), boss);
        assertThat(resolved.get(2).objects()).isEmpty();
        assertThat(resolved.get(2).enemies()).containsExactly(boss);
    }

    @Test
    void enemiesOfAPhaseNeedAReturnSetting() {
        var slime = enemy(0, 0, null);
        var added = new PlacedEnemyData(UUID.randomUUID(), slime.enemyTypeId(), 4, 3, Facing.DOWN, null, null);
        var fields = new HashMap<String, Object>();
        fields.put("returns", null);
        for (var edits : List.of(new PlacementEditsData<>(List.of(added), null, null),
                new PlacementEditsData<PlacedEnemyData>(null, List.of(new Change(slime.id(), fields)), null))) {
            assertProblem(() -> maps.updateMap(town.id(), "alex", request(List.of(), List.of(slime), List.of(),
                    List.of(new PhaseEditsData(SEARCH, null, edits, null)))), "\"Search\"", "needs a setting for when it returns");
        }
    }

    @Test
    void aPhaseCanChangeAndResetTheDropsOfAPlacement() {
        Map<String, Object> many = Map.of("heart", 25, "rupee1", 6, "rupee5", 3, "rupee10", 1);
        Map<String, Object> none = Map.of("heart", 0, "rupee1", 0, "rupee5", 0, "rupee10", 0);
        var type = objectType();
        var bush = new MapObjectData(UUID.randomUUID(), type, 2, 2, Map.of("drops", many));
        var plain = enemy(0, 0, null);
        var slime = new PlacedEnemyData(plain.id(), plain.enemyTypeId(), 0, 0, Facing.DOWN, null, EnemyReturn.NEVER, null, false, many);
        town = maps.updateMap(town.id(), "alex", request(List.of(bush), List.of(slime), List.of(), List.of(
                dropsOf(SEARCH, bush, slime, none), dropsOf(HOMECOMING, bush, slime, null))));

        var resolved = resolve();
        assertThat(resolved).extracting(phase -> phase.objects().getFirst().properties().get("drops")).containsExactly(many, none, null);
        assertThat(resolved).extracting(phase -> phase.enemies().getFirst().drops()).containsExactly(many, none, null);

        var tooMany = Map.<String, Object>of("heart", 100, "rupee1", 1, "rupee5", 0, "rupee10", 0);
        assertProblem(() -> maps.updateMap(town.id(), "alex", request(List.of(bush), List.of(slime), List.of(), List.of(
                dropsOf(SEARCH, bush, slime, tooMany)))), "object at (2, 2)", "more than 100%");
    }

    @Test
    void aPhaseCanChangeAndRemoveTheResetOverrideOfAnObject() {
        var bush = new MapObjectData(UUID.randomUUID(), objectType(), 2, 2, Map.of("resetOverride", "never"));
        town = maps.updateMap(town.id(), "alex", request(List.of(bush), List.of(), List.of(), List.of(
                resetOf(SEARCH, bush, "on_respawn"), resetOf(HOMECOMING, bush, null))));
        assertThat(resolve()).extracting(phase -> phase.objects().getFirst().properties().get("resetOverride")).containsExactly("never", "on_respawn", null);

        assertProblem(() -> maps.updateMap(town.id(), "alex", request(List.of(bush), List.of(), List.of(), List.of(
                resetOf(SEARCH, bush, "sometimes")))), "object at (2, 2)", "is unknown");
    }

    private static PhaseEditsData resetOf(String phaseId, MapObjectData object, String behavior) {
        return new PhaseEditsData(phaseId,
                new PlacementEditsData<>(null, List.of(new Change(object.id(), Map.of("properties", properties("resetOverride", behavior)))), null), null, null);
    }

    private static PhaseEditsData dropsOf(String phaseId, MapObjectData object, PlacedEnemyData enemy, Map<String, Object> drops) {
        return new PhaseEditsData(phaseId,
                new PlacementEditsData<>(null, List.of(new Change(object.id(), Map.of("properties", properties("drops", drops)))), null),
                new PlacementEditsData<>(null, List.of(new Change(enemy.id(), properties("drops", drops))), null), null);
    }

    /** Fractions must not be cut off while the request is read. */
    @Test
    void theApiKeepsFractionsOfDropsSoThatTheyAreRejected() {
        String drops = "{\"heart\": 0.5, \"rupee1\": 0, \"rupee5\": 0, \"rupee10\": 0}";
        var enemy = json.readValue("{\"x\": 0, \"y\": 0, \"drops\": %s}".formatted(drops), PlacedEnemyRequest.class);
        var config = json.readValue("{\"drops\": %s}".formatted(drops), EnemyConfigRequest.class);
        for (Object read : List.of(enemy.drops(), config.drops())) {
            assertProblem(() -> DropValidation.requireValid(read, "it"), "whole percentages");
        }
    }

    @Test
    void theApiSendsAndReadsTheSameJson() {
        String phases = """
                [{"phaseId":"%s","objects":{"added":[],"changed":[],"removed":[]},"enemies":{"added":[],"changed":[],"removed":[]},\
                "npcs":{"added":[],"changed":[{"id":"%s","fields":{"messageId":null,"x":3,"y":2}}],"removed":[]}}]""".formatted(SEARCH, scout.id());
        save(List.of(scout), List.of(json.readValue(phases, PhaseEditsData[].class)));
        assertThat(json.readTree(json.writeValueAsString(reload().phases()))).isEqualTo(json.readTree(phases));
        // Reading a map changes nothing.
        assertThat(reload().version()).isEqualTo(town.version());

        var partial = json.readValue("[{\"phaseId\":\"%s\",\"npcs\":{\"removed\":[\"%s\"]}}]".formatted(SEARCH, scout.id()), PhaseEditsData[].class);
        save(List.of(scout), List.of(partial));
        assertThat(npcsIn()).containsExactly(List.of(scout), List.of());
    }

    // ── Conflicts ───────────────────────────────────────────────────────────

    @Test
    void anEarlierChangeCannotTakeACellOfALaterPhase() {
        var guard = npc(3, 3);
        var phases = List.of(npcs(SEARCH, new PlacementEditsData<>(List.of(guard), null, null)));
        save(List.of(scout), phases);
        assertProblem(() -> save(List.of(at(scout, 3, 3)), phases), "\"Search\"", "(3, 3)");
        // Also when the client does not know the phases.
        assertProblem(() -> save(List.of(at(scout, 3, 3)), null), "\"Search\"", "(3, 3)");
        assertThat(npcsIn()).containsExactly(List.of(scout), List.of(scout, guard));
    }

    @Test
    void aChangeOfSomethingThatIsGoneIsRejected() {
        var phases = List.of(npcs(SEARCH, change(scout, Map.of("facing", "up"))));
        save(List.of(scout), phases);
        assertProblem(() -> save(List.of(), phases), "\"Search\"", "(1, 1)");
        assertProblem(() -> save(List.of(scout), List.of(
                npcs(SEARCH, new PlacementEditsData<>(null, null, List.of(scout.id()))),
                npcs(HOMECOMING, change(scout, Map.of("x", 2, "y", 0))))), "\"Homecoming\"", "(2, 0)");
    }

    @Test
    void aRemovalOfSomethingThatIsGoneIsDropped() {
        var phases = List.of(npcs(SEARCH, new PlacementEditsData<>(null, null, List.of(scout.id()))));
        save(List.of(scout), phases);
        assertThat(save(List.of(), phases).phases()).isEmpty();
    }

    @Test
    void duplicatesOfAnOlderMapAreTolerated() {
        var twin = npc(1, 1);
        var turn = List.of(npcs(SEARCH, change(scout, Map.of("facing", "up"))));
        save(List.of(scout, twin), turn);
        assertProblem(() -> save(List.of(scout, twin), List.of(npcs(SEARCH, new PlacementEditsData<>(List.of(npc(1, 1)), null, null)))), "(1, 1)");
    }

    @Test
    void theMapCannotShrinkBelowALaterPhase() {
        var phases = List.of(npcs(SEARCH, change(scout, Map.of("x", 4, "y", 1))));
        save(List.of(scout), phases);
        var smaller = new MapUpdateRequest("Town", 4, 4, 16, 16, layers(), List.of(), List.of(), requests(List.of(scout)), null, null, town.version());
        assertProblem(() -> maps.updateMap(town.id(), "alex", smaller), "\"Search\"", "(4, 1)");
    }

    @Test
    void rejectsChangesThatAreNotValid() {
        for (Map<String, Object> fields : List.<Map<String, Object>>of(
                Map.of("x", 2), Map.of("x", "2", "y", "2"), Map.of("id", UUID.randomUUID().toString()), Map.of("facing", "north"),
                Map.of("speed", 2), Map.of("x", -1, "y", 0), properties("spriteId", null, "facing", "up"))) {
            assertProblem(() -> save(List.of(scout), List.of(npcs(SEARCH, change(scout, fields)))), "\"Search\"");
        }
        var both = new PlacementEditsData<PlacedNpcData>(null, List.of(new Change(scout.id(), Map.of("facing", "up"))), List.of(scout.id()));
        assertProblem(() -> save(List.of(scout), List.of(npcs(SEARCH, both))), "\"Search\"");
        assertProblem(() -> save(List.of(scout), List.of(npcs(UUID.randomUUID().toString(), change(scout, Map.of("facing", "up"))))), "story phase");
        assertProblem(() -> save(List.of(scout), List.of(npcs(SEARCH, change(scout, Map.of())), npcs(SEARCH, change(scout, Map.of())))), "once");
        assertThat(reload().phases()).isEmpty();
    }

    @Test
    void referencesOfPhasesAreChecked() {
        long foreign = createTileset(otherProjectId, AssetType.CHARACTER);
        long checkpoint = insert("INSERT INTO map_event (map_id, name, x, y, type, properties) VALUES (?, 'Event', 0, 0, 'CHECKPOINT', '{}') RETURNING id", town.id());
        for (Map<String, Object> fields : List.<Map<String, Object>>of(Map.of("spriteId", foreign), Map.of("messageId", checkpoint))) {
            assertThatIllegalArgumentException().isThrownBy(() -> save(List.of(scout), List.of(npcs(SEARCH, change(scout, fields)))));
        }
        var ghost = new PlacedEnemyData(UUID.randomUUID(), UUID.randomUUID(), 0, 0, Facing.DOWN, null, EnemyReturn.NEVER);
        assertThatThrownBy(() -> maps.updateMap(town.id(), "alex", request(List.of(), List.of(), List.of(), List.of(
                new PhaseEditsData(SEARCH, null, new PlacementEditsData<>(List.of(ghost), null, null), null))))).isInstanceOf(NotFoundException.class);
    }

    @Test
    void anOutdatedMapCannotReplaceThePhases() {
        var outdated = town;
        save(List.of(scout), List.of(npcs(SEARCH, change(scout, Map.of("facing", "up")))));
        town = outdated;
        assertConflict(() -> save(List.of(scout), List.of()), "changed elsewhere");
        assertThat(reload().phases()).hasSize(1);
    }

    // ── What the phases use ─────────────────────────────────────────────────

    @Test
    void whatOnlyAPhaseUsesCannotBeDeleted() {
        long innkeeper = createTileset(projectId, AssetType.CHARACTER);
        var clip = clips.storeClip(projectId, "alex", AudioKind.MUSIC, new MockMultipartFile("file", "a.wav", "audio/wav", AudioFiles.wav()));
        var type = objectType();
        var crate = new MapObjectData(UUID.randomUUID(), type, 2, 2, Map.of());
        var boss = enemy(4, 3, clip.reference());
        town = maps.updateMap(town.id(), "alex", request(List.of(), List.of(), List.of(scout), List.of(new PhaseEditsData(SEARCH,
                new PlacementEditsData<>(List.of(crate), null, null), new PlacementEditsData<>(List.of(boss), null, null), change(scout, Map.of("spriteId", (int) innkeeper))))));

        assertConflict(() -> tilesets.deleteTileset(innkeeper, "alex"), "Town");
        assertConflict(() -> objectTypes.deleteObjectType(type, "alex"), "Town");
        assertConflict(() -> enemyTypes.deleteEnemyType(boss.enemyTypeId(), "alex"), "Town");
        assertConflict(() -> clips.deleteClip(clip.id(), "alex"), "Town");
        var story = projects.getProject(projectId, "alex").story();
        assertConflict(() -> projects.updateStory(projectId, "alex", new StoryData(story.revision(), List.of(story.phases().getLast()))), "\"Search\"", "Town");

        save(List.of(scout), List.of());
        tilesets.deleteTileset(innkeeper, "alex");
        clips.deleteClip(clip.id(), "alex");
        projects.updateStory(projectId, "alex", new StoryData(story.revision(), List.of()));
    }

    // ── Events that advance the story ───────────────────────────────────────

    @Test
    void anEventAdvancesTheStoryOnlyFromAPhaseThatAnotherOneFollows() {
        for (String source : new String[] {StoryValidation.STANDARD_ID, SEARCH}) {
            var created = events.createEvent(town.id(), "alex", milestone(source));
            assertThat(events.listEvents(town.id(), "alex")).filteredOn(event -> event.id().equals(created.id())).singleElement()
                    .satisfies(event -> assertThat(event.properties()).isEqualTo(milestone(source).properties()));
        }
        assertProblem(() -> events.createEvent(town.id(), "alex", milestone(HOMECOMING)), "last");
        assertProblem(() -> events.createEvent(town.id(), "alex", milestone(UUID.randomUUID().toString())), "Choose a phase");
        assertProblem(() -> events.createEvent(town.id(), "alex", milestone(null)), "Choose a phase");
    }

    @Test
    void theSourceOfAnEventCannotBeDeletedAndCanBecomeTheLastPhase() {
        long eventId = events.createEvent(town.id(), "alex", milestone(SEARCH)).id();
        var story = projects.getProject(projectId, "alex").story();
        assertConflict(() -> projects.updateStory(projectId, "alex", new StoryData(story.revision(), List.of(story.phases().getLast()))),
                "\"Search\"", "Milestone", "Town");

        projects.updateStory(projectId, "alex", new StoryData(story.revision(), List.of(story.phases().getFirst())));
        // Saved as it is, but no longer accepted for another event.
        events.updateEvent(eventId, "alex", milestone(SEARCH));
        assertProblem(() -> events.createEvent(town.id(), "alex", milestone(SEARCH)), "last");

        events.updateEvent(eventId, "alex", milestone(StoryValidation.STANDARD_ID));
        projects.updateStory(projectId, "alex", new StoryData(story.revision() + 1, List.of()));
        assertProblem(() -> events.createEvent(town.id(), "alex", milestone(StoryValidation.STANDARD_ID)), "last");
    }

    @Test
    void anAnswerFollowsTheSameRulesAsAnEvent() {
        long eventId = events.createEvent(town.id(), "alex", question(StoryValidation.STANDARD_ID, SEARCH)).id();
        assertThat(events.listEvents(town.id(), "alex")).singleElement()
                .satisfies(event -> assertThat(event.properties()).isEqualTo(question(StoryValidation.STANDARD_ID, SEARCH).properties()));
        assertProblem(() -> events.createEvent(town.id(), "alex", question(SEARCH, HOMECOMING)), "Dialog step 1, answer 2", "last");
        assertProblem(() -> events.createEvent(town.id(), "alex", question("gone", SEARCH)), "Dialog step 1, answer 1", "Choose a phase");

        var story = projects.getProject(projectId, "alex").story();
        assertConflict(() -> projects.updateStory(projectId, "alex", new StoryData(story.revision(), List.of(story.phases().getLast()))),
                "\"Search\"", "Elder", "Town");
        projects.updateStory(projectId, "alex", new StoryData(story.revision(), List.of(story.phases().getFirst())));
        events.updateEvent(eventId, "alex", question(SEARCH, StoryValidation.STANDARD_ID));
        assertProblem(() -> events.createEvent(town.id(), "alex", question(StoryValidation.STANDARD_ID, SEARCH)), "answer 2", "last");
    }

    /** A message with two answers. */
    private static EventRequest question(String first, String second) {
        return new EventRequest("Elder", 1, 2, MapEventType.MESSAGE, null, DialogValidationTest.properties("""
                {"entryId":"a","nodes":[{"id":"a","text":"Will you help?","choices":[
                  {"id":"x","label":"Yes","fromPhase":"%s"},{"id":"y","label":"Sure","fromPhase":"%s"},{"id":"z","label":"No"}]}]}
                """.formatted(first, second)), null);
    }

    private static EventRequest milestone(String source) {
        Map<String, Object> properties = source == null ? Map.of("activation", "on_enter") : Map.of("activation", "on_enter", "fromPhase", source);
        return new EventRequest("Milestone", 1, 2, MapEventType.ADVANCE_STORY, null, properties, null);
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    private static void assertProblem(ThrowingCallable action, String... parts) {
        assertThatIllegalArgumentException().isThrownBy(action).satisfies(error -> assertThat(error.getMessage()).contains(parts));
    }

    private static void assertConflict(ThrowingCallable action, String... parts) {
        assertThatThrownBy(action).isInstanceOfSatisfying(ResponseStatusException.class, error -> {
            assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(error.getReason()).contains(parts);
        });
    }

    private PlacedNpcData npc(int x, int y) {
        return new PlacedNpcData(UUID.randomUUID(), spriteId, x, y, Facing.DOWN, null);
    }

    private static PlacedNpcData at(PlacedNpcData npc, int x, int y) {
        return new PlacedNpcData(npc.id(), npc.spriteId(), x, y, npc.facing(), npc.messageId());
    }

    private PlacedEnemyData enemy(int x, int y, String music) {
        var config = new EnemyConfigRequest(2.0, new CollisionBoxRequest(8, 8, 0, 0),
                new EnemyMovementRequest(EnemyMovementType.STAND, null, null, null), 1, 1, List.of(), null, List.of(), Map.of(), Map.of("heart", 0, "rupee1", 0, "rupee5", 0, "rupee10", 0));
        var type = enemyTypes.createEnemyType(projectId, "alex", new EnemyTypeRequest("Slime", spriteId, config));
        return new PlacedEnemyData(UUID.randomUUID(), type.id(), x, y, Facing.DOWN, null, EnemyReturn.NEVER, music, false);
    }

    private UUID objectType() {
        long sheet = createTileset(projectId, AssetType.ENVIRONMENT);
        return objectTypes.createObjectType(projectId, "alex", new ObjectTypeRequest("Crate", "decoration", sheet, 1, 1, Map.of())).id();
    }

    private static Map<String, Object> properties(Object... entries) {
        Map<String, Object> result = new HashMap<>();
        for (int index = 0; index < entries.length; index += 2) result.put((String) entries[index], entries[index + 1]);
        return result;
    }

    private static PlacementEditsData<PlacedNpcData> change(PlacedNpcData npc, Map<String, Object> fields) {
        return new PlacementEditsData<>(null, List.of(new Change(npc.id(), fields)), null);
    }

    private static PhaseEditsData npcs(String phaseId, PlacementEditsData<PlacedNpcData> edits) {
        return new PhaseEditsData(phaseId, null, null, edits);
    }

    private MapResponse reload() {
        return maps.getMap(town.id(), "alex");
    }

    private List<MapPlacements> resolve() {
        MapResponse map = reload();
        return MapPlacements.ofAllPhases(new MapPlacements(map.objects(), map.enemies(), map.npcs()), map.phases());
    }

    /** In Standard and in each phase with changes. */
    private List<List<PlacedNpcData>> npcsIn() {
        return resolve().stream().map(MapPlacements::npcs).toList();
    }

    private MapResponse save(List<PlacedNpcData> npcs, List<PhaseEditsData> phases) {
        town = maps.updateMap(town.id(), "alex", request(List.of(), List.of(), npcs, phases));
        return town;
    }

    private MapUpdateRequest request(List<MapObjectData> objects, List<PlacedEnemyData> enemies, List<PlacedNpcData> npcs, List<PhaseEditsData> phases) {
        return new MapUpdateRequest(town.name(), town.width(), town.height(), 16, 16, layers(),
                objects.stream().map(object -> new MapObjectRequest(object.id(), object.objectTypeId(), object.x(), object.y(), object.properties())).toList(),
                enemies.stream().map(enemy -> new PlacedEnemyRequest(enemy.id(), enemy.enemyTypeId(), enemy.x(), enemy.y(), enemy.facing(),
                        enemy.triggerId(), enemy.returns(), enemy.music(), enemy.isBoss(), enemy.drops())).toList(),
                requests(npcs), phases, null, town.version());
    }

    private static List<PlacedNpcRequest> requests(List<PlacedNpcData> npcs) {
        return npcs.stream().map(npc -> new PlacedNpcRequest(npc.id(), npc.spriteId(), npc.x(), npc.y(), npc.facing(), npc.messageId())).toList();
    }

    private List<LayerRequest> layers() {
        return town.layers().stream().map(layer -> new LayerRequest(
                layer.id(), layer.name(), layer.type(), layer.visible(), layer.locked(), layer.order(), List.<TileCellRequest>of())).toList();
    }

    private long createTileset(long project, AssetType type) {
        return tilesets.createTileset(project, "alex", new TilesetRequest(
                "Sheet", "data:image/png;base64,AA==", type, null, null, null, null, null, null, null, null)).id();
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
