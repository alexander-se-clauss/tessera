package tessera.tile.backend.editor.audio;

import java.util.List;

/** Implemented by everything that stores references to clips, so that a clip in use cannot be deleted. */
public interface AudioClipReferences {

    /** Readable names of the settings of this project that use the clip, such as "Map group Village". */
    List<String> usersOf(Long projectId, String reference);
}
