package tessera.tile.backend.editor;

import java.util.List;

/** Implemented by everything that stores the ID of a story phase, so that a phase in use cannot be deleted. */
public interface StoryPhaseReferences {

    /** Readable names of what uses the phase in this project, such as "Map Village". */
    List<String> usersOf(Long projectId, String phaseId);
}
