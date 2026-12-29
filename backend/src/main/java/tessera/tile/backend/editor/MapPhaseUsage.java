package tessera.tile.backend.editor;

import java.util.List;
import org.springframework.stereotype.Component;

/** The maps that a story phase changes. */
@Component
class MapPhaseUsage implements StoryPhaseReferences {
    private final GameMapRepository maps;

    MapPhaseUsage(GameMapRepository maps) {
        this.maps = maps;
    }

    @Override
    public List<String> usersOf(Long projectId, String phaseId) {
        return maps.findNamesByPhase(projectId, phaseId).stream().map("Map \"%s\""::formatted).toList();
    }
}
