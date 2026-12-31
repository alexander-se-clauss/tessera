package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;
import static tessera.tile.backend.editor.EditorValidation.validateCoordinates;

import tessera.tile.backend.editor.EditorDtos.LayerRequest;
import tessera.tile.backend.editor.EditorDtos.MapCreateRequest;
import tessera.tile.backend.editor.EditorDtos.MapResponse;
import tessera.tile.backend.editor.EditorDtos.MapUpdateRequest;
import tessera.tile.backend.editor.EditorDtos.PlacedEnemyRequest;
import tessera.tile.backend.editor.EditorDtos.PlacedNpcRequest;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapLayerData;
import tessera.tile.backend.editor.model.MapLayerType;
import tessera.tile.backend.editor.model.MapObjectData;
import tessera.tile.backend.editor.model.MapPlacements;
import tessera.tile.backend.editor.model.ObjectTypeEntity;
import tessera.tile.backend.editor.model.PhaseEditsData;
import tessera.tile.backend.editor.model.PlacedEnemyData;
import tessera.tile.backend.editor.model.MapEventEntity;
import tessera.tile.backend.editor.model.MapEventType;
import tessera.tile.backend.editor.model.PlacedNpcData;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.SpawnPointData;
import tessera.tile.backend.editor.model.TileCellData;
import tessera.tile.backend.editor.model.TilesetEntity;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class MapService {

    private final GameMapRepository gameMapRepository;
    private final MapGroupRepository mapGroupRepository;
    private final MapEventRepository events;
    private final EditorAccessService editorAccessService;
    private final SpriteReferences spriteReferences;
    private final SoundReferences soundReferences;
    private final ProjectRepository projects;

    public MapService(
            GameMapRepository gameMapRepository,
            MapGroupRepository mapGroupRepository,
            MapEventRepository events,
            EditorAccessService editorAccessService,
            SpriteReferences spriteReferences,
            SoundReferences soundReferences,
            ProjectRepository projects
    ) {
        this.gameMapRepository = gameMapRepository;
        this.mapGroupRepository = mapGroupRepository;
        this.events = events;
        this.editorAccessService = editorAccessService;
        this.spriteReferences = spriteReferences;
        this.soundReferences = soundReferences;
        this.projects = projects;
    }

    @Transactional(readOnly = true)
    public List<MapResponse> listMaps(Long projectId, String username) {
        editorAccessService.requireOwnedProject(projectId, username);
        return gameMapRepository.findByProjectIdOrderByUpdatedAtDesc(projectId).stream()
                .map(EditorMapper::toMapResponse)
                .toList();
    }

    @Transactional
    public MapResponse createMap(Long projectId, String username, MapCreateRequest request) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        GameMapEntity map = new GameMapEntity();
        map.setProject(project);
        map.setName(normalizeName(request.name()));
        map.setWidth(request.width() != null ? request.width() : 20);
        map.setHeight(request.height() != null ? request.height() : 16);
        map.setTileWidth(request.tileWidth() != null ? request.tileWidth() : 16);
        map.setTileHeight(request.tileHeight() != null ? request.tileHeight() : 16);
        map.setLayers(request.layers() == null || request.layers().isEmpty()
                ? createDefaultLayers()
                : validateAndMapLayers(request.layers(), map.getWidth(), map.getHeight(), project.getId(), username));
        map.setObjects(validateAndMapObjects(request.objects(), map.getWidth(), map.getHeight(), project.getId(), username));
        if (request.mapGroupId() != null) {
            mapGroupRepository.findById(request.mapGroupId())
                    .filter(g -> g.getProject().getId().equals(projectId))
                    .orElseThrow(() -> new IllegalArgumentException("Map group not found in this project."));
            map.setMapGroupId(request.mapGroupId());
        }
        map.setFightMusic(SoundReferences.OFF);
        return EditorMapper.toMapResponse(gameMapRepository.save(map));
    }

    @Transactional(readOnly = true)
    public MapResponse getMap(Long mapId, String username) {
        return EditorMapper.toMapResponse(editorAccessService.requireOwnedMap(mapId, username));
    }

    @Transactional
    public MapResponse updateMap(Long mapId, String username, MapUpdateRequest request) {
        // Otherwise, a phase could be deleted at the same time.
        if (!request.phases().isEmpty()) gameMapRepository.findProjectId(mapId).ifPresent(projects::findAndShareById);
        GameMapEntity map = editorAccessService.requireOwnedMap(mapId, username);
        if (request.version() != map.getVersion()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The map was changed elsewhere in the meantime.");
        }
        if (map.getWidth() != request.width() || map.getHeight() != request.height()) {
            var entry = map.getProject().getEntryPoint();
            if (entry != null && mapId.equals(entry.mapId())) {
                validateCoordinates(entry.x(), entry.y(), request.width(), request.height(), "Entry point");
            }
            for (var event : events.findByMapIdOrderByUpdatedAtDesc(mapId)) {
                validateCoordinates(event.getX(), event.getY(), request.width(), request.height(), "Event");
            }
        }
        List<MapPlacements> stored = MapPlacements.ofAllPhases(map);
        map.setName(normalizeName(request.name()));
        map.setWidth(request.width());
        map.setHeight(request.height());
        map.setTileWidth(request.tileWidth());
        map.setTileHeight(request.tileHeight());
        map.setLayers(validateAndMapLayers(request.layers(), request.width(), request.height(), map.getProject().getId(), username));
        map.setObjects(validateAndMapObjects(request.objects(), request.width(), request.height(), map.getProject().getId(), username));
        map.setEnemies(validateAndMapEnemies(map, request.enemies(), username));
        map.setNpcs(validateAndMapNpcs(map, request.npcs()));
        map.setPhases(validatePhases(map, request.phases(), stored, username));
        if (request.spawnPoint() != null) {
            int sx = request.spawnPoint().x();
            int sy = request.spawnPoint().y();
            if (sx < 0 || sx >= request.width() || sy < 0 || sy >= request.height()) {
                throw new IllegalArgumentException(
                        "Spawn point (%d, %d) is out of bounds for map size %dx%d.".formatted(sx, sy, request.width(), request.height()));
            }
            map.setSpawnPoint(new SpawnPointData(sx, sy));
        } else {
            map.setSpawnPoint(null);
        }
        // Only the flush raises the version, which the next update needs.
        return EditorMapper.toMapResponse(gameMapRepository.saveAndFlush(map));
    }

    /** The music is not part of the content, so it does not raise the version. */
    @Transactional
    public MapResponse updateMapMusic(Long mapId, String username, String music) {
        GameMapEntity map = editorAccessService.requireOwnedMap(mapId, username);
        soundReferences.requireValid(map.getProject().getId(), music, map.getMusic());
        map.setMusic(music);
        return EditorMapper.toMapResponse(gameMapRepository.saveAndFlush(map));
    }

    /** Like {@link #updateMapMusic}, for fights with enemies that have no music of their own and are no boss. */
    @Transactional
    public MapResponse updateMapFightMusic(Long mapId, String username, String music) {
        GameMapEntity map = editorAccessService.requireOwnedMap(mapId, username);
        soundReferences.requireValid(map.getProject().getId(), music, map.getFightMusic());
        map.setFightMusic(music);
        return EditorMapper.toMapResponse(gameMapRepository.saveAndFlush(map));
    }

    @Transactional
    public void deleteMap(Long mapId, String username) {
        GameMapEntity map = editorAccessService.requireOwnedMap(mapId, username);
        ProjectEntity project = map.getProject();
        if (project.getEntryPoint() != null && mapId.equals(project.getEntryPoint().mapId())) {
            project.setEntryPoint(null);
        }
        gameMapRepository.delete(map);
    }

    private List<MapLayerData> validateAndMapLayers(
            List<LayerRequest> layers, int width, int height, Long projectId, String username) {
        if (layers.isEmpty()) throw new IllegalArgumentException("Map layers are required.");
        Map<MapLayerType, MapLayerData> uniqueTypes = new LinkedHashMap<>();
        AtomicLong generatedIds = new AtomicLong(1000L);
        for (LayerRequest layerRequest : layers) {
            MapLayerData layer = EditorMapper.toLayerData(layerRequest);
            if (uniqueTypes.containsKey(layer.type())) {
                throw new IllegalArgumentException("Map layers must have unique layer types.");
            }
            List<TileCellData> tiles = layer.tiles() == null ? List.of() : layer.tiles();
            for (TileCellData tile : tiles) {
                validateCoordinates(tile.x(), tile.y(), width, height, "Tile");
                if (layer.type() == MapLayerType.COLLISION) {
                    if (tile.tilesetId() != null) validateLayerTileset(tile.tilesetId(), projectId, username);
                } else if (tile.tilesetId() == null) {
                    throw new IllegalArgumentException("Painted tile cells require a tilesetId.");
                } else {
                    validateLayerTileset(tile.tilesetId(), projectId, username);
                }
            }
            MapLayerData normalized = new MapLayerData(
                    layer.id() == null ? generatedIds.incrementAndGet() : layer.id(),
                    layer.name(), layer.type(), layer.visible(), layer.locked(), layer.order(), tiles);
            uniqueTypes.put(normalized.type(), normalized);
        }
        for (MapLayerType type : MapLayerType.values()) {
            if (!uniqueTypes.containsKey(type)) {
                throw new IllegalArgumentException("Map layers must include " + type.getValue() + ".");
            }
        }
        return uniqueTypes.values().stream()
                .sorted((l, r) -> Integer.compare(l.order(), r.order()))
                .toList();
    }

    private List<MapLayerData> createDefaultLayers() {
        return List.of(
                new MapLayerData(1L, "Background", MapLayerType.BACKGROUND, true, false, 0, List.of()),
                new MapLayerData(2L, "Objects", MapLayerType.OBJECT, true, false, 1, List.of()),
                new MapLayerData(3L, "Foreground", MapLayerType.FOREGROUND, true, false, 2, List.of()),
                new MapLayerData(4L, "Collision", MapLayerType.COLLISION, true, false, 3, List.of()),
                new MapLayerData(5L, "Events", MapLayerType.EVENT, true, false, 4, List.of())
        );
    }

    private List<MapObjectData> validateAndMapObjects(List<EditorDtos.MapObjectRequest> objects, int width, int height, Long projectId, String username) {
        if (objects == null) return List.of();
        return objects.stream().map(object -> {
            validateCoordinates(object.x(), object.y(), width, height, "Object");
            requireObjectType(object.objectTypeId(), projectId, username);
            MapObjectData mapped = new MapObjectData(
                    object.id() == null ? UUID.randomUUID() : object.id(),
                    object.objectTypeId(),
                    object.x(),
                    object.y(),
                    object.properties() == null ? Map.of() : object.properties()
            );
            requireValidProperties(mapped);
            return mapped;
        }).toList();
    }

    /** Call it after everything else of the map was changed, because the phases build on that. */
    private List<PhaseEditsData> validatePhases(GameMapEntity map, List<PhaseEditsData> phases, List<MapPlacements> stored, String username) {
        if (phases.isEmpty()) return phases;
        MapPlacements standard = new MapPlacements(map.getObjects(), map.getEnemies(), map.getNpcs());
        List<PhaseEditsData> normalized = new PhaseValidation(map.getWidth(), map.getHeight(), standard, stored)
                .normalize(phases, map.getProject().getStory());
        List<MapPlacements> resolved = MapPlacements.ofAllPhases(standard, normalized);
        Long projectId = map.getProject().getId();
        for (MapObjectData object : MapPlacements.everywhere(resolved, MapPlacements::objects)) {
            requireObjectType(object.objectTypeId(), projectId, username);
            requireValidProperties(object);
        }
        List<PlacedEnemyData> enemies = MapPlacements.everywhere(resolved, MapPlacements::enemies);
        for (PlacedEnemyData enemy : enemies) {
            requireEnemyType(enemy.enemyTypeId(), projectId, username);
            requireValidDrops(enemy);
        }
        soundReferences.requireValid(projectId, musicOf(enemies), musicOf(MapPlacements.everywhere(stored, MapPlacements::enemies)));
        List<PlacedNpcData> npcs = MapPlacements.everywhere(resolved, MapPlacements::npcs);
        spriteReferences.requireCharacters(map.getProject(), npcs.stream().map(PlacedNpcData::spriteId).collect(Collectors.toSet()));
        validateMessages(map, npcs);
        return normalized;
    }

    private static void requireValidProperties(MapObjectData object) {
        if (object.properties() == null) return;
        String owner = "the object at (%d, %d)".formatted(object.x(), object.y());
        ObsoleteFields.reject(object.properties(), owner, "transitionRules", "currentState", "visible", "firesTriggerId", "respondsToTriggerId");
        if (object.properties().get("interaction") instanceof Map<?, ?> interaction) {
            ObsoleteFields.rejectValue(interaction.get("type"), owner, "toggle_state");
            // The other interactions use the emitter of the object.
            if (!"trigger".equals(interaction.get("type"))) ObsoleteFields.reject(interaction, "the interaction of " + owner, "triggerId");
        }
        if (object.properties().get("movement") instanceof Map<?, ?> movement) {
            ObsoleteFields.rejectValue(movement.get("pattern"), owner, "patrol");
            ObsoleteFields.rejectValue(movement.get("pattern"), owner, "bounce");
        }
        DropValidation.requireValid(object.properties().get("drops"), owner);
        ResetBehaviorValidation.requireValid(object.properties().get("resetOverride"), owner);
        ItemTypeValidation.requireValidObject(object.properties(), owner);
    }

    private static void requireValidDrops(PlacedEnemyData enemy) {
        DropValidation.requireValid(enemy.drops(), "the enemy at (%d, %d)".formatted(enemy.x(), enemy.y()));
    }

    private void requireObjectType(UUID objectTypeId, Long projectId, String username) {
        ObjectTypeEntity objectType = editorAccessService.requireOwnedObjectType(objectTypeId, username);
        if (!objectType.getProject().getId().equals(projectId)) {
            throw new IllegalArgumentException("Object type must belong to this project.");
        }
    }

    private void requireEnemyType(UUID enemyTypeId, Long projectId, String username) {
        if (!editorAccessService.requireOwnedEnemyType(enemyTypeId, username).getProject().getId().equals(projectId)) {
            throw new IllegalArgumentException("Enemy type must belong to this project.");
        }
    }

    /** Call it after the size of the map was changed. */
    private List<PlacedEnemyData> validateAndMapEnemies(GameMapEntity map, List<PlacedEnemyRequest> requested, String username) {
        List<PlacedEnemyData> enemies = requested.stream()
                .map(enemy -> new PlacedEnemyData(enemy.id() == null ? UUID.randomUUID() : enemy.id(),
                        enemy.enemyTypeId(), enemy.x(), enemy.y(), enemy.facing(), enemy.triggerId(), enemy.returns(),
                        enemy.music(), Boolean.TRUE.equals(enemy.isBoss()), enemy.drops()))
                .toList();
        Set<UUID> ids = new HashSet<>();
        for (PlacedEnemyData enemy : enemies) {
            validateCoordinates(enemy.x(), enemy.y(), map.getWidth(), map.getHeight(), "Enemy");
            if (!ids.add(enemy.id())) throw new IllegalArgumentException("Enemies must have unique IDs.");
            requireEnemyType(enemy.enemyTypeId(), map.getProject().getId(), username);
            requireValidDrops(enemy);
        }
        soundReferences.requireValid(map.getProject().getId(), musicOf(enemies), musicOf(map.getEnemies()));
        return enemies;
    }

    private static Set<String> musicOf(List<PlacedEnemyData> enemies) {
        return enemies.stream().map(PlacedEnemyData::music).filter(Objects::nonNull).collect(Collectors.toSet());
    }

    /** Call it after the size of the map was changed. */
    private List<PlacedNpcData> validateAndMapNpcs(GameMapEntity map, List<PlacedNpcRequest> requested) {
        List<PlacedNpcData> npcs = requested.stream()
                .map(npc -> new PlacedNpcData(npc.id() == null ? UUID.randomUUID() : npc.id(), npc.spriteId(), npc.x(), npc.y(), npc.facing(), npc.messageId()))
                .toList();
        Set<UUID> ids = new HashSet<>();
        Set<Long> spriteIds = new HashSet<>();
        for (PlacedNpcData npc : npcs) {
            validateCoordinates(npc.x(), npc.y(), map.getWidth(), map.getHeight(), "NPC");
            if (!ids.add(npc.id())) throw new IllegalArgumentException("NPCs must have unique IDs.");
            spriteIds.add(npc.spriteId());
        }
        spriteReferences.requireCharacters(map.getProject(), spriteIds);
        validateMessages(map, npcs);
        return npcs;
    }

    /** An event that does not exist is accepted. Otherwise, a deleted message would prevent all later changes of the map. */
    private void validateMessages(GameMapEntity map, List<PlacedNpcData> npcs) {
        List<Long> ids = npcs.stream().map(PlacedNpcData::messageId).filter(Objects::nonNull).distinct().toList();
        if (ids.isEmpty()) return;
        for (MapEventEntity event : events.findAllById(ids)) {
            if (event.getType() != MapEventType.MESSAGE || !event.getMap().getId().equals(map.getId())) {
                throw new IllegalArgumentException("An NPC can only say a message of its own map.");
            }
        }
    }

    private void validateLayerTileset(Long tilesetId, Long projectId, String username) {
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(tilesetId, username);
        if (!tileset.getProject().getId().equals(projectId)) {
            throw new IllegalArgumentException("Layer tiles must use tilesets from the same project.");
        }
    }}
