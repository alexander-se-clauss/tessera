package tessera.tile.backend.editor.model;

import com.fasterxml.jackson.core.type.TypeReference;
import java.util.List;
import java.util.Map;

/** An animation in the {@code actions} of the sprite metadata. Used only to check it; the metadata is stored as sent. */
public record SpriteActionData(String id, String name, Map<String, Sequence> sequences) {

    /** Has either its own steps or a link to the opposite side. */
    public record Sequence(List<Step> steps, String mirrorOf) {
    }

    public record Step(
            String id, int duration, SpriteFrameData body, boolean flipBody, boolean flipBodyY, int bodyOffsetX, int bodyOffsetY, Held held) {
    }

    /** Without a sprite ID, the frame is on the image of the sprite that owns the action. */
    public record Held(Long spriteId, SpriteFrameData frame, int offsetX, int offsetY, String order, boolean flip, boolean flipY) {
    }

    public static List<SpriteActionData> fromMetadata(Map<String, Object> metadata) {
        Object actions = metadata == null ? null : metadata.get("actions");
        if (actions == null) return List.of();
        return JsonSupport.readValue(JsonSupport.writeValue(actions), new TypeReference<>() {
        });
    }
}
