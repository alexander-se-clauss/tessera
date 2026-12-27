package tessera.tile.backend.editor.tileset;

import static tessera.tile.backend.editor.EquipmentValidation.requireId;
import static tessera.tile.backend.editor.EquipmentValidation.requireName;
import static tessera.tile.backend.editor.EquipmentValidation.requireRange;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import tessera.tile.backend.editor.model.SpriteActionData;
import tessera.tile.backend.editor.model.SpriteActionData.Held;
import tessera.tile.backend.editor.model.SpriteActionData.Sequence;
import tessera.tile.backend.editor.model.SpriteActionData.Step;

/** Rules for the {@code actions} in the metadata of a sprite. */
public final class SpriteActionValidation {

    private static final Map<String, String> OPPOSITE = Map.of("left", "right", "right", "left", "up", "down", "down", "up");
    private static final Set<String> FACINGS = Set.of("up", "down", "left", "right");
    private static final int MAX_STEP_DURATION = 10_000;
    private static final int MAX_OFFSET = 512;

    private SpriteActionValidation() {
    }

    public static void validate(List<SpriteActionData> actions) {
        Set<String> actionIds = new HashSet<>();
        // Contact areas refer only to the step, so no two actions of a sprite can share one.
        Set<String> stepIds = new HashSet<>();
        for (SpriteActionData action : actions) {
            if (action == null) throw new IllegalArgumentException("Sprite action is missing.");
            requireId(action.id(), "Sprite action", actionIds);
            requireName(action.name(), "Sprite action");
            Map<String, Sequence> sequences = action.sequences() == null ? Map.of() : action.sequences();
            sequences.forEach((facing, sequence) -> validateSequence(action, sequences, facing, sequence, stepIds));
        }
    }

    /** IDs of the other sprites that held art is cut from. */
    public static Set<Long> heldSpriteIds(List<SpriteActionData> actions) {
        return actions.stream()
                .filter(action -> action.sequences() != null)
                .flatMap(action -> action.sequences().values().stream())
                .filter(sequence -> sequence != null && sequence.steps() != null)
                .flatMap(sequence -> sequence.steps().stream())
                .map(Step::held)
                .filter(Objects::nonNull)
                .map(Held::spriteId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
    }

    private static void validateSequence(
            SpriteActionData action, Map<String, Sequence> sequences, String facing, Sequence sequence, Set<String> stepIds) {
        if (!FACINGS.contains(facing)) {
            throw new IllegalArgumentException("Action '%s' has the unknown direction '%s'.".formatted(action.name(), facing));
        }
        if (sequence == null || (sequence.steps() == null) == (sequence.mirrorOf() == null)) {
            throw new IllegalArgumentException(
                    "Action '%s' needs either steps or a mirrored side for '%s'.".formatted(action.name(), facing));
        }
        if (sequence.mirrorOf() != null) {
            Sequence source = sequences.get(sequence.mirrorOf());
            if (!sequence.mirrorOf().equals(OPPOSITE.get(facing))
                    || source == null || source.steps() == null || source.steps().isEmpty()) {
                throw new IllegalArgumentException(
                        "Action '%s' cannot mirror '%s' for '%s'. Only the opposite side with its own steps can be mirrored."
                                .formatted(action.name(), sequence.mirrorOf(), facing));
            }
            return;
        }
        for (Step step : sequence.steps()) validateStep(step, stepIds);
    }

    private static void validateStep(Step step, Set<String> stepIds) {
        if (step == null) throw new IllegalArgumentException("Step is missing.");
        requireId(step.id(), "Step", stepIds);
        requireRange(step.duration(), 1, MAX_STEP_DURATION, "Step duration");
        requireRange(step.bodyOffsetX(), -MAX_OFFSET, MAX_OFFSET, "Pose offsetX");
        requireRange(step.bodyOffsetY(), -MAX_OFFSET, MAX_OFFSET, "Pose offsetY");
        Held held = step.held();
        if (held == null) return;
        if (held.frame() == null) throw new IllegalArgumentException("Held art needs a frame.");
        requireRange(held.offsetX(), -MAX_OFFSET, MAX_OFFSET, "Held art offsetX");
        requireRange(held.offsetY(), -MAX_OFFSET, MAX_OFFSET, "Held art offsetY");
        if (!"front".equals(held.order()) && !"back".equals(held.order())) {
            throw new IllegalArgumentException("Held art must be in front or in the back.");
        }
    }
}
