package tessera.tile.backend.editor.model;

import java.util.List;

/**
 * The named phases of the story in their order. The first one follows the built-in phase "Standard", which is not stored.
 * The revision grows with every save, to detect outdated clients.
 */
public record StoryData(long revision, List<Phase> phases) {

    public static final StoryData EMPTY = new StoryData(0, List.of());

    /** @param id a UUID that stays the same when the phase is renamed */
    public record Phase(String id, String name) {
    }
}
