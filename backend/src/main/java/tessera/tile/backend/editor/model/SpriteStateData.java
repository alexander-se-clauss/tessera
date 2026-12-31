package tessera.tile.backend.editor.model;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** The parts in the {@code states} of the sprite metadata. Used only to check them; the metadata is stored as sent. */
public record SpriteStateData(List<Frame> frames) {

    /** A frame without parts has none of these values. */
    public record Frame(List<SpritePartData> parts, int placeX, int placeY) {

        public List<SpritePartData> partsOrNone() {
            return parts == null ? List.of() : parts;
        }
    }

    /** Reads only frames with parts or a place. Older states can have any content, which must stay accepted. */
    public static List<SpriteStateData> fromMetadata(Map<String, Object> metadata) {
        if (metadata == null || !(metadata.get("states") instanceof List<?> states)) return List.of();
        return states.stream()
                .filter(state -> state instanceof Map<?, ?> values && values.get("frames") instanceof List<?>)
                .map(state -> new SpriteStateData(((List<?>) ((Map<?, ?>) state).get("frames")).stream()
                        .filter(frame -> frame instanceof Map<?, ?> values
                                && (values.get("parts") != null || values.get("placeX") != null || values.get("placeY") != null))
                        .map(frame -> JsonSupport.readValue(JsonSupport.writeValue(composed((Map<?, ?>) frame)), Frame.class))
                        .toList()))
                .toList();
    }

    private static Map<String, Object> composed(Map<?, ?> frame) {
        var values = new HashMap<String, Object>();
        for (String key : List.of("parts", "placeX", "placeY")) if (frame.get(key) != null) values.put(key, frame.get(key));
        return values;
    }
}
