package tessera.tile.backend.editor;

import static tessera.tile.backend.editor.EditorValidation.normalizeName;
import static tessera.tile.backend.editor.EditorValidation.validateCoordinates;

import tessera.tile.backend.editor.EditorDtos.EventRequest;
import tessera.tile.backend.editor.EditorDtos.EventResponse;
import tessera.tile.backend.editor.model.GameMapEntity;
import tessera.tile.backend.editor.model.MapEventEntity;
import tessera.tile.backend.editor.model.MapEventType;
import tessera.tile.backend.editor.model.ProjectEntity;
import tessera.tile.backend.editor.model.TilesetEntity;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MapEventService {

    private final MapEventRepository mapEventRepository;
    private final EditorAccessService editorAccessService;
    private final SoundReferences soundReferences;
    private final GameMapRepository maps;
    private final ProjectRepository projects;

    public MapEventService(
            MapEventRepository mapEventRepository,
            EditorAccessService editorAccessService,
            SoundReferences soundReferences,
            GameMapRepository maps,
            ProjectRepository projects
    ) {
        this.mapEventRepository = mapEventRepository;
        this.editorAccessService = editorAccessService;
        this.soundReferences = soundReferences;
        this.maps = maps;
        this.projects = projects;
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
        if (usesPhases(request)) maps.findProjectId(mapId).ifPresent(this::keepPhases);
        GameMapEntity map = editorAccessService.requireOwnedMap(mapId, username);
        validateCoordinates(request.x(), request.y(), map.getWidth(), map.getHeight(), "Event");
        MapEventEntity event = new MapEventEntity();
        event.setMap(map);
        applyEvent(event, request, username);
        return EditorMapper.toEventResponse(mapEventRepository.save(event));
    }

    @Transactional
    public EventResponse updateEvent(Long eventId, String username, EventRequest request) {
        if (usesPhases(request)) mapEventRepository.findProjectId(eventId).ifPresent(this::keepPhases);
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

    private static boolean usesPhases(EventRequest request) {
        return request.type() == MapEventType.ADVANCE_STORY
                || request.type() == MapEventType.MESSAGE && request.properties() != null && request.properties().get(DialogValidation.PROPERTY) != null;
    }

    /** Otherwise, the phase of the event could be deleted at the same time. */
    private void keepPhases(Long projectId) {
        projects.findAndShareById(projectId);
    }

    private void applyEvent(MapEventEntity event, EventRequest request, String username) {
        // Objects are stored in the map. Events created before that can still have a type, which stays as it is.
        if (request.objectTypeId() != null) {
            throw new IllegalArgumentException("Events do not support an objectTypeId. Place an object on the map instead.");
        }
        MapEventType storedType = event.getType();
        event.setName(normalizeName(request.name()));
        event.setX(request.x());
        event.setY(request.y());
        event.setType(request.type() == null ? MapEventType.TRIGGER : request.type());
        event.setIconTile(EditorMapper.toIconTileData(request.iconTile()));
        Map<String, Object> properties = request.properties() == null ? Map.of() : request.properties();
        if (event.getType() == MapEventType.MESSAGE) validateDialog(event, properties);
        if (event.getType() == MapEventType.SOUND) {
            soundReferences.requireValid(event.getMap().getProject().getId(), clipOf(properties), clipOf(event.getProperties()));
        }
        if (event.getType() == MapEventType.ADVANCE_STORY) {
            validateStorySource(event, properties, storedType == MapEventType.ADVANCE_STORY ? event.getProperties() : null);
        }
        event.setProperties(properties);
        validateIconTile(event, username);
    }

    /** A stored source that has become the last phase is accepted, so that other changes can be saved. */
    private static void validateStorySource(MapEventEntity event, Map<String, Object> properties, Map<String, Object> stored) {
        Object source = properties.get(StoryValidation.SOURCE_PROPERTY);
        if (stored != null && source != null && source.equals(stored.get(StoryValidation.SOURCE_PROPERTY))) return;
        StoryValidation.requireSource(event.getMap().getProject().getStory(), source instanceof String phaseId ? phaseId : null, "Event");
    }

    /** The clip of a sound event, stored as {@code sound.clip}. */
    private static String clipOf(Map<String, Object> properties) {
        Object sound = properties == null ? null : properties.get("sound");
        Object clip = sound instanceof Map<?, ?> values ? values.get("clip") : null;
        if (clip == null || clip instanceof String) return (String) clip;
        throw new IllegalArgumentException("The clip of a sound must be a text.");
    }

    /**
     * A stored reference to an item or a checkpoint that was deleted later is accepted, so that other changes can be saved.
     * The same is true for a phase that has become the last one.
     * So is an older dialog with rewards at a place where they are no longer allowed, as long as it does not change.
     */
    private void validateDialog(MapEventEntity event, Map<String, Object> properties) {
        DialogValidation.References references = DialogValidation.validate(properties);
        Object storedDialog = event.getProperties() == null ? null : event.getProperties().get(DialogValidation.PROPERTY);
        if (!Objects.equals(properties.get(DialogValidation.PROPERTY), storedDialog)) DialogValidation.requireSeparateRewards(properties);
        DialogValidation.References stored = DialogValidation.stored(event.getProperties());
        ProjectEntity project = event.getMap().getProject();
        references.items().forEach((itemId, place) -> {
            boolean exists = project.getEquipment().items().stream().anyMatch(item -> item.id().equals(itemId));
            if (!exists && !stored.items().containsKey(itemId)) {
                throw new IllegalArgumentException("%s requires an item that the project does not have.".formatted(place));
            }
        });
        references.checkpoints().forEach((checkpointId, place) -> {
            if (stored.checkpoints().containsKey(checkpointId)) return;
            mapEventRepository.findById(checkpointId)
                    .filter(checkpoint -> checkpoint.getType() == MapEventType.CHECKPOINT)
                    .filter(checkpoint -> checkpoint.getMap().getProject().getId().equals(project.getId()))
                    .orElseThrow(() -> new IllegalArgumentException(
                            "%s requires a checkpoint that the project does not have.".formatted(place)));
        });
        references.storySources().forEach((phaseId, place) -> {
            if (!stored.storySources().containsKey(phaseId)) StoryValidation.requireSource(project.getStory(), phaseId, place);
        });
    }

    private void validateIconTile(MapEventEntity event, String username) {
        if (event.getIconTile() == null || event.getIconTile().tilesetId() == null) return;
        TilesetEntity tileset = editorAccessService.requireOwnedTileset(event.getIconTile().tilesetId(), username);
        if (!tileset.getProject().getId().equals(event.getMap().getProject().getId())) {
            throw new IllegalArgumentException("Event icon tileset must belong to the same project.");
        }
    }
}
