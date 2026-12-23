package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;
import static tessera.tile.backend.editor.EditorValidation.validateCoordinates;

import tessera.tile.backend.editor.EditorDtos.EventRequest;
import tessera.tile.backend.editor.EditorDtos.EventResponse;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeRequest;
import tessera.tile.backend.editor.EditorDtos.ObjectTypeResponse;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapEventEntity;
import tessera.tile.backend.editor.model.MapEventType;
import tessera.tile.backend.editor.model.ObjectTypeEntity;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.TilesetEntity;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EditorService {

    private final MapEventRepository mapEventRepository;
    private final ObjectTypeRepository objectTypeRepository;
    private final EditorAccessService editorAccessService;

    public EditorService(
            MapEventRepository mapEventRepository,
            ObjectTypeRepository objectTypeRepository,
            EditorAccessService editorAccessService
    ) {
        this.mapEventRepository = mapEventRepository;
        this.objectTypeRepository = objectTypeRepository;
        this.editorAccessService = editorAccessService;
    }

    // ── Events ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<EventResponse> listEvents(Long mapId, String username) {
        editorAccessService.requireOwnedMap(mapId, username);
        return mapEventRepository.findByMapIdOrderByUpdatedAtDesc(mapId).stream()
                .map(EditorMapper::toEventResponse)
                .toList();
    }

    @Transactional
    public EventResponse createEvent(Long mapId, String username, EventRequest request) {
        GameMapEntity map = editorAccessService.requireOwnedMap(mapId, username);
        validateCoordinates(request.x(), request.y(), map.getWidth(), map.getHeight(), "Event");
        MapEventEntity event = new MapEventEntity();
        event.setMap(map);
        applyEvent(event, request, username);
        return EditorMapper.toEventResponse(mapEventRepository.save(event));
    }

    @Transactional
    public EventResponse updateEvent(Long eventId, String username, EventRequest request) {
        MapEventEntity event = editorAccessService.requireOwnedEvent(eventId, username);
        validateCoordinates(request.x(), request.y(), event.getMap().getWidth(), event.getMap().getHeight(), "Event");
        applyEvent(event, request, username);
        return EditorMapper.toEventResponse(mapEventRepository.save(event));
    }

    @Transactional
    public void deleteEvent(Long eventId, String username) {
        MapEventEntity event = editorAccessService.requireOwnedEvent(eventId, username);
        mapEventRepository.delete(event);
    }

    // ── Object types ─────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<ObjectTypeResponse> listObjectTypes(Long projectId, Long tilesetId, String username) {
        editorAccessService.requireOwnedProject(projectId, username);
        List<ObjectTypeEntity> all = objectTypeRepository.findByProjectIdOrderByCreatedAtAsc(projectId);
        if (tilesetId != null) {
            all = all.stream().filter(ot -> tilesetId.equals(ot.getTilesetId())).toList();
        }
        return all.stream().map(EditorMapper::toObjectTypeResponse).toList();
    }

    @Transactional
    public ObjectTypeResponse createObjectType(Long projectId, String username, ObjectTypeRequest request) {
        ProjectEntity project = editorAccessService.requireOwnedProject(projectId, username);
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(request.tilesetId(), username);
        if (!tileset.getProject().getId().equals(projectId)) {
            throw new IllegalArgumentException("Tileset does not belong to this project.");
        }
        ObjectTypeEntity objectType = new ObjectTypeEntity();
        objectType.setProject(project);
        applyObjectType(objectType, request);
        return EditorMapper.toObjectTypeResponse(objectTypeRepository.save(objectType));
    }

    @Transactional(readOnly = true)
    public ObjectTypeResponse getObjectType(UUID id, String username) {
        return EditorMapper.toObjectTypeResponse(editorAccessService.requireOwnedObjectType(id, username));
    }

    @Transactional
    public ObjectTypeResponse updateObjectType(UUID id, String username, ObjectTypeRequest request) {
        ObjectTypeEntity objectType = editorAccessService.requireOwnedObjectType(id, username);
        Long projectId = objectType.getProject().getId();
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(request.tilesetId(), username);
        if (!tileset.getProject().getId().equals(projectId)) {
            throw new IllegalArgumentException("Tileset does not belong to this project.");
        }
        applyObjectType(objectType, request);
        return EditorMapper.toObjectTypeResponse(objectTypeRepository.save(objectType));
    }

    @Transactional
    public void deleteObjectType(UUID id, String username) {
        ObjectTypeEntity objectType = editorAccessService.requireOwnedObjectType(id, username);
        objectTypeRepository.delete(objectType);
    }

    // ── Private helpers ──────────────────────────────────────────────────────

    private void applyObjectType(ObjectTypeEntity objectType, ObjectTypeRequest request) {
        objectType.setName(normalizeName(request.name()));
        objectType.setCategory(request.category().trim());
        objectType.setTilesetId(request.tilesetId());
        objectType.setSpanX(request.spanX() != null ? request.spanX() : 1);
        objectType.setSpanY(request.spanY() != null ? request.spanY() : 1);
        objectType.setConfig(sanitizeObjectTypeConfig(
                request.config(),
                objectType.getSpanX(),
                objectType.getSpanY()
        ));
    }

    private Map<String, Object> sanitizeObjectTypeConfig(Map<String, Object> rawConfig, int spanX, int spanY) {
        Map<String, Object> source = rawConfig == null ? Map.of() : rawConfig;
        Map<String, Object> sanitized = new LinkedHashMap<>();
        Object visualValue = source.get("visual");
        Map<String, Object> visual = visualValue instanceof Map<?, ?> rawVisual
                ? new LinkedHashMap<>((Map<String, Object>) rawVisual)
                : new LinkedHashMap<>();
        visual.putIfAbsent("tileIndex", 0);
        visual.put("spanX", spanX);
        visual.put("spanY", spanY);
        sanitized.put("visual", visual);
        copyIfPresent(source, sanitized, "objectKind");
        copyIfPresent(source, sanitized, "animation");
        copyIfPresent(source, sanitized, "states");
        copyIfPresent(source, sanitized, "defaultState");
        copyIfPresent(source, sanitized, "isStateful");
        copyIfPresent(source, sanitized, "stateDefs");
        copyIfPresent(source, sanitized, "stateTransitions");
        sanitized.put("defaultSolid", source.containsKey("defaultSolid") ? Boolean.TRUE.equals(source.get("defaultSolid")) : true);
        return sanitized;
    }

    private void copyIfPresent(Map<String, Object> source, Map<String, Object> target, String key) {
        if (source.containsKey(key)) {
            target.put(key, source.get(key));
        }
    }

    private void applyEvent(MapEventEntity event, EventRequest request, String username) {
        event.setName(normalizeName(request.name()));
        event.setX(request.x());
        event.setY(request.y());
        event.setType(request.type() == null ? MapEventType.TRIGGER : request.type());
        event.setIconTile(EditorMapper.toIconTileData(request.iconTile()));
        event.setProperties(request.properties() == null ? Map.of() : request.properties());
        event.setObjectTypeId(null);
        validateIconTile(event, username);
    }

    private void validateIconTile(MapEventEntity event, String username) {
        if (event.getIconTile() == null || event.getIconTile().tilesetId() == null) return;
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(event.getIconTile().tilesetId(), username);
        if (!tileset.getProject().getId().equals(event.getMap().getProject().getId())) {
            throw new IllegalArgumentException("Event icon tileset must belong to the same project.");
        }
    }
}
