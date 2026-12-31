package tessera.tile.backend.editor.tileset;

import static tessera.tile.backend.editor.EquipmentValidation.requireRange;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import tessera.tile.backend.editor.ObsoleteFields;
import tessera.tile.backend.editor.model.SpriteActionData;
import tessera.tile.backend.editor.model.SpriteFrameData;
import tessera.tile.backend.editor.model.SpritePartData;
import tessera.tile.backend.editor.model.SpriteStateData;

/** Rules for the pictures beside the pose of a step or the frame of a state, and the sprites that they are cut from. */
public final class SpritePartValidation {

    /** The editor has the same limit. */
    private static final int MAX_PARTS = 16;
    static final int MAX_OFFSET = 512;

    private SpritePartValidation() {
    }

    static void validate(Collection<SpritePartData> parts) {
        if (parts.size() > MAX_PARTS) {
            throw new IllegalArgumentException("A frame or a step can have at most %d parts.".formatted(MAX_PARTS));
        }
        for (SpritePartData part : parts) {
            if (part == null || part.frame() == null) throw new IllegalArgumentException("Held art needs a frame.");
            requireRange(part.offsetX(), -MAX_OFFSET, MAX_OFFSET, "Held art offsetX");
            requireRange(part.offsetY(), -MAX_OFFSET, MAX_OFFSET, "Held art offsetY");
            requireSize(part.frame());
            if (!"front".equals(part.order()) && !"back".equals(part.order())) {
                throw new IllegalArgumentException("Held art must be in front or in the back.");
            }
        }
    }

    private static void requireSize(SpriteFrameData frame) {
        boolean isEmpty = frame.pixelW() == null || frame.pixelH() == null
                ? frame.spanX() < 1 || frame.spanY() < 1
                : frame.pixelW() < 1 || frame.pixelH() < 1;
        if (isEmpty) throw new IllegalArgumentException("The picture of a part is empty.");
    }

    /** Checks the parts of all states. States were never checked completely, so the rest stays as it is. */
    static void validateStates(List<SpriteStateData> states) {
        for (SpriteStateData.Frame frame : frames(states).toList()) {
            validate(frame.partsOrNone());
            requireRange(frame.placeX(), -MAX_OFFSET, MAX_OFFSET, "Frame placeX");
            requireRange(frame.placeY(), -MAX_OFFSET, MAX_OFFSET, "Frame placeY");
        }
    }

    /** Earlier editors stored the mirroring of a frame and the first part of a step under these names. */
    static void rejectObsoleteFields(Map<String, Object> metadata) {
        objects(metadata.get("states")).flatMap(state -> objects(state.get("frames")))
                .forEach(frame -> ObsoleteFields.reject(frame, "a sprite frame", "flip"));
        objects(metadata.get("actions"))
                .flatMap(action -> action.get("sequences") instanceof Map<?, ?> sequences ? objects(new ArrayList<>(sequences.values())) : Stream.empty())
                .flatMap(sequence -> objects(sequence.get("steps")))
                .forEach(step -> ObsoleteFields.reject(step, "a sprite step", "held"));
    }

    private static Stream<Map<?, ?>> objects(Object list) {
        return list instanceof List<?> values ? values.stream().filter(Map.class::isInstance).map(value -> (Map<?, ?>) value) : Stream.empty();
    }

    /** IDs of the other sprites that the parts of a sprite are cut from, in its states and actions. */
    public static Set<Long> spriteIds(Map<String, Object> metadata) {
        Stream<SpritePartData> ofStates = frames(SpriteStateData.fromMetadata(metadata)).flatMap(frame -> frame.partsOrNone().stream());
        Stream<SpritePartData> ofActions = SpriteActionValidation.steps(SpriteActionData.fromMetadata(metadata)).flatMap(step -> step.parts().stream());
        return Stream.concat(ofStates, ofActions)
                .filter(Objects::nonNull)
                .map(SpritePartData::spriteId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
    }

    private static Stream<SpriteStateData.Frame> frames(List<SpriteStateData> states) {
        return states.stream()
                .filter(state -> state != null && state.frames() != null)
                .flatMap(state -> state.frames().stream())
                .filter(Objects::nonNull);
    }
}
