package tessera.tile.backend.editor.tileset;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * The own sounds of state transitions. They are stored with the transitions of a tile in {@code metadata.tileOverrides},
 * under the key {@code sound}.
 */
public final class TransitionSounds {

    private TransitionSounds() {
    }

    /** Whatever is stored there, so that a value that is not a text can be refused. */
    public static Set<String> of(List<Map<String, Object>> groups) {
        if (groups == null) return Set.of();
        return groups.stream()
                .flatMap(group -> values(child(child(group, "metadata"), "tileOverrides")))
                .flatMap(tile -> child(tile, "stateTransitions") instanceof List<?> transitions ? transitions.stream() : Stream.empty())
                .map(transition -> child(transition, "sound"))
                .filter(Objects::nonNull)
                .map(String::valueOf)
                .collect(Collectors.toSet());
    }

    private static Object child(Object parent, String key) {
        return parent instanceof Map<?, ?> map ? map.get(key) : null;
    }

    private static Stream<?> values(Object parent) {
        return parent instanceof Map<?, ?> map ? map.values().stream() : Stream.empty();
    }
}
