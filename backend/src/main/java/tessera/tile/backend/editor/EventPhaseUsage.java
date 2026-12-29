package tessera.tile.backend.editor;

import java.util.List;
import org.springframework.stereotype.Component;

/** The events that advance the story from a phase, also with an answer of their dialog. */
@Component
class EventPhaseUsage implements StoryPhaseReferences {
    private final MapEventRepository events;

    EventPhaseUsage(MapEventRepository events) {
        this.events = events;
    }

    @Override
    public List<String> usersOf(Long projectId, String phaseId) {
        return events.findByStorySource(projectId, phaseId).stream()
                .map(event -> "Event \"%s\" on map \"%s\" (col %d, row %d)".formatted(event.getName(), event.getMap().getName(), event.getX(), event.getY()))
                .toList();
    }
}
