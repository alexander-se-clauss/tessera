package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;
import static tessera.tile.backend.editor.EditorValidation.validateCoordinates;

import tessera.tile.backend.editor.EditorDtos.EventRequest;
import tessera.tile.backend.editor.EditorDtos.EventResponse;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapEventEntity;
import tessera.tile.backend.editor.model.MapEventType;
import tessera.tile.backend.editor.model.TilesetEntity;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MapEventService {

    private final MapEventRepository mapEventRepository;
    private final EditorAccessService editorAccessService;

    public MapEventService(
            MapEventRepository mapEventRepository,
            EditorAccessService editorAccessService
    ) {
        this.mapEventRepository = mapEventRepository;
        this.editorAccessService = editorAccessService;
    }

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

    private void applyEvent(MapEventEntity event, EventRequest request, String username) {
        // Objects are stored in the map. Events created before that can still have a type, which stays as it is.
        if (request.objectTypeId() != null) {
            throw new IllegalArgumentException("Events do not support an objectTypeId. Place an object on the map instead.");
        }
        event.setName(normalizeName(request.name()));
        event.setX(request.x());
        event.setY(request.y());
        event.setType(request.type() == null ? MapEventType.TRIGGER : request.type());
        event.setIconTile(EditorMapper.toIconTileData(request.iconTile()));
        event.setProperties(request.properties() == null ? Map.of() : request.properties());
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
