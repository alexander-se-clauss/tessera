package tessera.tile.backend.editor.tileset;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/** Rules for the {@code states} in the metadata of a sprite. */
public final class SpriteStateValidation {

    private SpriteStateValidation() {
    }

    /** A state can mirror another one ({@code mirrorOf} is its ID) that has its own frames. */
    public static void validate(Map<String, Object> metadata) {
        if (!(metadata.get("states") instanceof List<?> states)) return;
        for (Object item : states) {
            if (!(item instanceof Map<?, ?> state) || state.get("mirrorOf") == null) continue;
            if (!hasSource(states, state)) {
                throw new IllegalArgumentException(
                        "State '%s' can only mirror another state with its own frames.".formatted(state.get("name")));
            }
        }
    }

    /** The states that show something: with their own frames, or with those of the state that they mirror. */
    static Set<String> playableStateIds(Map<String, Object> metadata) {
        Set<String> ids = new HashSet<>();
        if (metadata == null || !(metadata.get("states") instanceof List<?> states)) return ids;
        for (Object item : states) {
            if (!(item instanceof Map<?, ?> state) || !(state.get("id") instanceof String id)) continue;
            if (state.get("mirrorOf") == null ? hasFrames(state) : hasSource(states, state)) ids.add(id);
        }
        return ids;
    }

    private static boolean hasSource(List<?> states, Map<?, ?> state) {
        return states.stream().anyMatch(other -> other instanceof Map<?, ?> source
                && Objects.equals(source.get("id"), state.get("mirrorOf"))
                && source.get("mirrorOf") == null
                && hasFrames(source));
    }

    private static boolean hasFrames(Map<?, ?> state) {
        return state.get("frames") instanceof List<?> frames && !frames.isEmpty();
    }
}
