package tessera.tile.backend.editor.tileset;

import java.util.List;
import java.util.Map;
import java.util.Objects;

/** Rules for the {@code states} in the metadata of a sprite. */
public final class SpriteStateValidation {

    private SpriteStateValidation() {
    }

    /** A state can mirror another one ({@code mirrorOf} is its ID) that has its own frames. */
    public static void validate(Map<String, Object> metadata) {
        if (!(metadata.get("states") instanceof List<?> states)) return;
        for (Object item : states) {
            if (!(item instanceof Map<?, ?> state) || state.get("mirrorOf") == null) continue;
            boolean hasSource = states.stream().anyMatch(other -> other instanceof Map<?, ?> source
                    && Objects.equals(source.get("id"), state.get("mirrorOf"))
                    && source.get("mirrorOf") == null
                    && source.get("frames") instanceof List<?> frames && !frames.isEmpty());
            if (!hasSource) {
                throw new IllegalArgumentException(
                        "State '%s' can only mirror another state with its own frames.".formatted(state.get("name")));
            }
        }
    }
}
