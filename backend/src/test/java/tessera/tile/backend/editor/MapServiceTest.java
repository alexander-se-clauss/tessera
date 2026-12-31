package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;
import static org.springframework.test.util.ReflectionTestUtils.setField;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.security.access.AccessDeniedException;
import tessera.tile.backend.editor.EditorDtos.*;
import tessera.tile.backend.editor.MapDtos.*;
import tessera.tile.backend.editor.model.*;

class MapServiceTest {
    private static final UUID TYPE_ID = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID OBJECT_ID = UUID.fromString("00000000-0000-0000-0000-000000000002");

    private static final UUID ENEMY_ID = UUID.fromString("00000000-0000-0000-0000-000000000003");

    private final GameMapRepository maps = mock();
    private final MapGroupRepository groups = mock();
    private final EditorAccessService access = mock();
    private final MapEventRepository events = mock();
    private final TilesetRepository tilesets = mock();
    private final MapService service = new MapService(maps, groups, events, access, new SpriteReferences(tilesets), new SoundReferences(mock()), mock());
    private final ProjectEntity project = project(1L);
    private final GameMapEntity map = new GameMapEntity();

    @BeforeEach
    void setUp() {
        setField(map, "id", 7L);
        map.setProject(project);
        map.setName("Town");
        map.setWidth(20);
        map.setHeight(16);
        map.setLayers(List.of());
        when(access.requireOwnedProject(1L, "alex")).thenReturn(project);
        when(access.requireOwnedMap(7L, "alex")).thenReturn(map);
        when(maps.save(any(GameMapEntity.class))).thenAnswer(call -> call.getArgument(0));
        when(maps.saveAndFlush(any(GameMapEntity.class))).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void listsMapsInRepositoryOrder() {
        var older = new GameMapEntity();
        older.setProject(project);
        older.setName("Cave");
        when(maps.findByProjectIdOrderByUpdatedAtDesc(1L)).thenReturn(List.of(map, older));

        assertThat(service.listMaps(1L, "alex")).extracting(MapResponse::name).containsExactly("Town", "Cave");
        verify(access).requireOwnedProject(1L, "alex");
    }

    @ParameterizedTest
    @CsvSource({"7, true", "8, false"})
    void clearsOnlyAnEntryPointOnTheDeletedMap(long entryMapId, boolean cleared) {
        var entry = new EntryPointData(entryMapId, 1, 2, null);
        project.setEntryPoint(entry);
        service.deleteMap(7L, "alex");
        assertThat(project.getEntryPoint()).isEqualTo(cleared ? null : entry);
    }

    @Test
    void getsAndDeletesTheOwnedMap() {
        assertThat(service.getMap(7L, "alex").id()).isEqualTo(7L);
        service.deleteMap(7L, "alex");
        verify(maps).delete(map);
    }

    @Test
    void propagatesDeniedAccessForEveryMethod() {
        var denied = new AccessDeniedException("Denied");
        when(access.requireOwnedProject(1L, "other")).thenThrow(denied);
        when(access.requireOwnedMap(7L, "other")).thenThrow(denied);

        assertThatThrownBy(() -> service.listMaps(1L, "other")).isSameAs(denied);
        assertThatThrownBy(() -> service.createMap(1L, "other", create(null, null, null))).isSameAs(denied);
        assertThatThrownBy(() -> service.getMap(7L, "other")).isSameAs(denied);
        assertThatThrownBy(() -> service.updateMap(7L, "other", update(layers(), null, null))).isSameAs(denied);
        assertThatThrownBy(() -> service.deleteMap(7L, "other")).isSameAs(denied);
        verifyNoInteractions(maps, groups);
    }

    // ── Create ──────────────────────────────────────────────────────────────

    @Test
    void createUsesDefaultSizeAndLayers() {
        var result = service.createMap(1L, "alex", new MapCreateRequest(" Town ", null, null, null, null, null, null, null));

        assertThat(result).isEqualTo(new MapResponse(null, 1L, "Town", 20, 16, 16, 16, List.of(
                new MapLayerData(1L, "Background", MapLayerType.BACKGROUND, true, false, 0, List.of()),
                new MapLayerData(2L, "Objects", MapLayerType.OBJECT, true, false, 1, List.of()),
                new MapLayerData(3L, "Foreground", MapLayerType.FOREGROUND, true, false, 2, List.of()),
                new MapLayerData(4L, "Collision", MapLayerType.COLLISION, true, false, 3, List.of()),
                new MapLayerData(5L, "Events", MapLayerType.EVENT, true, false, 4, List.of())
        ), List.of(), List.of(), List.of(), List.of(), null, null, null, null, null, "off", 0, null, null));
    }

    @Test
    void createUsesTheRequestedMapAndTileSizes() {
        var result = service.createMap(1L, "alex", new MapCreateRequest("Town", 5, 6, 32, 48, null, null, null));

        assertThat(List.of(result.width(), result.height(), result.tileWidth(), result.tileHeight()))
                .containsExactly(5, 6, 32, 48);
    }

    @Test
    void creationAcceptsTheUpdateBoundsAndRejectsSizesBeyondThem() {
        try (var factory = jakarta.validation.Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            assertThat(validator.validate(new MapCreateRequest("Town", 1, 512, null, null, null, null, null)))
                    .isEmpty();
            assertThat(validator.validate(new MapCreateRequest("Town", 0, 513, null, null, null, null, null)))
                    .extracting(error -> error.getPropertyPath().toString())
                    .containsExactlyInAnyOrder("width", "height");
        }
    }

    @Test
    void createTreatsAnEmptyLayerListAsMissing() {
        assertThat(service.createMap(1L, "alex", create(List.of(), null, null)).layers()).hasSize(5);
    }

    @Test
    void createValidatesRequestedLayersAndObjects() {
        objectType(project);
        var result = service.createMap(1L, "alex", create(layers(), List.of(object(OBJECT_ID, 0, 0)), null));
        assertThat(result.layers()).hasSize(5);
        assertThat(result.objects()).hasSize(1);

        assertThatIllegalArgumentException()
                .isThrownBy(() -> service.createMap(1L, "alex", create(layers().subList(0, 4), null, null)))
                .withMessage("Map layers must include event.");
    }

    @Test
    void createAcceptsOnlyGroupsOfTheSameProject() {
        var request = create(null, null, 9L);
        var message = "Map group not found in this project.";
        assertThatIllegalArgumentException().isThrownBy(() -> service.createMap(1L, "alex", request)).withMessage(message);
        group(project(99L));
        assertThatIllegalArgumentException().isThrownBy(() -> service.createMap(1L, "alex", request)).withMessage(message);
        verifyNoInteractions(maps);

        group(project);
        var result = service.createMap(1L, "alex", request);
        assertThat(result.mapGroupId()).isEqualTo(9L);
        assertThat(result.gridCol()).isNull();
        assertThat(result.gridRow()).isNull();
    }

    @Test
    void rejectsBlankNames() {
        assertThatIllegalArgumentException()
                .isThrownBy(() -> service.createMap(1L, "alex", new MapCreateRequest(" ", null, null, null, null, null, null, null)))
                .withMessage("Name is required.");
        assertThatIllegalArgumentException()
                .isThrownBy(() -> service.updateMap(7L, "alex", new MapUpdateRequest(null, 4, 3, 16, 16, layers(), List.of(), List.of(), List.of(), List.of(), null, 0L)))
                .withMessage("Name is required.");
        verifyNoInteractions(maps);
    }

    // ── Update ──────────────────────────────────────────────────────────────

    @Test
    void updateReplacesAllEditableFields() {
        objectType(project);
        map.setMapGroupId(9L);
        map.setGridCol(2);
        map.setGridRow(3);
        var result = service.updateMap(7L, "alex", new MapUpdateRequest(
                " City ", 4, 3, 32, 48, layers(), List.of(object(OBJECT_ID, 1, 2)), List.of(), List.of(), List.of(), new SpawnPointRequest(3, 2), 0L));

        assertThat(result).isEqualTo(new MapResponse(7L, 1L, "City", 4, 3, 32, 48, map.getLayers(),
                List.of(new MapObjectData(OBJECT_ID, TYPE_ID, 1, 2, Map.of())), List.of(), List.of(), List.of(),
                new SpawnPointData(3, 2), 9L, 2, 3, null, null, 0, null, null));
        verify(maps).saveAndFlush(map);
    }

    @Test
    void updateClearsObjectsAndSpawnPoint() {
        map.setObjects(List.of(new MapObjectData(OBJECT_ID, TYPE_ID, 1, 1, Map.of())));
        map.setSpawnPoint(new SpawnPointData(1, 1));
        var result = service.updateMap(7L, "alex", update(layers(), null, null));
        assertThat(result.objects()).isEmpty();
        assertThat(result.spawnPoint()).isNull();
    }

    @ParameterizedTest
    @CsvSource({"-1,0", "0,-1", "4,0", "0,3"})
    void rejectsSpawnPointsOutsideTheMap(int x, int y) {
        reject(update(layers(), null, new SpawnPointRequest(x, y)),
                "Spawn point (%d, %d) is out of bounds for map size 4x3.".formatted(x, y));
    }

    @Test
    void rejectsShrinkingPastTheEntryPoint() {
        project.setEntryPoint(new EntryPointData(7L, 4, 2, null));
        reject(update(layers(), null, null), "Entry point coordinates are outside the map bounds.");
    }

    @Test
    void rejectsShrinkingPastAnEvent() {
        var event = new MapEventEntity();
        event.setY(3);
        when(events.findByMapIdOrderByUpdatedAtDesc(7L)).thenReturn(List.of(event));
        reject(update(layers(), null, null), "Event coordinates are outside the map bounds.");
    }

    @ParameterizedTest
    @CsvSource({"7,3,2", "8,19,15"})
    void allowsAnEntryInsideOrOnAnotherMapAndAnEventOnTheEdge(long id, int x, int y) {
        project.setEntryPoint(new EntryPointData(id, x, y, null));
        var event = new MapEventEntity();
        event.setX(3);
        event.setY(2);
        when(events.findByMapIdOrderByUpdatedAtDesc(7L)).thenReturn(List.of(event));
        service.updateMap(7L, "alex", update(layers(), null, null));
        verify(maps).saveAndFlush(map);
    }

    @Test
    void unchangedSizeSkipsExistingReferences() {
        map.setWidth(4);
        map.setHeight(3);
        project.setEntryPoint(new EntryPointData(7L, 19, 15, null));
        service.updateMap(7L, "alex", update(layers(), null, null));
        verifyNoInteractions(events);
    }

    // ── Layers ──────────────────────────────────────────────────────────────

    @Test
    void rejectsAnEmptyLayerListOnUpdate() {
        reject(update(List.of(), null, null), "Map layers are required.");
    }

    @Test
    void rejectsDuplicateLayerTypes() {
        var layers = layers();
        layers.add(layer(MapLayerType.BACKGROUND, 9));
        reject(update(layers, null, null), "Map layers must have unique layer types.");
    }

    @ParameterizedTest
    @EnumSource(MapLayerType.class)
    void rejectsMissingLayerTypes(MapLayerType missing) {
        var layers = layers();
        layers.removeIf(layer -> layer.type() == missing);
        reject(update(layers, null, null), "Map layers must include " + missing.getValue() + ".");
    }

    @Test
    void generatesMissingLayerIdsInRequestOrder() {
        var result = service.updateMap(7L, "alex", update(layers(), null, null));
        assertThat(result.layers()).extracting(MapLayerData::id).containsExactly(1001L, 1002L, 1003L, 1004L, 1005L);
    }

    @Test
    void keepsRequestedLayerValuesAndSortsByOrder() {
        var result = service.updateMap(7L, "alex", update(List.of(
                new LayerRequest(50L, " Events ", MapLayerType.EVENT, false, true, 9, null),
                new LayerRequest(null, "Collision", MapLayerType.COLLISION, true, false, 4, null),
                new LayerRequest(40L, "Objects", MapLayerType.OBJECT, true, false, 3, null),
                new LayerRequest(30L, "Top", MapLayerType.FOREGROUND, true, false, 2, null),
                new LayerRequest(20L, "Ground", MapLayerType.BACKGROUND, true, false, 2, null)), null, null));

        assertThat(result.layers()).extracting(MapLayerData::id).containsExactly(30L, 20L, 40L, 1001L, 50L);
        assertThat(result.layers().get(4))
                .isEqualTo(new MapLayerData(50L, "Events", MapLayerType.EVENT, false, true, 9, List.of()));
    }

    // ── Tiles ───────────────────────────────────────────────────────────────

    @Test
    void acceptsTilesInTheLastCell() {
        tileset(project);
        var result = service.updateMap(7L, "alex", update(
                layers(MapLayerType.BACKGROUND, new TileCellRequest(3, 2, 8L, 5)), null, null));
        assertThat(result.layers().get(0).tiles()).containsExactly(new TileCellData(3, 2, 8L, 5));
    }

    @ParameterizedTest
    @CsvSource({"-1,0", "0,-1", "4,0", "0,3"})
    void rejectsTilesOutsideTheMap(int x, int y) {
        reject(update(layers(MapLayerType.BACKGROUND, new TileCellRequest(x, y, 8L, 0)), null, null),
                "Tile coordinates are outside the map bounds.");
    }

    @Test
    void requiresATilesetExceptForCollisionCells() {
        var tile = new TileCellRequest(0, 0, null, 0);
        reject(update(layers(MapLayerType.FOREGROUND, tile), null, null), "Painted tile cells require a tilesetId.");

        var result = service.updateMap(7L, "alex", update(layers(MapLayerType.COLLISION, tile), null, null));
        assertThat(result.layers().get(3).tiles()).containsExactly(new TileCellData(0, 0, null, 0));
    }

    @ParameterizedTest
    @EnumSource(value = MapLayerType.class, names = {"BACKGROUND", "COLLISION"})
    void rejectsTilesetsOfAnotherProject(MapLayerType type) {
        tileset(project(99L));
        reject(update(layers(type, new TileCellRequest(0, 0, 8L, 0)), null, null),
                "Layer tiles must use tilesets from the same project.");
    }

    // ── Objects ─────────────────────────────────────────────────────────────

    @Test
    void keepsObjectValuesAndGeneratesMissingIds() {
        objectType(project);
        var result = service.updateMap(7L, "alex", update(layers(), List.of(
                new MapObjectRequest(OBJECT_ID, TYPE_ID, 3, 2, Map.of("solid", true)), object(null, 0, 0)), null));

        assertThat(result.objects().get(0)).isEqualTo(new MapObjectData(OBJECT_ID, TYPE_ID, 3, 2, Map.of("solid", true)));
        assertThat(result.objects().get(1).id()).isNotNull();
        assertThat(result.objects().get(1).properties()).isEmpty();
    }

    @ParameterizedTest
    @CsvSource({"-1,0", "0,-1", "4,0", "0,3"})
    void rejectsObjectsOutsideTheMap(int x, int y) {
        reject(update(layers(), List.of(object(null, x, y)), null), "Object coordinates are outside the map bounds.");
    }

    @Test
    void rejectsObjectTypesOfAnotherProject() {
        objectType(project(99L));
        reject(update(layers(), List.of(object(null, 0, 0)), null), "Object type must belong to this project.");
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    // ── Enemies ─────────────────────────────────────────────────────────────

    @Test
    void updateStoresEnemiesAndCreatesMissingIds() {
        enemyType(project);
        var result = service.updateMap(7L, "alex", withEnemies(enemy(ENEMY_ID, 3, 2), enemy(null, 0, 0))).enemies();

        assertThat(result.getFirst()).isEqualTo(new PlacedEnemyData(ENEMY_ID, TYPE_ID, 3, 2, Facing.LEFT, "door", EnemyReturn.ON_ROOM_EXIT));
        assertThat(result.getLast().id()).isNotNull();
        assertThat(service.updateMap(7L, "alex", withEnemies()).enemies()).isEmpty();
    }

    @Test
    void rejectsInvalidEnemies() {
        enemyType(project);
        reject(withEnemies(enemy(null, 4, 0)), "Enemy coordinates are outside the map bounds.");
        reject(withEnemies(enemy(null, 0, 3)), "Enemy coordinates are outside the map bounds.");
        reject(withEnemies(enemy(ENEMY_ID, 0, 0), enemy(ENEMY_ID, 1, 0)), "Enemies must have unique IDs.");
        enemyType(project(2L));
        reject(withEnemies(enemy(null, 0, 0)), "Enemy type must belong to this project.");
    }

    @Test
    void storesAndChecksTheDropsOfPlacements() {
        Map<String, Object> drops = Map.of("heart", 25, "rupee1", 6, "rupee5", 3, "rupee10", 1);
        Map<String, Object> fraction = Map.of("heart", 0.5, "rupee1", 0, "rupee5", 0, "rupee10", 0);
        enemyType(project);
        objectType(project);
        assertThat(service.updateMap(7L, "alex", withEnemies(enemyWithDrops(drops))).enemies().getFirst().drops()).isEqualTo(drops);
        assertThat(service.updateMap(7L, "alex", update(layers(), List.of(objectWithDrops(drops)), null)).objects().getFirst().properties())
                .containsEntry("drops", drops);

        assertThatIllegalArgumentException().isThrownBy(() -> service.updateMap(7L, "alex", withEnemies(enemyWithDrops(fraction))))
                .withMessageContaining("the enemy at (3, 2)");
        assertThatIllegalArgumentException().isThrownBy(() -> service.updateMap(7L, "alex", update(layers(), List.of(objectWithDrops(fraction)), null)))
                .withMessageContaining("the object at (3, 2)");
    }

    @Test
    void storesAndChecksTheResetOverrideOfObjects() {
        objectType(project);
        Map<String, Object> properties = Map.of("resetOverride", "never", "resetBehavior", "on_group_exit");
        assertThat(service.updateMap(7L, "alex", update(layers(), List.of(new MapObjectRequest(null, TYPE_ID, 3, 2, properties)), null))
                .objects().getFirst().properties()).isEqualTo(properties);

        var unknown = new MapObjectRequest(null, TYPE_ID, 3, 2, Map.of("resetOverride", "sometimes"));
        assertThatIllegalArgumentException().isThrownBy(() -> service.updateMap(7L, "alex", update(layers(), List.of(unknown), null)))
                .withMessage("The reset behavior of the object at (3, 2) is unknown.");
    }

    @Test
    void storesOnlyCurrentItemTypesInLootAndRequirements() {
        objectType(project);
        for (Map<String, Object> properties : List.of(
                Map.<String, Object>of("interaction", Map.of("type", "collect", "lootType", "custom", "itemId", "rubie")),
                Map.<String, Object>of("interaction", Map.of("type", "collect")),
                Map.<String, Object>of("transitionRule", Map.of("condition", "on_interact", "requirement", Map.of("item", "small_key", "consume", true))))) {
            assertThat(updateObject(properties).objects().getFirst().properties()).isEqualTo(properties);
        }
        for (Object type : List.of("rubie", "Rupee", "", 5)) {
            assertThatIllegalArgumentException().isThrownBy(() -> updateObject(Map.of("interaction", Map.of("type", "collect", "lootType", type))))
                    .withMessage("The type of the loot of the object at (3, 2) is unknown.");
            assertThatIllegalArgumentException().isThrownBy(() -> updateObject(Map.of("transitionRule", Map.of("requirement", Map.of("item", type)))))
                    .withMessage("The type of the required item of the object at (3, 2) is unknown.");
        }
    }

    @Test
    void rejectsObjectFieldsOfOldEditors() {
        objectType(project);
        for (String field : List.of("transitionRules", "currentState", "visible", "firesTriggerId", "respondsToTriggerId")) {
            assertThatIllegalArgumentException().isThrownBy(() -> updateObject(Map.of(field, "a")))
                    .withMessage("The field \"%s\" of the object at (3, 2) is not supported anymore. Reload the editor.".formatted(field));
        }
        assertThatIllegalArgumentException().isThrownBy(() -> updateObject(Map.of("interaction", Map.of("type", "toggle_state"))))
                .withMessage("The setting \"toggle_state\" of the object at (3, 2) is not supported anymore. Reload the editor.");
        for (String pattern : List.of("patrol", "bounce")) {
            assertThatIllegalArgumentException().isThrownBy(() -> updateObject(Map.of("movement", Map.of("pattern", pattern))))
                    .withMessage("The setting \"%s\" of the object at (3, 2) is not supported anymore. Reload the editor.".formatted(pattern));
        }
        for (String type : List.of("collect", "talk")) {
            assertThatIllegalArgumentException().isThrownBy(() -> updateObject(Map.of("interaction", Map.of("type", type, "triggerId", "go"))))
                    .withMessage("The field \"triggerId\" of the interaction of the object at (3, 2) is not supported anymore. Reload the editor.");
        }
        Map<String, Object> sends = Map.of("interaction", Map.of("type", "trigger", "triggerId", "go"));
        assertThat(updateObject(sends).objects().getFirst().properties()).isEqualTo(sends);
    }

    private MapResponse updateObject(Map<String, Object> properties) {
        return service.updateMap(7L, "alex", update(layers(), List.of(new MapObjectRequest(null, TYPE_ID, 3, 2, properties)), null));
    }

    private PlacedEnemyRequest enemyWithDrops(Map<String, Object> drops) {
        return new PlacedEnemyRequest(ENEMY_ID, TYPE_ID, 3, 2, Facing.LEFT, null, EnemyReturn.ON_ROOM_EXIT, null, false, drops);
    }

    private MapObjectRequest objectWithDrops(Map<String, Object> drops) {
        return new MapObjectRequest(null, TYPE_ID, 3, 2, Map.of("drops", drops));
    }

    private MapUpdateRequest withEnemies(PlacedEnemyRequest... enemies) {
        return new MapUpdateRequest("Town", 4, 3, 16, 16, layers(), List.of(), List.of(enemies), List.of(), List.of(), null, 0L);
    }

    private PlacedEnemyRequest enemy(UUID id, int x, int y) {
        return new PlacedEnemyRequest(id, TYPE_ID, x, y, Facing.LEFT, "door", EnemyReturn.ON_ROOM_EXIT, null, false, null);
    }

    // ── NPCs ────────────────────────────────────────────────────────────────

    @Test
    void updateStoresNpcsWithDefaults() {
        sprite(project, AssetType.CHARACTER);
        var result = service.updateMap(7L, "alex", withNpcs(npc(ENEMY_ID, 3, 2, Facing.LEFT), npc(null, 0, 0, null))).npcs();

        assertThat(result.getFirst()).isEqualTo(new PlacedNpcData(ENEMY_ID, 5L, 3, 2, Facing.LEFT, null));
        assertThat(result.getLast().id()).isNotNull();
        assertThat(result.getLast().facing()).isEqualTo(Facing.DOWN);
        assertThat(service.updateMap(7L, "alex", withNpcs()).npcs()).isEmpty();
    }

    @Test
    void rejectsInvalidNpcs() {
        sprite(project, AssetType.CHARACTER);
        reject(withNpcs(npc(null, 4, 0, null)), "NPC coordinates are outside the map bounds.");
        reject(withNpcs(npc(null, 0, 3, null)), "NPC coordinates are outside the map bounds.");
        reject(withNpcs(npc(ENEMY_ID, 0, 0, null), npc(ENEMY_ID, 1, 0, null)), "NPCs must have unique IDs.");
        String noSprite = "Sprite 5 does not belong to this project or is not a character sprite.";
        sprite(project(2L), AssetType.CHARACTER);
        reject(withNpcs(npc(null, 0, 0, null)), noSprite);
        sprite(project, AssetType.ENVIRONMENT);
        reject(withNpcs(npc(null, 0, 0, null)), noSprite);
        when(tilesets.findById(5L)).thenReturn(Optional.empty());
        reject(withNpcs(npc(null, 0, 0, null)), noSprite);
    }

    private MapUpdateRequest withNpcs(PlacedNpcRequest... npcs) {
        return new MapUpdateRequest("Town", 4, 3, 16, 16, layers(), List.of(), List.of(), List.of(npcs), List.of(), null, 0L);
    }

    private PlacedNpcRequest npc(UUID id, int x, int y, Facing facing) {
        return new PlacedNpcRequest(id, 5L, x, y, facing, null);
    }

    private void sprite(ProjectEntity parent, AssetType type) {
        var sprite = new TilesetEntity();
        sprite.setProject(parent);
        sprite.setAssetType(type);
        when(tilesets.findById(5L)).thenReturn(Optional.of(sprite));
    }

    private void enemyType(ProjectEntity parent) {
        var type = new EnemyTypeEntity();
        type.setProject(parent);
        when(access.requireOwnedEnemyType(TYPE_ID, "alex")).thenReturn(type);
    }

    private void reject(MapUpdateRequest request, String message) {
        assertThatIllegalArgumentException()
                .isThrownBy(() -> service.updateMap(7L, "alex", request))
                .withMessage(message);
        verifyNoInteractions(maps);
    }

    private MapCreateRequest create(List<LayerRequest> layers, List<MapObjectRequest> objects, Long groupId) {
        return new MapCreateRequest("Town", 4, 4, null, null, layers, objects, groupId);
    }

    private MapUpdateRequest update(List<LayerRequest> layers, List<MapObjectRequest> objects, SpawnPointRequest spawn) {
        return new MapUpdateRequest("Town", 4, 3, 16, 16, layers, objects == null ? List.of() : objects, List.of(), List.of(), List.of(), spawn, 0L);
    }

    /** Without IDs. */
    private List<LayerRequest> layers() {
        return new ArrayList<>(List.of(
                layer(MapLayerType.BACKGROUND, 0),
                layer(MapLayerType.OBJECT, 1),
                layer(MapLayerType.FOREGROUND, 2),
                layer(MapLayerType.COLLISION, 3),
                layer(MapLayerType.EVENT, 4)));
    }

    private List<LayerRequest> layers(MapLayerType type, TileCellRequest... tiles) {
        return layers().stream()
                .map(layer -> layer.type() == type ? layer(type, layer.order(), tiles) : layer)
                .toList();
    }

    private LayerRequest layer(MapLayerType type, int order, TileCellRequest... tiles) {
        return new LayerRequest(null, type.getValue(), type, true, false, order, Arrays.asList(tiles));
    }

    private MapObjectRequest object(UUID id, int x, int y) {
        return new MapObjectRequest(id, TYPE_ID, x, y, null);
    }

    private static ProjectEntity project(Long id) {
        var project = new ProjectEntity();
        setField(project, "id", id);
        return project;
    }

    private void group(ProjectEntity parent) {
        var group = new MapGroupEntity();
        group.setProject(parent);
        when(groups.findById(9L)).thenReturn(Optional.of(group));
    }

    private void tileset(ProjectEntity parent) {
        var tileset = new TilesetEntity();
        tileset.setProject(parent);
        when(access.requireOwnedTileset(8L, "alex")).thenReturn(tileset);
    }

    private void objectType(ProjectEntity parent) {
        var type = new ObjectTypeEntity();
        type.setProject(parent);
        when(access.requireOwnedObjectType(TYPE_ID, "alex")).thenReturn(type);
    }
}
